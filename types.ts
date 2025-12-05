

export enum Language {
  JAVASCRIPT = 'javascript',
  PYTHON = 'python',
  CPP = 'cpp'
}

export interface Question {
  id: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  description: string;
  testCases: TestCase[];
  initialCode: Record<Language, string>;
}

export interface TestCase {
  input: string;
  expected: string;
}

export interface TestResult {
  passed: boolean;
  input: string;
  expected: string;
  actual: string;
  error?: string;
}

export interface VisualState {
  mode: 'whiteboard' | 'flowchart';
  whiteboard: string;
  flowchart: string; // Mermaid code
  flowchartDescription?: string; // Caption for flowchart
  aiPointer?: { x: number; y: number; visible: boolean }; // 0-100 percentages
  userPointer?: { x: number; y: number; visible: boolean };
}

export interface EditorHighlight {
  startLine: number;
  endLine: number;
  active: boolean;
}

export interface UserContext {
  selection: string;
  selectionSource: 'editor' | 'whiteboard' | 'none';
  pointer: { x: number; y: number; target: 'whiteboard' | 'flowchart' | 'none' };
}

// Gemini Types
export type LiveConfig = {
  model: string;
  systemInstruction: string;
  tools: any[];
};