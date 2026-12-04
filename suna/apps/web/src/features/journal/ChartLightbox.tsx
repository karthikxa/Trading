'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Undo2,
  Download,
  Check,
  ExternalLink,
} from 'lucide-react';
import {
  TvCrosshairIcon,
  TvTrendLineIcon,
  TvArrowIcon,
  TvBrushIcon,
  TvRectIcon,
  TvCircleIcon,
  TvTextIcon,
  TvTrashIcon,
} from '@/features/journal/TradingViewToolIcons';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@kortix-components/dialog';
import { Button } from '@kortix-components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@kortix-components/popover';
import { cn } from '@/lib/utils';

export interface LightboxImage {
  url: string;
  title: string;
  slot?: 'HTF' | 'MTF' | 'LTF';
  tradeId?: string;
  projectId?: string;
}

interface ChartLightboxProps {
  image: LightboxImage | null;
  onClose: () => void;
  onSaveAnnotated?: (dataUrl: string, image: LightboxImage) => void;
}

export type ToolType = 'select' | 'brush' | 'line' | 'arrow' | 'rect' | 'circle' | 'text';

export type Annotation =
  | { kind: 'brush'; color: string; size: number; pts: { x: number; y: number }[] }
  | { kind: 'line' | 'arrow' | 'rect' | 'circle'; color: string; size: number; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'text'; color: string; size: number; x: number; y: number; text: string };

export const EDITOR_TOOLS: { id: ToolType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'select', label: 'Crosshair / Select', icon: TvCrosshairIcon },
  { id: 'line', label: 'Trend Line', icon: TvTrendLineIcon },
  { id: 'arrow', label: 'Arrow', icon: TvArrowIcon },
  { id: 'brush', label: 'Brush', icon: TvBrushIcon },
  { id: 'rect', label: 'Rectangle', icon: TvRectIcon },
  { id: 'circle', label: 'Circle', icon: TvCircleIcon },
  { id: 'text', label: 'Text', icon: TvTextIcon },
];

export const EDITOR_COLORS = [
  { hex: '#09090b', name: 'Black' },
  { hex: '#2962ff', name: 'Blue' },
  { hex: '#f23645', name: 'Red' },
  { hex: '#10b981', name: 'Green' },
  { hex: '#f59e0b', name: 'Amber' },
  { hex: '#7c3aed', name: 'Violet' },
  { hex: '#ffffff', name: 'White' },
];

export const EDITOR_SIZES = [2, 4, 6, 10];

