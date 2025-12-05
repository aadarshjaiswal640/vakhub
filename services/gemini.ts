

import { GoogleGenAI } from "@google/genai";
import { FunctionDeclaration, Type } from "@google/genai";
import { QUESTION_GEN_PROMPT } from "../constants";
import { Question, Language, TestResult, TestCase } from "../types";

// Tool Definitions
const updateCodeTool: FunctionDeclaration = {
  name: "updateCode",
  description: "Updates the user's code editor. STRICTLY FOR SCAFFOLDING. Do not write full solutions. Use this to add comments, empty loops, or structure to guide the user.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      code: { type: Type.STRING, description: "The code content (with comments/scaffolding) to replace the editor with." }
    },
    required: ["code"]
  }
};

const getEditorStateTool: FunctionDeclaration = {
  name: "getEditorState",
  description: "Reads the current code in the editor.",
  parameters: {
    type: Type.OBJECT,
    properties: {},
  }
};

const getVisualContextTool: FunctionDeclaration = {
  name: "getVisualContext",
  description: "Gets the current state of the visualizer and user interactions. CALL THIS if the user says 'look here', 'this', or refers to what they wrote.",
  parameters: {
    type: Type.OBJECT,
    properties: {}
  }
};

const updateVisualTool: FunctionDeclaration = {
  name: "updateVisual",
  description: "Updates the visual whiteboard or flowchart. MANDATORY: Call this EVERY turn to visualize the discussion (e.g., trace variables, write notes).",
  parameters: {
    type: Type.OBJECT,
    properties: {
      mode: { type: Type.STRING, enum: ["whiteboard", "flowchart"], description: "Which view to show." },
      operation: { type: Type.STRING, enum: ["replace", "append", "none"], description: "How to update content. Use 'append' for adding notes/steps." },
      content: { type: Type.STRING, description: "Content for the whiteboard (text) or flowchart (Mermaid code)." },
      description: { type: Type.STRING, description: "Caption for the flowchart (optional)." },
      pointer: { 
        type: Type.OBJECT, 
        properties: {
            x: { type: Type.NUMBER, description: "X percentage (0-100)" },
            y: { type: Type.NUMBER, description: "Y percentage (0-100)" },
            visible: { type: Type.BOOLEAN, description: "Show/Hide pointer" }
        },
        description: "AI Laser pointer coordinates"
      }
    },
    required: ["mode", "operation"]
  }
};

const highlightEditorTool: FunctionDeclaration = {
  name: "highlightEditor",
  description: "Highlights specific lines in the editor.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      startLine: { type: Type.NUMBER, description: "Start line (1-based)" },
      endLine: { type: Type.NUMBER, description: "End line (1-based)" },
      active: { type: Type.BOOLEAN }
    },
    required: ["startLine", "endLine", "active"]
  }
};

const highlightSectionTool: FunctionDeclaration = {
  name: "highlightSection",
  description: "Focuses a major section of the app.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      section: { type: Type.STRING, enum: ["question", "editor", "visualizer", "none"] }
    },
    required: ["section"]
  }
};

const setQuestionTool: FunctionDeclaration = {
  name: "setQuestion",
  description: "Generates a new question. You MUST ask the user for a Topic or Difficulty BEFORE calling this.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      topic: { type: Type.STRING, description: "The topic requested by the user (e.g., 'Arrays', 'Recursion')." },
      difficulty: { type: Type.STRING, enum: ["Easy", "Medium", "Hard"], description: "Difficulty level." }
    },
    required: ["topic"]
  }
};

export const tools = [updateCodeTool, getEditorStateTool, getVisualContextTool, updateVisualTool, highlightEditorTool, highlightSectionTool, setQuestionTool];

// Initialize GenAI Client
export const initializeGenAI = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    console.error("API_KEY is missing");
    throw new Error("API Key missing");
  }
  return new GoogleGenAI({ apiKey });
};

