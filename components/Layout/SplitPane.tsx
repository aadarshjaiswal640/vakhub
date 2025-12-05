import React, { useState, useEffect, useRef } from 'react';

interface SplitPaneProps {
  children: [React.ReactNode, React.ReactNode];
  direction?: 'horizontal' | 'vertical';
  initialSplit?: number; // percentage
  minSize?: number; // percentage
  onResize?: (size: number) => void;
}

export const SplitPane: React.FC<SplitPaneProps> = ({
  children,
  direction = 'horizontal',
  initialSplit = 50,
  minSize = 20,
  onResize
}) => {
  const [split, setSplit] = useState(initialSplit);
  const containerRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    isDragging.current = true;
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = direction === 'horizontal' ? 'col-resize' : 'row-resize';
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!isDragging.current || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    let newSplit = 0;

    if (direction === 'horizontal') {
      newSplit = ((e.clientX - rect.left) / rect.width) * 100;
    } else {
      newSplit = ((e.clientY - rect.top) / rect.height) * 100;
    }

    if (newSplit < minSize) newSplit = minSize;
    if (newSplit > 100 - minSize) newSplit = 100 - minSize;

    setSplit(newSplit);
    if (onResize) onResize(newSplit);
  };

  const handleMouseUp = () => {
    isDragging.current = false;
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = 'default';
  };

  return (
    <div 
      ref={containerRef} 
      className={`flex w-full h-full ${direction === 'horizontal' ? 'flex-row' : 'flex-col'} overflow-hidden`}
    >
      <div style={{ flexBasis: `${split}%` }} className="relative overflow-hidden">
        {children[0]}
      </div>
      
      <div 
        className={`z-10 bg-gray-700 hover:bg-indigo-500 transition-colors ${
          direction === 'horizontal' ? 'w-1 cursor-col-resize h-full' : 'h-1 cursor-row-resize w-full'
        }`}
        onMouseDown={handleMouseDown}
      />
      
      <div style={{ flexBasis: `${100 - split}%` }} className="relative overflow-hidden">
        {children[1]}
      </div>
    </div>
  );
};
