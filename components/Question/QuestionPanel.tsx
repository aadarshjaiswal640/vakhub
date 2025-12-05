

import React from 'react';
import { Question, TestCase, TestResult } from '../../types';
import { CheckCircle2, Circle, AlertCircle, XCircle, Play } from 'lucide-react';

interface QuestionPanelProps {
  question: Question;
  onRunTests: () => void;
  isRunning: boolean;
  testResults: TestResult[] | null;
}

declare global {
  interface Window {
    marked: {
      parse: (text: string) => string;
    };
  }
}

export const QuestionPanel: React.FC<QuestionPanelProps> = ({ question, onRunTests, isRunning, testResults }) => {
  const getMarkup = (text: string) => {
    if (typeof window !== 'undefined' && window.marked) {
      return { __html: window.marked.parse(text) };
    }
    return { __html: text };
  };

  const renderValue = (val: any) => {
    if (val === undefined || val === null) return <span className="text-gray-600 italic">undefined</span>;
    if (typeof val === 'object') {
        return JSON.stringify(val, null, 2);
    }
    return String(val);
  };

  const hasTestCases = question.testCases && Array.isArray(question.testCases) && question.testCases.length > 0;

  return (
    <div className="flex flex-col h-full bg-gray-900 text-gray-300">
      <div className="p-4 border-b border-gray-700 flex justify-between items-center bg-gray-850">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-3">
            {question.title}
            <span className={`text-xs px-2 py-1 rounded-full ${
              question.difficulty === 'Easy' ? 'bg-green-900 text-green-300' :
              question.difficulty === 'Medium' ? 'bg-yellow-900 text-yellow-300' :
              'bg-red-900 text-red-300'
            }`}>
              {question.difficulty}
            </span>
          </h2>
        </div>
        <button 
          onClick={onRunTests}
          disabled={isRunning}
          className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
            isRunning 
            ? 'bg-gray-700 text-gray-400 cursor-not-allowed' 
            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
          }`}
        >
          {isRunning ? (
            <>Running Tests...</>
          ) : (
            <>Run Code <Play size={16} fill="currentColor" /></>
          )}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        <div className="prose prose-invert prose-sm max-w-none prose-p:leading-relaxed prose-pre:bg-gray-800 prose-pre:border prose-pre:border-gray-700">
          <div dangerouslySetInnerHTML={getMarkup(question.description)} />
        </div>

        <div className="space-y-4 pt-4 border-t border-gray-800">
            <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                {testResults ? 'Test Results' : 'Test Cases'}
                {!hasTestCases && <span className="text-xs text-red-400 normal-case font-normal">(No test cases provided)</span>}
            </h3>
            
            {testResults ? (
                <div className="space-y-3">
                    {testResults.map((result, idx) => (
                        <div key={idx} className={`rounded-lg p-4 border shadow-sm ${
                            result.passed ? 'bg-green-900/10 border-green-800' : 'bg-red-900/10 border-red-800'
                        }`}>
                            <div className="flex items-center gap-2 mb-2">
                                {result.passed ? (
                                    <CheckCircle2 className="text-green-500" size={18} />
                                ) : (
                                    <XCircle className="text-red-500" size={18} />
                                )}
                                <span className={`text-sm font-semibold ${result.passed ? 'text-green-400' : 'text-red-400'}`}>
                                    {result.passed ? 'Passed' : 'Failed'}
                                </span>
                            </div>
                            
                            <div className="grid grid-cols-1 gap-2 text-xs font-mono mt-2">
                                <div>
                                    <span className="text-gray-500 uppercase tracking-wide">Input:</span>
                                    <div className="text-gray-300 bg-gray-900/50 p-2 rounded border border-gray-700/50 mt-1">{result.input}</div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <span className="text-gray-500 uppercase tracking-wide">Expected:</span>
                                        <div className="text-green-300 bg-gray-900/50 p-2 rounded border border-gray-700/50 mt-1">{result.expected}</div>
                                    </div>
                                    <div>
                                        <span className="text-gray-500 uppercase tracking-wide">Actual:</span>
                                        <div className={`p-2 rounded border border-gray-700/50 mt-1 ${result.passed ? 'text-green-300 bg-gray-900/50' : 'text-red-300 bg-red-900/20'}`}>
                                            {result.actual}
                                        </div>
                                    </div>
                                </div>
                                {result.error && (
                                    <div>
                                        <span className="text-red-500 uppercase tracking-wide">Error:</span>
                                        <div className="text-red-300 bg-red-950/50 p-2 rounded border border-red-900/50 mt-1 whitespace-pre-wrap">{result.error}</div>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                hasTestCases ? (
                    question.testCases.map((tc, idx) => (
                    <div key={idx} className="bg-gray-800/50 rounded-lg p-4 border border-gray-700 shadow-sm">
                        <div className="grid grid-cols-1 gap-4 text-sm font-mono">
                        <div>
                            <span className="text-gray-500 font-semibold text-xs uppercase tracking-wide block mb-1">Input</span>
                            <div className="text-blue-300 bg-gray-900/50 p-2.5 rounded border border-gray-700/50 whitespace-pre-wrap break-all">
                            {renderValue(tc.input)}
                            </div>
                        </div>
                        <div>
                            <span className="text-gray-500 font-semibold text-xs uppercase tracking-wide block mb-1">Expected Output</span>
                            <div className="text-green-300 bg-gray-900/50 p-2.5 rounded border border-gray-700/50 whitespace-pre-wrap break-all">
                            {renderValue(tc.expected)}
                            </div>
                        </div>
                        </div>
                    </div>
                    ))
                ) : (
                    <div className="p-6 text-center border-2 border-dashed border-gray-800 rounded-lg text-gray-500 flex flex-col items-center gap-2">
                        <AlertCircle className="opacity-50" />
                        <p>No test cases found for this problem.</p>
                    </div>
                )
            )}
        </div>
      </div>
    </div>
  );
};