// Generate a static question (Non-Live)
export const generateQuestion = async (topic?: string, difficulty?: string): Promise<Question> => {
    const ai = initializeGenAI();
    const prompt = topic 
        ? `${QUESTION_GEN_PROMPT} Focus on the topic: ${topic}. Difficulty: ${difficulty || 'Medium'}.` 
        : `${QUESTION_GEN_PROMPT} Difficulty: ${difficulty || 'Random'}.`;

    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    title: { type: Type.STRING },
                    difficulty: { type: Type.STRING, enum: ["Easy", "Medium", "Hard"] },
                    description: { type: Type.STRING },
                    testCases: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: {
                                input: { type: Type.STRING },
                                expected: { type: Type.STRING }
                            },
                            required: ["input", "expected"]
                        }
                    },
                    initialCode: {
                        type: Type.OBJECT,
                        properties: {
                            javascript: { type: Type.STRING },
                            python: { type: Type.STRING },
                            cpp: { type: Type.STRING }
                        }
                    }
                },
                required: ["title", "difficulty", "description", "testCases", "initialCode"]
            }
        }
    });

    const data = JSON.parse(response.text || "{}");
    return {
        id: `gen_${Date.now()}`,
        ...data,
        initialCode: {
            [Language.JAVASCRIPT]: data.initialCode.javascript,
            [Language.PYTHON]: data.initialCode.python,
            [Language.CPP]: data.initialCode.cpp
        }
    };
};

// Evaluate Code (Code Runner)
export const evaluateCode = async (code: string, language: string, testCases: TestCase[]): Promise<TestResult[]> => {
    const ai = initializeGenAI();
    
    // Construct a prompt that asks the model to act as a code execution engine
    const prompt = `
    You are a strictly logical code execution engine.
    Your task is to mentally execute the provided code against the given test cases and report the results.
    
    Language: ${language}
    
    Code:
    ${code}
    
    Test Cases to Run:
    ${JSON.stringify(testCases, null, 2)}
    
    Instructions:
    1. For each test case, trace the code execution.
    2. Determine the actual output.
    3. Compare strictly with the expected output.
    4. If there is a syntax error or runtime error, report it in the 'error' field and set passed to false.
    5. Return the result as a JSON array.
    `;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            passed: { type: Type.BOOLEAN },
                            input: { type: Type.STRING },
                            expected: { type: Type.STRING },
                            actual: { type: Type.STRING },
                            error: { type: Type.STRING }
                        },
                        required: ["passed", "input", "expected", "actual"]
                    }
                }
            }
        });

        return JSON.parse(response.text || "[]");
    } catch (e) {
        console.error("Evaluation failed", e);
        // Fallback error result
        return testCases.map(tc => ({
            passed: false,
            input: tc.input,
            expected: tc.expected,
            actual: "Execution Failed",
            error: "AI Evaluation Error"
        }));
    }
};

/**
 * Robust PCM Data creator that assumes 16kHz input.
 * Optimized for performance to prevent main-thread blocking.
 */
export function createPCMData(data: Float32Array): { data: string, mimeType: string } {
    // Input is assumed to be 16kHz via AudioContext configuration
    
    // Convert Float32 (-1.0 to 1.0) to Int16
    const l = data.length;
    const int16 = new Int16Array(l);
    
    // Optimized loop for conversion
    for (let i = 0; i < l; i++) {
        const val = data[i];
        // Clamp and map to Int16 range
        const s = val < -1 ? -1 : val > 1 ? 1 : val;
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    
    // High-performance Base64 encoding
    // Processing in chunks avoids maximum call stack size exceeded errors
    let binary = '';
    const bytes = new Uint8Array(int16.buffer);
    const len = bytes.byteLength;
    const CHUNK_SIZE = 0x8000; // 32KB chunks
    
    for (let i = 0; i < len; i += CHUNK_SIZE) {
        const slice = bytes.subarray(i, Math.min(i + CHUNK_SIZE, len));
        // @ts-ignore - apply accepts Uint8Array in modern browsers but TS defines it strictly
        binary += String.fromCharCode.apply(null, slice);
    }
    
    return {
        data: btoa(binary),
        mimeType: 'audio/pcm;rate=16000'
    };
}