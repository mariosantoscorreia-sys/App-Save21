import React, { useEffect, useRef, useState } from 'react';
import { Eraser } from 'lucide-react';

interface SignaturePadProps {
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
  caption?: string;
  compact?: boolean;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({
  value,
  onChange,
  caption = 'Assinatura do cliente ou responsável de obra',
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasStrokesRef = useRef<boolean>(Boolean(value));
  const lastEmittedRef = useRef<string | undefined>(value);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasStrokes, setHasStrokes] = useState<boolean>(Boolean(value));

  useEffect(() => {
    if (value === lastEmittedRef.current && hasStrokesRef.current === Boolean(value)) {
      // Ainda assim desenha no mount inicial
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (isDrawing) return;
    if (value && value === lastEmittedRef.current && canvas.dataset.renderedSrc === value) {
      return;
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (value) {
      const img = new Image();
      img.onload = () => {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const pad = 14;
        const maxW = canvas.width - pad * 2;
        const maxH = canvas.height - pad * 2;
        const scale = Math.min(maxW / (img.width || maxW), maxH / (img.height || maxH));
        const drawW = (img.width || maxW) * scale;
        const drawH = (img.height || maxH) * scale;
        const dx = (canvas.width - drawW) / 2;
        const dy = (canvas.height - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);
        canvas.dataset.renderedSrc = value;
      };
      img.src = value;
      hasStrokesRef.current = true;
      setHasStrokes(true);
    } else {
      delete canvas.dataset.renderedSrc;
      hasStrokesRef.current = false;
      setHasStrokes(false);
    }
    lastEmittedRef.current = value;
  }, [value, isDrawing]);

  const getCoordinates = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCoordinates(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
    setIsDrawing(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    hasStrokesRef.current = true;
    setHasStrokes(true);
  };

  const finishStroke = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas && hasStrokesRef.current) {
      const dataUrl = canvas.toDataURL('image/png');
      canvas.dataset.renderedSrc = dataUrl;
      lastEmittedRef.current = dataUrl;
      onChange(dataUrl);
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    delete canvas.dataset.renderedSrc;
    hasStrokesRef.current = false;
    lastEmittedRef.current = undefined;
    setHasStrokes(false);
    onChange(undefined);
  };

  return (
    <div className="space-y-2">
      <div className="relative rounded-xl border border-slate-300 bg-white overflow-hidden">
        <canvas
          ref={canvasRef}
          width={640}
          height={200}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className={`w-full ${compact ? 'h-28 sm:h-32' : 'h-40 sm:h-44'} touch-none cursor-crosshair block`}
        />
        {!hasStrokes && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
            Assinar aqui com o dedo ou rato
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-500">{caption}</span>
        <button
          type="button"
          onClick={handleClear}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
        >
          <Eraser className="h-3.5 w-3.5" />
          Limpar Assinatura
        </button>
      </div>
    </div>
  );
};
