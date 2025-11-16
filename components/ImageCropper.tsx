
import React, { useEffect, useRef, useState } from 'react';
import { Point } from '../types';
import { Check, RotateCcw } from 'lucide-react';

interface ImageCropperProps {
  imageSrc: string;
  initialCorners: Point[]; // Normalized 0-1
  onConfirm: (corners: Point[]) => void;
  onCancel: () => void;
}

export const ImageCropper: React.FC<ImageCropperProps> = ({ 
  imageSrc, 
  initialCorners, 
  onConfirm, 
  onCancel 
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [corners, setCorners] = useState<Point[]>(initialCorners);
  const [activePointIndex, setActivePointIndex] = useState<number | null>(null);

  // Handle dragging logic
  const handleMove = (clientX: number, clientY: number) => {
    if (activePointIndex === null || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const x = (clientX - rect.left) / rect.width;
    const y = (clientY - rect.top) / rect.height;

    // Clamp between 0 and 1
    const clampedX = Math.max(0, Math.min(1, x));
    const clampedY = Math.max(0, Math.min(1, y));

    setCorners(prev => {
      const newCorners = [...prev];
      newCorners[activePointIndex] = { x: clampedX, y: clampedY };
      return newCorners;
    });
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    // Prevent scroll while cropping
    if(activePointIndex !== null) e.preventDefault();
    handleMove(e.touches[0].clientX, e.touches[0].clientY);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (activePointIndex !== null) {
      handleMove(e.clientX, e.clientY);
    }
  };

  const handleUp = () => setActivePointIndex(null);

  useEffect(() => {
    window.addEventListener('mouseup', handleUp);
    window.addEventListener('touchend', handleUp);
    return () => {
      window.removeEventListener('mouseup', handleUp);
      window.removeEventListener('touchend', handleUp);
    };
  }, []);

  // Convert normalized coordinates to percentage for CSS positioning of Handles
  const getStyle = (point: Point) => ({
    left: `${point.x * 100}%`,
    top: `${point.y * 100}%`
  });

  return (
    <div className="flex flex-col h-full w-full bg-slate-900 fixed inset-0 z-[60] animate-in fade-in duration-200">
      <div className="p-4 text-white flex justify-between items-center bg-slate-900 border-b border-slate-800">
        <h3 className="font-bold text-lg">Adjust Corners</h3>
        <p className="text-xs text-slate-400">Drag corners to align with document</p>
      </div>

      <div className="flex-1 flex items-center justify-center p-4 overflow-hidden select-none touch-none">
        <div 
          ref={containerRef}
          className="relative max-w-full max-h-full shadow-2xl"
          onMouseMove={handleMouseMove}
          onTouchMove={handleTouchMove}
        >
          <img 
            src={imageSrc} 
            alt="Crop Target" 
            className="max-h-[75vh] max-w-[90vw] object-contain pointer-events-none select-none block"
            onDragStart={(e) => e.preventDefault()}
          />

          {/* SVG Overlay for Connecting Lines */}
          {/* We use viewBox 0-100 to easily map normalized 0-1 coordinates to 0-100 */}
          {/* vectorEffect="non-scaling-stroke" ensures the line stays the same thickness even if the SVG stretches */}
          <svg 
            className="absolute inset-0 w-full h-full pointer-events-none overflow-visible" 
            viewBox="0 0 100 100" 
            preserveAspectRatio="none"
          >
            <path 
              d={`M ${corners[0].x * 100} ${corners[0].y * 100} 
                  L ${corners[1].x * 100} ${corners[1].y * 100} 
                  L ${corners[2].x * 100} ${corners[2].y * 100} 
                  L ${corners[3].x * 100} ${corners[3].y * 100} Z`}
              fill="rgba(59, 130, 246, 0.15)"
              stroke="#3b82f6"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {/* Draggable Handles */}
          {corners.map((p, i) => (
            <div
              key={i}
              className="absolute w-10 h-10 -ml-5 -mt-5 cursor-move flex items-center justify-center z-20 group touch-manipulation"
              style={getStyle(p)}
              onMouseDown={() => setActivePointIndex(i)}
              onTouchStart={() => setActivePointIndex(i)}
            >
               {/* Visual Circle */}
              <div className={`w-5 h-5 rounded-full border-[3px] border-white shadow-lg transition-transform ${activePointIndex === i ? 'bg-blue-500 scale-125' : 'bg-blue-600 group-hover:scale-110'}`} />
            </div>
          ))}
        </div>
      </div>

      <div className="p-4 md:p-6 bg-slate-900 border-t border-slate-800 flex gap-4 justify-between items-center safe-area-bottom">
        <button 
          onClick={onCancel}
          className="flex items-center gap-2 px-4 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl transition-all font-medium text-sm md:text-base"
        >
          <RotateCcw className="w-4 h-4 md:w-5 md:h-5" /> Cancel
        </button>
        <button 
          onClick={() => onConfirm(corners)}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl shadow-lg shadow-blue-900/20 transition-all font-bold text-sm md:text-base"
        >
          <Check className="w-4 h-4 md:w-5 md:h-5" /> Confirm Scan
        </button>
      </div>
    </div>
  );
};