export function drawAnnotation(ctx: CanvasRenderingContext2D, item: Annotation) {
  ctx.save();
  ctx.strokeStyle = item.color;
  ctx.fillStyle = item.color;
  ctx.lineWidth = item.size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (item.kind === 'brush') {
    if (item.pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(item.pts[0].x, item.pts[0].y);
    for (let i = 1; i < item.pts.length; i++) {
      ctx.lineTo(item.pts[i].x, item.pts[i].y);
    }
    ctx.stroke();
  } else if (item.kind === 'line') {
    ctx.beginPath();
    ctx.moveTo(item.x1, item.y1);
    ctx.lineTo(item.x2, item.y2);
    ctx.stroke();
  } else if (item.kind === 'arrow') {
    const angle = Math.atan2(item.y2 - item.y1, item.x2 - item.x1);
    const headLen = Math.max(12, item.size * 3.5);
    ctx.beginPath();
    ctx.moveTo(item.x1, item.y1);
    ctx.lineTo(item.x2, item.y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(item.x2, item.y2);
    ctx.lineTo(
      item.x2 - headLen * Math.cos(angle - Math.PI / 6),
      item.y2 - headLen * Math.sin(angle - Math.PI / 6),
    );
    ctx.moveTo(item.x2, item.y2);
    ctx.lineTo(
      item.x2 - headLen * Math.cos(angle + Math.PI / 6),
      item.y2 - headLen * Math.sin(angle + Math.PI / 6),
    );
    ctx.stroke();
  } else if (item.kind === 'rect') {
    ctx.strokeRect(
      Math.min(item.x1, item.x2),
      Math.min(item.y1, item.y2),
      Math.abs(item.x2 - item.x1),
      Math.abs(item.y2 - item.y1),
    );
  } else if (item.kind === 'circle') {
    const rx = Math.abs(item.x2 - item.x1) / 2;
    const ry = Math.abs(item.y2 - item.y1) / 2;
    const cx = Math.min(item.x1, item.x2) + rx;
    const cy = Math.min(item.y1, item.y2) + ry;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (item.kind === 'text') {
    const fontSize = Math.max(16, item.size * 4.5);
    ctx.font = `600 ${fontSize}px Geist, Inter, -apple-system, sans-serif`;
    ctx.fillText(item.text, item.x, item.y);
  }

  ctx.restore();
}

/**
 * Slim TradingView-style icon-rail chart preview & annotation editor dialog
 * with Open-in-New-Tab redirect button at top-right.
 */
export function ChartLightbox({ image, onClose, onSaveAnnotated }: ChartLightboxProps) {
  const [tool, setTool] = useState<ToolType>('brush');
  const [color, setColor] = useState<string>('#2962ff');
  const [strokeSize, setStrokeSize] = useState<number>(4);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [draft, setDraft] = useState<Annotation | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    setAnnotations([]);
    setDraft(null);
    setSavedNotice(false);
    imgRef.current = null;
    if (!image?.url) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = img.naturalWidth || 1600;
        canvas.height = img.naturalHeight || 880;
      }
      renderScene([], null);
    };
    img.src = image.url;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image?.url]);

  const renderScene = useCallback((items: Annotation[], currentDraft: Annotation | null) => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const item of items) drawAnnotation(ctx, item);
    if (currentDraft) drawAnnotation(ctx, currentDraft);
  }, []);

  useEffect(() => {
    renderScene(annotations, draft);
  }, [annotations, draft, renderScene]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'select') return;
    const pt = getCanvasPoint(e);
    if (tool === 'text') {
      const text = window.prompt('Enter annotation text:');
      if (text && text.trim()) {
        setAnnotations((prev) => [...prev, { kind: 'text', color, size: strokeSize, x: pt.x, y: pt.y, text: text.trim() }]);
      }
      return;
    }

    drawingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}

    if (tool === 'brush') {
      setDraft({ kind: 'brush', color, size: strokeSize, pts: [pt] });
    } else {
      setDraft({ kind: tool, color, size: strokeSize, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !draft) return;
    const pt = getCanvasPoint(e);
    if (draft.kind === 'brush') {
      setDraft({ ...draft, pts: [...draft.pts, pt] });
    } else {
      setDraft({ ...draft, x2: pt.x, y2: pt.y });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    if (draft) {
      setAnnotations((prev) => [...prev, draft]);
      setDraft(null);
    }
  };

  const handleDownload = () => {
    if (!image?.url) return;
    const a = document.createElement('a');
    a.href = image.url;
    a.download = `${(image.title || 'chart').replace(/[^a-z0-9_-]+/gi, '_')}.png`;
    a.click();
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !image || !onSaveAnnotated) return;
    const url = canvas.toDataURL('image/webp', 0.94);
    onSaveAnnotated(url, image);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleOpenNewTab = () => {
    if (!image) return;
    const proj = image.projectId || 'trading';
    const params = new URLSearchParams();
    params.set('projectId', proj);
    if (image.tradeId) params.set('tradeId', image.tradeId);
    if (image.slot) params.set('slot', image.slot);
    if (!image.tradeId && image.url) params.set('url', image.url);
    window.open(`/chart-editor?${params.toString()}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <Dialog open={!!image} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        hideCloseButton
        className="w-[95vw] max-w-6xl sm:max-w-6xl max-h-[90vh] p-0 bg-card border border-border/80 rounded-2xl shadow-2xl gap-0 overflow-hidden font-sans flex flex-col"
      >
        <DialogTitle className="sr-only">
          {image?.title || 'Chart Editor'}
        </DialogTitle>

        <div className="relative flex-1 bg-muted/15 p-3 sm:p-4 flex items-center justify-center overflow-hidden min-h-[380px]">
          {/* Top-right: Open in New Tab + Download + Close */}
          <div className="absolute right-3 top-3 z-20 flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              title="Open in OpenAlgo Chart Editor"
              aria-label="Open in OpenAlgo Chart Editor"
              onClick={handleOpenNewTab}
              className="bg-card/95 backdrop-blur-xs shadow-xs"
            >
              <ExternalLink className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              title="Download PNG"
              aria-label="Download PNG"
              onClick={handleDownload}
              className="bg-card/95 backdrop-blur-xs shadow-xs"
            >
              <Download className="size-3.5" />
            </Button>
            <DialogClose
              aria-label="Close chart preview"
              className="inline-flex items-center justify-center size-7 rounded-md bg-card/95 text-muted-foreground hover:text-foreground hover:bg-foreground/5 border border-border shadow-xs backdrop-blur-xs transition-colors cursor-pointer"
            >
              <X className="size-3.5" />
            </DialogClose>
          </div>

          {image && (
            <img
              src={image.url}
              alt={image.title}
              className="block max-w-full max-h-[calc(90vh-32px)] w-auto h-auto rounded-xl border border-border/60 bg-white shadow-sm object-contain select-none"
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
