import React, { useEffect, useRef, useState } from 'react';
import { VisualState } from '../../types';
import { Mic, MicOff, Activity, ZoomIn, ZoomOut, RotateCcw, Move, MousePointer2, Eraser, FileText, GitGraph, Square, Power, Volume2, VolumeX } from 'lucide-react';

interface MentorPanelProps {
  visualState: VisualState;
  isLive: boolean;
  isMicOn: boolean;
  onToggleLive: () => void;
  onToggleMic: () => void;
  onInterrupt: () => void;
  volumeLevel: number; // 0 to 1
  onClear: () => void;
  
  // New Interactive Props
  onTabChange: (tab: 'whiteboard' | 'flowchart') => void;
  onWhiteboardChange: (text: string) => void;
  onUserPoint: (x: number, y: number) => void; // Normalised 0-100
  onUserSelect: (text: string) => void;
}

declare global {
  interface Window {
    mermaid: any;
  }
}

// Improved heuristic to fix AI Mermaid syntax errors
const fixMermaidCode = (code: string) => {
  if (!code) return '';
  let fixed = code;
  fixed = fixed.replace(/\["([^"]+?)"\]/g, "['$1']");
  fixed = fixed.replace(/(\w+)\s*\{\s*([^\"][^}]*)\s*\}/g, (match, id, content) => {
    const safeContent = content.trim().replace(/"/g, "'");
    return `${id}{"${safeContent}"}`;
  });
  fixed = fixed.replace(/(\w+)\s*\[\s*([^\"][^\]]*)\s*\]/g, (match, id, content) => {
    const safeContent = content.trim().replace(/"/g, "'");
    return `${id}["${safeContent}"]`;
  });
  return fixed;
};

export const MentorPanel: React.FC<MentorPanelProps> = ({ 
  visualState, 
  isLive, 
  isMicOn,
  onToggleLive, 
  onToggleMic,
  onInterrupt,
  volumeLevel,
  onClear,
  onTabChange,
  onWhiteboardChange,
  onUserPoint,
  onUserSelect
}) => {
  const mermaidRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const textContentRef = useRef<HTMLTextAreaElement>(null);
  const [renderError, setRenderError] = useState(false);
  
  // Transform State for Pan/Zoom
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });

  // Reset transform when content type changes
  useEffect(() => {
    setTransform({ x: 0, y: 0, scale: 1 });
  }, [visualState.mode]);

  // Mermaid Rendering Logic
  useEffect(() => {
    const renderMermaid = async () => {
      if (visualState.mode === 'flowchart' && visualState.flowchart && window.mermaid) {
        setRenderError(false);
        if (mermaidRef.current) {
          const rawCode = visualState.flowchart;
          const safeCode = fixMermaidCode(rawCode);
          
          mermaidRef.current.innerHTML = `<div class="mermaid">${safeCode}</div>`;
          
          try {
            await window.mermaid.run({
              nodes: [mermaidRef.current.querySelector('.mermaid')]
            });
          } catch (e) {
            console.error("Mermaid Render Error", e);
            setRenderError(true);
          }
        }
      }
    };

    const t = setTimeout(renderMermaid, 50);
    return () => clearTimeout(t);
  }, [visualState.flowchart, visualState.mode]);

  // Pan/Zoom Handlers
  const handleWheel = (e: React.WheelEvent) => {
    if (visualState.mode === 'whiteboard') return; // Default scroll for textarea

    const zoomSensitivity = 0.001;
    const delta = -e.deltaY * zoomSensitivity;
    const newScale = Math.min(Math.max(0.1, transform.scale + delta), 5);
    
    setTransform(prev => ({
      ...prev,
      scale: newScale
    }));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    // Only drag in flowchart mode or if not interacting with textarea
    if (visualState.mode === 'whiteboard') return;

    setIsDragging(true);
    dragStart.current = { 
        x: e.clientX - transform.x, 
        y: e.clientY - transform.y 
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    e.preventDefault();
    setTransform(prev => ({
      ...prev,
      x: e.clientX - dragStart.current.x,
      y: e.clientY - dragStart.current.y
    }));
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleClick = (e: React.MouseEvent) => {
      // Logic for user pointing
      if (containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / rect.width) * 100;
          const y = ((e.clientY - rect.top) / rect.height) * 100;
          
          onUserPoint(x, y);
      }
  };

  const handleZoom = (delta: number) => {
     setTransform(prev => ({ ...prev, scale: Math.max(0.1, Math.min(5, prev.scale + delta)) }));
  };

  const handleReset = () => {
     setTransform({ x: 0, y: 0, scale: 1 });
  };

  const handleTextSelect = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      if (start !== end) {
          onUserSelect(target.value.substring(start, end));
      } else {
          onUserSelect("");
      }
  };

  return (
    <div className="h-full flex flex-col bg-gray-950 border-l border-gray-800">
      {/* Header / Status Bar */}
      <div className="h-16 border-b border-gray-800 flex items-center justify-between px-6 bg-gray-900/50 backdrop-blur z-20">
        <div className="flex items-center gap-3">
          <div className={`w-3 h-3 rounded-full ${isLive ? 'bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.6)]' : 'bg-gray-600'}`} />
          <span className="font-semibold text-lg tracking-tight text-gray-200">AI Mentor</span>
        </div>
        
        {/* Visual Tabs */}
        <div className="flex bg-gray-800 rounded-lg p-1 gap-1">
            <button 
                onClick={() => onTabChange('whiteboard')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 transition-all ${
                    visualState.mode === 'whiteboard' 
                    ? 'bg-gray-700 text-white shadow-sm' 
                    : 'text-gray-400 hover:text-gray-200'
                }`}
            >
                <FileText size={14} /> Whiteboard
            </button>
            <button 
                onClick={() => onTabChange('flowchart')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 transition-all ${
                    visualState.mode === 'flowchart' 
                    ? 'bg-indigo-900/50 text-indigo-200 shadow-sm ring-1 ring-indigo-500/20' 
                    : 'text-gray-400 hover:text-gray-200'
                }`}
            >
                <GitGraph size={14} /> Flowchart
            </button>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-3">
           {isLive && (
             <>
                {/* Voice Visualizer */}
                <div className="flex items-end gap-0.5 h-6 w-8 mr-2 opacity-80">
                    {[...Array(4)].map((_, i) => (
                    <div 
                        key={i} 
                        className={`w-1.5 rounded-full transition-all duration-75 ${isMicOn ? 'bg-indigo-400' : 'bg-gray-600'}`}
                        style={{ height: `${Math.max(20, Math.random() * volumeLevel * 100)}%` }}
                    />
                    ))}
                </div>

                {/* Interrupt */}
                <button 
                    onClick={onInterrupt}
                    className="p-2.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-yellow-500 border border-gray-700 hover:border-yellow-500/50 transition-all"
                    title="Interrupt AI"
                >
                    <Square size={18} fill="currentColor" />
                </button>

                {/* Mic Toggle */}
                <button 
                    onClick={onToggleMic}
                    className={`p-2.5 rounded-lg transition-all border ${
                    isMicOn 
                    ? 'bg-gray-800 hover:bg-gray-700 text-white border-gray-700 hover:border-gray-600' 
                    : 'bg-red-500/10 text-red-500 border-red-500/50'
                    }`}
                    title={isMicOn ? "Mute Microphone" : "Unmute Microphone"}
                >
                    {isMicOn ? <Mic size={18} /> : <MicOff size={18} />}
                </button>
             </>
           )}

           {/* Power Button */}
           <button 
             onClick={onToggleLive}
             className={`p-2.5 rounded-lg transition-all flex items-center justify-center ${
               isLive 
               ? 'bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-900/20' 
               : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-500/20'
             }`}
             title={isLive ? "Disconnect Session" : "Start Session"}
           >
             <Power size={18} strokeWidth={3} />
           </button>
        </div>
      </div>

      {/* Main Content Area (Visuals) */}
      <div className="flex-1 relative overflow-hidden bg-[#1e1e1e] bg-fixed flex flex-col">
        {/* Visualizer Controls */}
        <div className="absolute top-4 right-4 z-30 flex flex-col gap-2 bg-gray-800/80 backdrop-blur rounded-lg p-2 border border-gray-700 shadow-xl">
            {visualState.mode === 'flowchart' && (
                <>
                    <button onClick={() => handleZoom(0.2)} className="p-2 hover:bg-gray-700 rounded text-gray-300 hover:text-white" title="Zoom In"><ZoomIn size={18}/></button>
                    <button onClick={() => handleZoom(-0.2)} className="p-2 hover:bg-gray-700 rounded text-gray-300 hover:text-white" title="Zoom Out"><ZoomOut size={18}/></button>
                    <button onClick={handleReset} className="p-2 hover:bg-gray-700 rounded text-gray-300 hover:text-white" title="Reset View"><RotateCcw size={18}/></button>
                    <div className="h-px w-full bg-gray-700 my-1"></div>
                    <div className={`p-2 text-gray-500 flex justify-center ${isDragging ? 'text-indigo-400' : ''}`}><Move size={16}/></div>
                </>
            )}
            {visualState.mode === 'whiteboard' && (
               <button onClick={onClear} className="p-2 hover:bg-red-900/50 rounded text-gray-300 hover:text-red-400" title="Clear Board"><Eraser size={18}/></button>
            )}
        </div>

        {/* Content Container */}
        <div 
           ref={containerRef}
           className={`relative z-10 w-full h-full overflow-hidden ${visualState.mode === 'flowchart' ? 'cursor-crosshair active:cursor-grabbing' : ''}`}
           onMouseDown={handleMouseDown}
           onMouseMove={handleMouseMove}
           onMouseUp={handleMouseUp}
           onMouseLeave={handleMouseUp}
           onWheel={handleWheel}
           onClick={handleClick}
        >
           <div 
             className="w-full h-full flex items-center justify-center transition-transform duration-75 origin-center will-change-transform"
             style={{ transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})` }}
           >
              {/* Whiteboard Rendering */}
              {visualState.mode === 'whiteboard' && (
                  <div className="absolute inset-0 w-full h-full p-4 overflow-hidden">
                    <textarea 
                        ref={textContentRef}
                        value={visualState.whiteboard}
                        onChange={(e) => onWhiteboardChange(e.target.value)}
                        onSelect={handleTextSelect}
                        className="w-full h-full bg-[#1a1a1a] rounded-lg border border-gray-700 shadow-2xl p-6 overflow-y-auto custom-scrollbar relative font-mono text-gray-300 resize-none outline-none focus:border-indigo-500/50 transition-colors"
                        style={{
                            backgroundImage: 'linear-gradient(#262626 1px, transparent 1px)',
                            backgroundSize: '100% 2rem',
                            lineHeight: '2rem'
                        }}
                        placeholder="Type here to collaborate with AI..."
                        spellCheck={false}
                    />
                  </div>
              )}

              {/* Mermaid Rendering */}
              {visualState.mode === 'flowchart' && (
                  <div className="relative pointer-events-none p-20 min-w-full min-h-full flex items-center justify-center">
                     {renderError ? (
                        <div className="flex flex-col items-center justify-center p-6 text-red-400 bg-gray-900/80 rounded-xl border border-red-900/50">
                           <Activity size={32} className="mb-2 opacity-50" />
                           <p className="text-sm">Unable to render diagram.</p>
                           <p className="text-xs opacity-50 mt-1">The AI generated complex syntax.</p>
                        </div>
                     ) : (
                        visualState.flowchart ? (
                             <div key={visualState.flowchart} ref={mermaidRef} className="mermaid-container relative" />
                        ) : (
                            <div className="flex flex-col items-center justify-center text-gray-600 gap-2">
                                <GitGraph size={40} className="opacity-20" />
                                <p className="text-sm">No diagram yet</p>
                            </div>
                        )
                     )}
                  </div>
              )}
           </div>
        </div>

        {/* AI Pointer */}
        {visualState.aiPointer?.visible && (
            <div 
                className="absolute z-50 transition-all duration-300 pointer-events-none"
                style={{ 
                    left: `${visualState.aiPointer.x}%`, 
                    top: `${visualState.aiPointer.y}%`,
                    transform: 'translate(-50%, -50%)'
                }}
            >
                <div className="relative">
                    <div className="absolute -inset-2 bg-red-500 rounded-full animate-ping opacity-50"></div>
                    <div className="w-3 h-3 bg-red-500 rounded-full border border-white shadow-lg"></div>
                    <div className="absolute left-4 top-0 bg-red-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap">
                        AI
                    </div>
                </div>
            </div>
        )}

        {/* User Pointer */}
        {visualState.userPointer?.visible && (
            <div 
                className="absolute z-50 transition-all duration-300 pointer-events-none"
                style={{ 
                    left: `${visualState.userPointer.x}%`, 
                    top: `${visualState.userPointer.y}%`,
                    transform: 'translate(-50%, -50%)'
                }}
            >
                 <div className="relative">
                    <div className="w-3 h-3 bg-green-500 rounded-full border border-white shadow-lg ring-2 ring-green-500/30"></div>
                    <div className="absolute left-4 top-0 bg-green-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap">
                        YOU
                    </div>
                </div>
            </div>
        )}

        {visualState.flowchartDescription && visualState.mode === 'flowchart' && (
            <div className="absolute bottom-6 left-6 right-6 z-20 pointer-events-none">
               <div className="bg-gray-900/90 backdrop-blur-md p-3 rounded-lg border-l-4 border-indigo-500 shadow-2xl animate-in slide-in-from-bottom-2 inline-flex items-center gap-3">
                 <div className="min-w-[20px]"><MousePointer2 size={16} className="text-indigo-400"/></div>
                 <p className="text-sm text-gray-200 font-medium">{visualState.flowchartDescription}</p>
              </div>
            </div>
        )}
      </div>
    </div>
  );
};