import React, { useEffect, useRef, useState } from 'react';
import { SupportBarRect } from '../types';

interface Props {
  isOpen: boolean;
  baseImage: HTMLImageElement | null;
  dimY: number;
  supportBars: SupportBarRect[];
  setSupportBars: React.Dispatch<React.SetStateAction<SupportBarRect[]>>;
  onHeightDetected: (newHeight: number) => void;
  onClose: () => void;
}

export const RacewayDrawOverlay: React.FC<Props> = ({
  isOpen,
  baseImage,
  dimY,
  supportBars,
  setSupportBars,
  onHeightDetected,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [currentRect, setCurrentRect] = useState<SupportBarRect | null>(null);
  const isDrawingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const currentRectRef = useRef<SupportBarRect | null>(null);

  const renderCanvas = (activePreview: SupportBarRect | null = currentRectRef.current) => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || !baseImage) return;

    const maxW = container.clientWidth * 0.9 || 800;
    const maxH = container.clientHeight * 0.78 || 550;
    const imgRatio = baseImage.width / Math.max(1, baseImage.height);

    let cW = maxW;
    let cH = cW / imgRatio;
    if (cH > maxH) {
      cH = maxH;
      cW = cH * imgRatio;
    }

    canvas.width = Math.max(1, Math.round(cW));
    canvas.height = Math.max(1, Math.round(cH));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(baseImage, 0, 0, canvas.width, canvas.height);

    const drawBox = (rect: SupportBarRect) => {
      if (rect.w <= 0 || rect.h <= 0) return;
      const rx = rect.x * canvas.width;
      const ry = rect.y * canvas.height;
      const rw = rect.w * canvas.width;
      const rh = rect.h * canvas.height;
      ctx.fillStyle = 'rgba(0, 255, 0, 0.4)';
      ctx.strokeStyle = '#00ff00';
      ctx.lineWidth = 3;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
    };

    supportBars.forEach(drawBox);
    if (activePreview) drawBox(activePreview);
  };

  useEffect(() => {
    if (!isOpen) return;
    renderCanvas();
  }, [isOpen, baseImage, supportBars, currentRect]);

  useEffect(() => {
    if (!isOpen) return;

    const handleMouseMove = (e: MouseEvent) => {
      const canvas = canvasRef.current;
      if (!isDrawingRef.current || !currentRectRef.current || !canvas) return;
      const rect = canvas.getBoundingClientRect();
      const curX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const curY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const next: SupportBarRect = {
        x: Math.min(dragStartRef.current.x, curX),
        y: Math.min(dragStartRef.current.y, curY),
        w: Math.abs(curX - dragStartRef.current.x),
        h: Math.abs(curY - dragStartRef.current.y),
      };
      currentRectRef.current = next;
      setCurrentRect(next);
    };

    const handleMouseUp = () => {
      if (isDrawingRef.current && currentRectRef.current && currentRectRef.current.w > 0 && currentRectRef.current.h > 0) {
        const finished = currentRectRef.current;
        const safeDimY = dimY > 0 ? dimY : 20;
        onHeightDetected(parseFloat((finished.h * safeDimY).toFixed(2)));
        setSupportBars(prev =>
          [...prev, finished].map(r => ({
            ...r,
            h: r.y + finished.h > 1.0 ? 1.0 - r.y : finished.h,
          }))
        );
      }
      isDrawingRef.current = false;
      currentRectRef.current = null;
      setCurrentRect(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (supportBars.length > 0 && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const nudge = 0.002;
        setSupportBars(prev => {
          if (prev.length === 0) return prev;
          const next = [...prev];
          const last = { ...next[next.length - 1] };
          if (e.key === 'ArrowUp') last.y -= nudge;
          if (e.key === 'ArrowDown') last.y += nudge;
          if (e.key === 'ArrowLeft') last.x -= nudge;
          if (e.key === 'ArrowRight') last.x += nudge;
          next[next.length - 1] = last;
          return next;
        });
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, dimY, supportBars.length, onClose, onHeightDetected, setSupportBars]);

  if (!isOpen) return null;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-slate-900/90 backdrop-blur-sm flex flex-col items-center justify-center p-4"
    >
      <div className="mb-4 bg-white px-4 py-2.5 rounded-lg shadow-xl flex flex-wrap items-center gap-3">
        <span className="font-bold text-sm text-blue-900">Raceway Tool</span>
        <span className="text-xs text-slate-600 border-r border-slate-300 pr-3">
          Click & drag to draw. Arrow keys to nudge position.
        </span>
        <button
          type="button"
          onClick={() => {
            setSupportBars([]);
            setCurrentRect(null);
          }}
          className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded cursor-pointer"
        >
          Clear Box
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded cursor-pointer"
        >
          Confirm & Return
        </button>
      </div>

      <canvas
        ref={canvasRef}
        onMouseDown={e => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const rect = canvas.getBoundingClientRect();
          const startX = (e.clientX - rect.left) / rect.width;
          const startY = (e.clientY - rect.top) / rect.height;
          dragStartRef.current = { x: startX, y: startY };
          isDrawingRef.current = true;
          const initRect = { x: startX, y: startY, w: 0, h: 0 };
          currentRectRef.current = initRect;
          setCurrentRect(initRect);
        }}
        className="border-2 border-slate-400 rounded shadow-2xl bg-white cursor-crosshair max-w-full max-h-[80vh]"
      />
    </div>
  );
};
