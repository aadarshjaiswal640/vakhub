import React, { useState, useEffect, useRef } from 'react';
import { SplitPane } from './components/Layout/SplitPane';
import { CodeEditor } from './components/Editor/CodeEditor';
import { QuestionPanel } from './components/Question/QuestionPanel';
import { MentorPanel } from './components/AI/MentorPanel';
import { INITIAL_QUESTIONS, SYSTEM_INSTRUCTION } from './constants';
import { Language, Question, VisualState, EditorHighlight, TestResult, UserContext } from './types';
import { initializeGenAI, tools, createPCMData, generateQuestion, evaluateCode } from './services/gemini';
import { LiveServerMessage, Modality } from '@google/genai';
import { Plus, Sparkles, Loader2 } from 'lucide-react';

// Helper to ensure 16kHz sample rate for Gemini API
// Used floor to ensure we never access out of bounds indices
const downsampleTo16k = (buffer: Float32Array, sampleRate: number): Float32Array => {
    if (sampleRate === 16000) return buffer;
    const ratio = sampleRate / 16000;
    const newLength = Math.floor(buffer.length / ratio); 
    const result = new Float32Array(newLength);
    for (let i = 0; i < newLength; i++) {
        const offset = Math.floor(i * ratio);
        if (offset < buffer.length) {
            result[i] = buffer[offset];
        }
    }
    return result;
}

