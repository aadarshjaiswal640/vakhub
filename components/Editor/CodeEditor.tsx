

import React, { useEffect, useRef, useLayoutEffect } from 'react';
import { EditorHighlight, Language } from '../../types';

interface CodeEditorProps {
  code: string;
  language: Language;
  onChange: (code: string) => void;
  onSelectionChange: (selection: string) => void;
  highlight: EditorHighlight;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({ code, language, onChange, onSelectionChange, highlight }) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to highlight
  useEffect(() => {
    if (highlight.active && highlight.startLine > 0 && textareaRef.current) {
        const lineHeight = 24; // 1.5rem
        const paddingTop = 16; // 1rem
        
        const lineTop = ((highlight.startLine - 1) * lineHeight) + paddingTop;
        const containerHeight = textareaRef.current.clientHeight;
        const scrollPos = lineTop - (containerHeight / 2) + (lineHeight / 2);
        
        textareaRef.current.scrollTo({
            top: Math.max(0, scrollPos),
            behavior: 'smooth'
        });
    }
  }, [highlight]);

  // Sync scroll positions immediately after render to prevent jitter
  useLayoutEffect(() => {
    if (textareaRef.current) {
        const { scrollTop, scrollLeft } = textareaRef.current;
        if (backdropRef.current) {
            backdropRef.current.scrollTop = scrollTop;
            backdropRef.current.scrollLeft = scrollLeft;
        }
        if (lineNumbersRef.current) {
            lineNumbersRef.current.scrollTop = scrollTop;
        }
    }
  });

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    const { scrollTop, scrollLeft } = e.currentTarget;
    
    // Sync Backdrop
    if (backdropRef.current) {
      backdropRef.current.scrollTop = scrollTop;
      backdropRef.current.scrollLeft = scrollLeft;
    }
    