const App: React.FC = () => {
  // --- State ---
  const [questions, setQuestions] = useState<Question[]>(INITIAL_QUESTIONS);
  const [activeQuestionId, setActiveQuestionId] = useState<string>(INITIAL_QUESTIONS[0].id);
  const [code, setCode] = useState<string>(INITIAL_QUESTIONS[0].initialCode[Language.JAVASCRIPT]);
  const [language, setLanguage] = useState<Language>(Language.JAVASCRIPT);
  
  // Visual States (Split)
  const [visualMode, setVisualMode] = useState<'whiteboard' | 'flowchart'>('whiteboard');
  const [whiteboardContent, setWhiteboardContent] = useState(`[WHITEBOARD READY]\nProblem: ${INITIAL_QUESTIONS[0].title}\n\nType here or ask AI to visualize...`);
  const [flowchartContent, setFlowchartContent] = useState("");
  const [flowchartDescription, setFlowchartDescription] = useState("");
  
  // Pointers
  const [aiPointer, setAiPointer] = useState<{ x: number, y: number, visible: boolean }>({ x: 0, y: 0, visible: false });
  const [userPointer, setUserPointer] = useState<{ x: number, y: number, visible: boolean }>({ x: 0, y: 0, visible: false });
  
  const [editorHighlight, setEditorHighlight] = useState<EditorHighlight>({ startLine: 0, endLine: 0, active: false });
  const [activeSection, setActiveSection] = useState<'none' | 'question' | 'editor' | 'visualizer'>('none');
  const [isLive, setIsLive] = useState(false);
  const [isMicOn, setIsMicOn] = useState(true);
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  
  // Test Results
  const [isRunningTests, setIsRunningTests] = useState(false);
  const [testResults, setTestResults] = useState<TestResult[] | null>(null);

  // --- Refs ---
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const inputSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  
  const activeSessionRef = useRef<any>(null); 
  const audioQueueRef = useRef<{data: string, mimeType: string}[]>([]); 

  const nextStartTimeRef = useRef<number>(0);
  const sourceNodesRef = useRef<AudioBufferSourceNode[]>([]);
  
  // State Refs for Callbacks
  const codeRef = useRef(code); 
  const currentQuestionRef = useRef<Question>(questions[0]);
  const whiteboardRef = useRef(whiteboardContent);
  const flowchartRef = useRef(flowchartContent);
  const userContextRef = useRef<UserContext>({ 
      selection: "", 
      selectionSource: 'none', 
      pointer: { x: 0, y: 0, target: 'none' } 
  });
  
  const isLiveRef = useRef(isLive);
  const isMicOnRef = useRef(isMicOn);
  const isDisconnectingRef = useRef(false);
  const isProcessingToolRef = useRef(false);
  const reconnectAttemptsRef = useRef(0);

  const currentQuestion = questions.find(q => q.id === activeQuestionId) || questions[0];

  // --- Sync Refs ---
  useEffect(() => { codeRef.current = code; }, [code]);
  useEffect(() => { currentQuestionRef.current = currentQuestion; }, [currentQuestion]);
  useEffect(() => { isLiveRef.current = isLive; }, [isLive]);
  useEffect(() => { isMicOnRef.current = isMicOn; }, [isMicOn]);
  useEffect(() => { whiteboardRef.current = whiteboardContent; }, [whiteboardContent]);
  useEffect(() => { flowchartRef.current = flowchartContent; }, [flowchartContent]);

  // Derived VisualState for Component
  const currentVisualState: VisualState = {
      mode: visualMode,
      whiteboard: whiteboardContent,
      flowchart: flowchartContent,
      flowchartDescription: flowchartDescription,
      aiPointer: aiPointer,
      userPointer: userPointer
  };

  // --- Actions ---
  const handleGenerateQuestion = async () => {
    setIsGenerating(true);
    setTestResults(null);
    try {
        const newQuestion = await generateQuestion();
        setQuestions(prev => [...prev, newQuestion]);
        setActiveQuestionId(newQuestion.id);
        const newCode = newQuestion.initialCode[language] || newQuestion.initialCode[Language.JAVASCRIPT];
        setCode(newCode);
        
        // Reset Visual State
        setWhiteboardContent(`[WHITEBOARD CLEARED]\nNew Problem: ${newQuestion.title}\n\nAnalyzing requirements...`);
        setFlowchartContent("");
        setVisualMode('whiteboard');
        
        setEditorHighlight({ startLine: 0, endLine: 0, active: false });
        setActiveSection('question');
        
        codeRef.current = newCode;
        currentQuestionRef.current = newQuestion;
        
    } catch (e) {
        console.error("Failed to generate question", e);
        alert("Could not generate a new question. Please try again.");
    } finally {
        setIsGenerating(false);
    }
  };

  const handleRunTests = async () => {
      setIsRunningTests(true);
      setTestResults(null);
      setActiveSection('question');

      try {
          const results = await evaluateCode(code, language, currentQuestion.testCases);
          setTestResults(results);
      } catch (error) {
          console.error("Test execution error", error);
      } finally {
          setIsRunningTests(false);
      }
  };

  const getNumberedCode = (sourceCode: string) => {
    return sourceCode.split('\n').map((line, i) => `${i + 1} | ${line}`).join('\n');
  };

  const stopAllAudio = () => {
    sourceNodesRef.current.forEach(source => {
        try { source.stop(); } catch(e) {}
    });
    sourceNodesRef.current = [];
    if (audioContextRef.current) {
        nextStartTimeRef.current = audioContextRef.current.currentTime;
    }
  };

  const handleToggleMic = () => {
      setIsMicOn(prev => !prev);
  };

  const handleInterrupt = () => {
      stopAllAudio();
      // Clear queue to ensure AI stops talking immediately
      audioQueueRef.current = []; 
      
      // If we are connected, we can try to send a "cancel" signal by sending fresh input, 
      // but usually the VAD handles it. We can just stop playback locally.
  };

  // --- AI Connection Logic ---
  const startLiveSession = async (isReconnect = false) => {
    if (activeSessionRef.current) {
        try { activeSessionRef.current.close(); } catch(e) {}
        activeSessionRef.current = null;
    }

    // Reset disconnecting flag if we are starting a session
    isDisconnectingRef.current = false;

    try {
      const ai = initializeGenAI();
      
      // Ensure Audio Context
      if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ 
            sampleRate: 16000 // Try to request 16k
        });
      } else if (audioContextRef.current.state === 'suspended') {
        await audioContextRef.current.resume();
      }
      
      const ctx = audioContextRef.current;
      
      // Ensure Media Stream
      if (!mediaStreamRef.current || !mediaStreamRef.current.active) {
          mediaStreamRef.current = await navigator.mediaDevices.getUserMedia({ 
              audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                  sampleRate: 16000,
                  channelCount: 1 
              } 
          });
      }

      // Audio Processing Pipeline
      if (!processorRef.current) {
          // 4096 is safer than 2048 for slower devices to prevent dropouts, ~256ms at 16k, ~85ms at 48k
          processorRef.current = ctx.createScriptProcessor(4096, 1, 1);
          processorRef.current.connect(ctx.destination);
      }
      
      if (!inputSourceRef.current) {
          inputSourceRef.current = ctx.createMediaStreamSource(mediaStreamRef.current);
          inputSourceRef.current.connect(processorRef.current);
      }

      const connectionContext = isReconnect 
        ? `[SYSTEM: Connection restored. Continue interaction.]`
        : `[SYSTEM: Session started.]`;

      const initialContext = `
      CURRENT STATE:
      - Question: ${currentQuestion.title}
      - Difficulty: ${currentQuestion.difficulty}
      - Description: ${currentQuestion.description.substring(0, 300)}...
      - Language: ${language}
      
      ${connectionContext}
      `;

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        config: {
          systemInstruction: SYSTEM_INSTRUCTION + initialContext,
          tools: [{ functionDeclarations: tools }],
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } }
          }
        },
        callbacks: {
          onopen: () => {
            console.log("Gemini Live Connected");
            setIsLive(true);
            setIsMicOn(true); 
            nextStartTimeRef.current = 0;
            reconnectAttemptsRef.current = 0; // Reset attempts on success
          },
          onmessage: async (msg: LiveServerMessage) => {
            const audioData = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audioData) {
               playAudioChunk(audioData);
            }

            if (msg.serverContent?.interrupted) {
                stopAllAudio();
            }

            if (msg.toolCall) {
              const responsePromises = msg.toolCall.functionCalls.map(async (fc) => {
                let result: any = { result: "ok" };

                try {
                  if (fc.name === 'getEditorState') {
                      result = { 
                          // Truncate huge code to prevent connection timeout
                          codeWithLineNumbers: getNumberedCode(codeRef.current).substring(0, 10000),
                          language: language
                      };
                  } else if (fc.name === 'getVisualContext') {
                      result = {
                          activeMode: visualMode,
                          whiteboardContent: whiteboardRef.current,
                          // Summarize flowchart if too long
                          flowchartCode: flowchartRef.current.length > 2000 ? "Complex Diagram" : flowchartRef.current,
                          userSelection: userContextRef.current.selection,
                          userSelectionSource: userContextRef.current.selectionSource,
                          userPointer: userContextRef.current.pointer
                      };
                  } else if (fc.name === 'updateCode') {
                    const newCode = (fc.args as any).code;
                    setCode(newCode);
                    setActiveSection('editor');
                    result = { result: "Code updated successfully" };
                  } else if (fc.name === 'updateVisual') {
                     const args = fc.args as any;
                     setActiveSection('visualizer'); 
                     
                     if (args.mode) setVisualMode(args.mode);
                     
                     if (args.operation === 'replace') {
                         if (args.mode === 'whiteboard') setWhiteboardContent(args.content);
                         if (args.mode === 'flowchart') setFlowchartContent(args.content);
                     } else if (args.operation === 'append' && args.mode === 'whiteboard') {
                         setWhiteboardContent(prev => prev + "\n" + args.content);
                     } else if (args.operation === 'none' && args.content) {
                         if (args.mode === 'whiteboard') setWhiteboardContent(args.content);
                     }
                     
                     if (args.description) setFlowchartDescription(args.description);
                     
                     if (args.pointer) {
                         setAiPointer({ 
                             x: args.pointer.x, 
                             y: args.pointer.y, 
                             visible: args.pointer.visible ?? true 
                         });
                         setTimeout(() => setAiPointer(p => ({...p, visible: false})), 3000);
                     }

                     result = { result: "Visual updated." };

                  } else if (fc.name === 'highlightEditor') {
                     const args = fc.args as any;
                     setEditorHighlight({ startLine: args.startLine, endLine: args.endLine, active: args.active });
                  } else if (fc.name === 'highlightSection') {
                     const section = (fc.args as any).section;
                     setActiveSection(section);
                  } else if (fc.name === 'setQuestion') {
                     stopAllAudio();
                     audioQueueRef.current = [];
                     
                     isProcessingToolRef.current = true;
                     setIsGenerating(true); 
                     setTestResults(null);
                     
                     const args = fc.args as any;
                     try {
                        const newQuestion = await generateQuestion(args.topic, args.difficulty);
                        
                        setQuestions(prev => [...prev, newQuestion]);
                        setActiveQuestionId(newQuestion.id);
                        const newCode = newQuestion.initialCode[language] || newQuestion.initialCode[Language.JAVASCRIPT];
                        setCode(newCode);
                        
                        codeRef.current = newCode;
                        currentQuestionRef.current = newQuestion;
                        
                        setActiveSection('question'); 

                        setWhiteboardContent(`[NEW PROBLEM START]\nTopic: ${args.topic || 'Random'}\nProblem: ${newQuestion.title}\n\nLet's break this down...`);
                        setVisualMode('whiteboard');

                        // CRITICAL FIX: Do NOT send the full question back to the model.
                        // Sending huge JSON causes "Internal Error" or timeout.
                        // Send a summary instead. The model knows it worked.
                        result = { 
                            result: "SUCCESS", 
                            message: `New question generated: ${newQuestion.title}. Displayed to user.`
                        };
                     } catch (e) {
                         console.error("Tool Failed", e);
                         result = { error: "Failed to generate question. Please ask user to try again." };
                     } finally {
                         setIsGenerating(false);
                         isProcessingToolRef.current = false;
                     }
                  }
                } catch (toolError) {
                   console.error("Tool execution error", toolError);
                   result = { error: "Failed to execute tool" };
                }
                
                return {
                    id: fc.id,
                    name: fc.name,
                    response: result
                };
              });

              const responses = await Promise.all(responsePromises);
              
              if (responses.length > 0) {
                 sessionPromise.then(session => {
                    session.sendToolResponse({ functionResponses: responses });
                 });
              }
            }
          },
          onclose: (e) => {
            console.log("Connection closed", e);
            activeSessionRef.current = null; 

            if (isDisconnectingRef.current) {
                // Deliberate close
                cleanupAudioResources();
                setIsLive(false);
            } else {
                // Unexpected close (Error 1006, etc.)
                console.log("Unexpected disconnect. Auto-reconnecting...");
                
                // Clear any pending audio to prevent loop
                audioQueueRef.current = [];
                
                // If it's the first few failures, retry immediately (user won't notice)
                // Otherwise backoff to prevent spamming
                const retryDelay = reconnectAttemptsRef.current < 2 ? 100 : 2000;
                reconnectAttemptsRef.current += 1;
                
                setTimeout(() => startLiveSession(true), retryDelay); 
            }
          },
          onerror: (err) => {
            console.error("Gemini Error", err);
          }
        }
      });
      
      sessionPromise.then(sess => { activeSessionRef.current = sess; });

      processorRef.current.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        const sampleRate = e.inputBuffer.sampleRate;
        
        // 1. DOWNSAMPLING: Ensure we only send 16kHz data
        const downsampledData = downsampleTo16k(inputData, sampleRate);

        // Safety check: Don't process empty frames
        if (downsampledData.length === 0) return;
        
        // 2. Volume Meter (UI) - Use original data for accuracy
        let sum = 0;
        const step = Math.ceil(inputData.length / 50);
        for(let i=0; i<inputData.length; i+=step) sum += inputData[i] * inputData[i];
        const rms = Math.sqrt(sum / 50);
        setVolumeLevel(isMicOnRef.current ? rms : 0);

        // 3. Heartbeat / Control Logic
        // If tool is running OR mic is muted, we must send silence to keep connection alive
        let dataToSend = downsampledData;
        
        if (isProcessingToolRef.current || !isMicOnRef.current) {
            dataToSend = new Float32Array(downsampledData.length); // Silence of correct length
        }

        const pcmData = createPCMData(dataToSend);
        audioQueueRef.current.push(pcmData);

        // Keep queue small to prevent latency build-up
        if (audioQueueRef.current.length > 3) {
            audioQueueRef.current.shift();
        }

        sessionPromise.then((session) => {
           while (audioQueueRef.current.length > 0) {
              const chunk = audioQueueRef.current.shift();
              if (chunk) {
                  try {
                    session.sendRealtimeInput({ media: chunk });
                  } catch (err) {
                      // Session might be closing, ignore send errors
                  }
              }
           }
        }).catch(() => {
            // Ignore promise rejection if session isn't ready
        });
      };

    } catch (error) {
      console.error("Failed to start session", error);
      alert("Error starting AI session. Check permissions.");
      cleanupAudioResources();
      setIsLive(false);
    }
  };

  const stopLiveSession = () => {
      isDisconnectingRef.current = true;
      if (activeSessionRef.current) {
          try {
              activeSessionRef.current.close();
          } catch(e) { console.error("Error closing session", e); }
      }
      // Give time for close event to fire before cleanup
      setTimeout(() => {
          if (isLiveRef.current) {
             cleanupAudioResources();
             setIsLive(false);
          }
      }, 500);
  };

  const cleanupAudioResources = () => {
    activeSessionRef.current = null;
    audioQueueRef.current = [];

    if (processorRef.current) {
        try {
            processorRef.current.disconnect();
            processorRef.current.onaudioprocess = null;
        } catch(e) {}
        processorRef.current = null;
    }
    if (inputSourceRef.current) {
        try { inputSourceRef.current.disconnect(); } catch(e) {}
        inputSourceRef.current = null;
    }
    
    stopAllAudio();
    
    if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
        mediaStreamRef.current = null;
    }
    setVolumeLevel(0);
    setActiveSection('none');
  };

  const playAudioChunk = async (base64String: string) => {
    if (!audioContextRef.current || audioContextRef.current.state === 'closed') return;
    
    if (audioContextRef.current.state === 'suspended') {
        try { await audioContextRef.current.resume(); } catch(e) {}
    }

    const binaryString = atob(base64String);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    const int16 = new Int16Array(bytes.buffer);
    
    const buffer = audioContextRef.current.createBuffer(1, int16.length, 24000);
    const channelData = buffer.getChannelData(0);
    for(let i=0; i<int16.length; i++) {
        channelData[i] = int16[i] / 32768.0;
    }

    const source = audioContextRef.current.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContextRef.current.destination);
    
    sourceNodesRef.current.push(source);
    source.onended = () => {
        sourceNodesRef.current = sourceNodesRef.current.filter(s => s !== source);
    };
    
    const currentTime = audioContextRef.current.currentTime;
    if (nextStartTimeRef.current < currentTime) {
        nextStartTimeRef.current = currentTime;
    }
    source.start(nextStartTimeRef.current);
    nextStartTimeRef.current += buffer.duration;
  };

  // --- Interaction Handlers ---
  const handleUserPoint = (x: number, y: number) => {
      // Update UI
      setUserPointer({ x, y, visible: true });
      
      // Update Context for AI
      userContextRef.current.pointer = { x, y, target: visualMode };
      
      // Auto-hide after delay
      setTimeout(() => setUserPointer(p => ({...p, visible: false})), 3000);
  };

  const handleSelectionChange = (text: string, source: 'editor' | 'whiteboard') => {
      if (text) {
          userContextRef.current.selection = text;
          userContextRef.current.selectionSource = source;
      } else if (userContextRef.current.selectionSource === source) {
          // Only clear if the source matches active selection
          userContextRef.current.selection = "";
          userContextRef.current.selectionSource = 'none';
      }
  };

  return (
    <div className="w-screen h-screen bg-gray-950 flex flex-col text-white">
      {/* Loading Overlay */}
      {isGenerating && (
         <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center">
            <div className="bg-gray-800 p-6 rounded-lg shadow-xl flex flex-col items-center gap-4 animate-in fade-in zoom-in-95 duration-300">
               <Loader2 className="w-10 h-10 text-indigo-500 animate-spin" />
               <p className="text-lg font-medium text-gray-200">Designing new challenge...</p>
               <p className="text-sm text-gray-400">Crafting test cases and description</p>
            </div>
         </div>
      )}

      {/* Top Bar */}
      <div className="h-14 border-b border-gray-800 bg-gray-900 flex items-center justify-between px-6 shadow-md z-20">
          <div className="flex items-center gap-6">
              <span className="font-bold text-xl tracking-tight bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">MentorAI</span>
              
              <div className="flex items-center gap-2">
                 <div className="flex flex-col">
                    <span className="text-sm font-medium text-gray-200 truncate max-w-[200px]">{currentQuestion.title}</span>
                    <span className="text-[10px] text-gray-500 uppercase tracking-wider">{currentQuestion.difficulty}</span>
                 </div>
                 <div className="h-8 w-px bg-gray-700 mx-2" />
                 <button 
                    onClick={handleGenerateQuestion}
                    disabled={isGenerating}
                    className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-1.5 rounded-md text-xs font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-indigo-500/20"
                 >
                    {isGenerating ? <Sparkles size={14} className="animate-spin" /> : <Plus size={14} />}
                    {isGenerating ? 'Designing...' : 'New Challenge'}
                 </button>
              </div>
          </div>
          <div className="flex items-center gap-4">
              <select 
                value={language} 
                onChange={(e) => {
                    const newLang = e.target.value as Language;
                    setLanguage(newLang);
                    setTestResults(null);
                    if (currentQuestion) {
                        const newCode = currentQuestion.initialCode[newLang] || currentQuestion.initialCode[Language.JAVASCRIPT];
                        setCode(newCode);
                    }
                }}
                className="bg-gray-800 border border-gray-700 hover:border-gray-600 rounded-md text-sm px-3 py-1.5 outline-none focus:border-indigo-500 text-gray-300"
              >
                  <option value={Language.JAVASCRIPT}>JavaScript</option>
                  <option value={Language.PYTHON}>Python</option>
                  <option value={Language.CPP}>C++</option>
              </select>
          </div>
      </div>

      {/* Main Workspace */}
      <div className="flex-1 overflow-hidden relative">
        <SplitPane direction="horizontal" initialSplit={50} minSize={30}>
            {/* Left Side */}
            <SplitPane direction="vertical" initialSplit={40} minSize={20}>
                {/* Question Panel Wrapper */}
                <div className={`w-full h-full relative transition-all duration-300 ${activeSection === 'question' ? 'ring-2 ring-indigo-500 z-10 shadow-[0_0_20px_rgba(99,102,241,0.3)]' : ''}`}>
                    <QuestionPanel 
                        question={currentQuestion} 
                        onRunTests={handleRunTests}
                        isRunning={isRunningTests}
                        testResults={testResults}
                    />
                </div>
                
                {/* Editor Panel Wrapper */}
                <div className={`w-full h-full relative transition-all duration-300 ${activeSection === 'editor' ? 'ring-2 ring-emerald-500 z-10 shadow-[0_0_20px_rgba(16,185,129,0.3)]' : ''}`}>
                    <CodeEditor 
                        code={code}
                        language={language}
                        onChange={setCode}
                        highlight={editorHighlight}
                        onSelectionChange={(text) => handleSelectionChange(text, 'editor')}
                    />
                </div>
            </SplitPane>

            {/* Right Side: Mentor Wrapper */}
            <div className={`w-full h-full relative transition-all duration-300 ${activeSection === 'visualizer' ? 'ring-2 ring-purple-500 z-10 shadow-[0_0_20px_rgba(168,85,247,0.3)]' : ''}`}>
                <MentorPanel 
                    visualState={currentVisualState}
                    isLive={isLive}
                    isMicOn={isMicOn}
                    onToggleLive={isLive ? stopLiveSession : () => startLiveSession(false)}
                    onToggleMic={handleToggleMic}
                    onInterrupt={handleInterrupt}
                    volumeLevel={volumeLevel}
                    onClear={() => setWhiteboardContent("")}
                    onTabChange={setVisualMode}
                    onWhiteboardChange={setWhiteboardContent}
                    onUserPoint={handleUserPoint}
                    onUserSelect={(text) => handleSelectionChange(text, 'whiteboard')}
                />
            </div>
        </SplitPane>
      </div>
    </div>
  );
};

export default App;