    // Sync Line Numbers
    if (lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = scrollTop;
    }
  };

  const handleSelect = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const target = e.currentTarget;
    const start = target.selectionStart;
    const end = target.selectionEnd;
    
    if (start !== end) {
        const selectedText = target.value.substring(start, end);
        onSelectionChange(selectedText);
    } else {
        onSelectionChange(""); // Clear selection
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const target = e.target as HTMLTextAreaElement;
    const { selectionStart, selectionEnd, value } = target;

    // 1. Tab Key: Insert 2 spaces
    if (e.key === 'Tab') {
      e.preventDefault();
      const newCode = value.substring(0, selectionStart) + '  ' + value.substring(selectionEnd);
      onChange(newCode);
      // Defer cursor update to ensure React state update has processed
      requestAnimationFrame(() => {
        if(textareaRef.current) {
            textareaRef.current.selectionStart = textareaRef.current.selectionEnd = selectionStart + 2;
        }
      });
      return;
    }

    // 2. Auto-close pairs
    const pairs: Record<string, string> = {
      '(': ')',
      '{': '}',
      '[': ']',
      '"': '"',
      "'": "'",
      '`': '`'
    };

    if (pairs[e.key]) {
      e.preventDefault();
      const closeChar = pairs[e.key];
      const newCode = value.substring(0, selectionStart) + e.key + closeChar + value.substring(selectionEnd);
      onChange(newCode);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = textareaRef.current.selectionEnd = selectionStart + 1;
        }
      });
      return;
    }

    // Skip closing char if typing it over
    const closeChars = Object.values(pairs);
    if (closeChars.includes(e.key)) {
        if (value[selectionStart] === e.key) {
            e.preventDefault();
            requestAnimationFrame(() => {
                if (textareaRef.current) {
                   textareaRef.current.selectionStart = textareaRef.current.selectionEnd = selectionStart + 1;
                }
            });
            return;
        }
    }

    // 3. Enter Key: Smart Indentation
    if (e.key === 'Enter') {
      e.preventDefault();
      
      const linesBefore = value.substring(0, selectionStart).split('\n');
      const currentLine = linesBefore[linesBefore.length - 1];
      
      const indentMatch = currentLine.match(/^(\s*)/);
      let indent = indentMatch ? indentMatch[1] : '';
      
      const trimmed = currentLine.trim();
      
      // Increase indent for openers
      if (trimmed.endsWith('{') || trimmed.endsWith('(') || trimmed.endsWith('[') || 
         (language === Language.PYTHON && trimmed.endsWith(':'))) {
        indent += '  ';
      }

      // Handle split block (e.g. {<Enter>})
      const nextChar = value[selectionStart];
      const isSplittingBlock = (trimmed.endsWith('{') && nextChar === '}') || 
                               (trimmed.endsWith('[') && nextChar === ']') ||
                               (trimmed.endsWith('(') && nextChar === ')');

      let newCode;
      let cursorOffset;

      if (isSplittingBlock) {
        // Create: Newline -> Indent -> Newline -> Dedent
        const baseIndent = indent.substring(0, Math.max(0, indent.length - 2));
        newCode = value.substring(0, selectionStart) + '\n' + indent + '\n' + baseIndent + value.substring(selectionEnd);
        cursorOffset = 1 + indent.length;
      } else {
        // Normal Newline with Indent
        newCode = value.substring(0, selectionStart) + '\n' + indent + value.substring(selectionEnd);
        cursorOffset = 1 + indent.length;
      }

      onChange(newCode);
      requestAnimationFrame(() => {
         if(textareaRef.current) {
           textareaRef.current.selectionStart = textareaRef.current.selectionEnd = selectionStart + cursorOffset;
         }
      });
    }
  };

  const getHighlightedCode = (text: string) => {
    if (!text) return '';

    // Regex to capture: comments, strings, keywords, numbers, function calls
    const regex = /((?:\/\/|#).*)|((?:'(?:\\.|[^'])*')|(?:"(?:\\.|[^"])*")|(?:`(?:\\.|[^`])*`))|(\b(?:function|return|var|let|const|if|else|for|while|class|public|private|int|float|string|void|def|pass|import|from|export|default|extends|implements|interface|type|async|await|try|catch|switch|case|break|continue|new|this|typeof|instanceof)\b)|(\b\d+\b)|(\b[a-zA-Z_]\w*(?=\())/g;
    
    let lastIndex = 0;
    let html = '';
    
    text.replace(regex, (match, comment, string, keyword, number, func, offset) => {
        // Append text before the match (escaped)
        const pre = text.slice(lastIndex, offset);
        html += pre.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        
        if (comment) {
            html += `<span class="tok-com">${comment.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span>`;
        } else if (string) {
            html += `<span class="tok-str">${string.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span>`;
        } else if (keyword) {
            html += `<span class="tok-kw">${keyword}</span>`;
        } else if (number) {
            html += `<span class="tok-num">${number}</span>`;
        } else if (func) {
            html += `<span class="tok-fn">${func}</span>`;
        }
        
        lastIndex = offset + match.length;
        return match;
    });

    // Append remaining text
    html += text.slice(lastIndex).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    
    return html;
  };

  const renderHighlights = () => {
    if (!highlight.active) return null;
    const lines = code.split('\n');
    return lines.map((_, index) => {
      const lineNum = index + 1;
      if (lineNum >= highlight.startLine && lineNum <= highlight.endLine) {
        return (
          <div 
            key={index} 
            className="absolute left-0 right-0 bg-yellow-500/20 pointer-events-none z-0 border-l-2 border-yellow-500 transition-all duration-300"
            // Adjusted top to account for pt-4 (1rem = 16px)
            style={{ top: `calc(1rem + ${index * 1.5}rem)`, height: '1.5rem' }}
          />
        );
      }
      return null;
    });
  };

  return (
    <div className="relative w-full h-full bg-gray-900 font-mono text-sm overflow-hidden flex flex-col group">
      <div className="flex justify-between items-center px-4 py-2 bg-gray-800 border-b border-gray-700 select-none">
        <span className="text-gray-400 text-xs font-medium">
            main.{language === Language.PYTHON ? 'py' : language === Language.CPP ? 'cpp' : 'js'}
        </span>
        <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]"></div>
            <span className="text-xs text-gray-500">Live Editor</span>
        </div>
      </div>
      
      <div className="relative flex-1 overflow-hidden">
        {/* Line Numbers */}
        <div 
            ref={lineNumbersRef}
            className="absolute left-0 top-0 bottom-0 w-12 bg-gray-850 border-r border-gray-700 text-right pr-3 pt-4 text-gray-600 select-none z-10 pointer-events-none font-mono text-xs leading-6 overflow-hidden"
            aria-hidden="true"
        >
          {code.split('\n').map((_, i) => (
            <div key={i} className="h-6">{i + 1}</div>
          ))}
          <div className="h-32"></div>
        </div>

        {/* Highlight Overlay - Moves exactly with textarea */}
        <div 
          ref={backdropRef}
          className="absolute left-12 right-0 top-0 bottom-0 overflow-hidden pointer-events-none"
          aria-hidden="true"
        >
           <div className="relative w-full min-h-full p-4 pt-4">
             {renderHighlights()}
             <pre 
               className="m-0 p-0 leading-6 whitespace-pre font-mono text-gray-100"
               style={{ tabSize: 2 }}
               dangerouslySetInnerHTML={{ __html: getHighlightedCode(code) + '\n' }} 
             />
             <div className="h-32"></div>
           </div>
        </div>

        {/* Text Area */}
        <textarea
          ref={textareaRef}
          value={code}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onScroll={handleScroll}
          onSelect={handleSelect}
          className="absolute left-12 right-0 top-0 bottom-0 w-[calc(100%-3rem)] h-full p-4 pt-4 bg-transparent text-transparent caret-white resize-none border-none focus:outline-none font-mono leading-6 whitespace-pre z-20 overflow-auto"
          style={{ tabSize: 2 }}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
        />
      </div>
    </div>
  );
};