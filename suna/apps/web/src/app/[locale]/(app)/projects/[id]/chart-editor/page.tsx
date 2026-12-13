'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import {
  Undo2,
  Trash2,
  Download,
  Check,
  ArrowLeft,
} from 'lucide-react';
import { Button } from '@kortix-components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@kortix-components/popover';
import { cn } from '@/lib/utils';
import { getJournalTrades, getLocalTrades, saveJournalTrade } from '@/features/journal/storage';
import type { JournalTrade } from '@/features/journal/types';
import {
  EDITOR_TOOLS,
  EDITOR_COLORS,
  EDITOR_SIZES,
  drawAnnotation,
  type ToolType,
  type Annotation,
} from '@/features/journal/ChartLightbox';

export default function ChartEditorPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const projectId = params?.id || 'trading';
  const tradeId = searchParams.get('tradeId') || '';
  const slot = (searchParams.get('slot') || 'HTF').toUpperCase() as 'HTF' | 'MTF' | 'LTF';
  const fallbackUrl = searchParams.get('url') || '';

  const [trade, setTrade] = useState<JournalTrade | null>(null);
  const [imageUrl, setImageUrl] = useState<string>(fallbackUrl);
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
    if (!tradeId) return;
    let active = true;
    const pick = (list: JournalTrade[]) => {
      const found = list.find((t) => t.id === tradeId);
      if (!found || !active) return;
      setTrade(found);
      const url =
        slot === 'MTF' ? found.chartMtf : slot === 'LTF' ? found.chartLtf : found.chartHtf;
      if (url) setImageUrl(url);
    };
    pick(getLocalTrades());
    void getJournalTrades(projectId).then(pick);
    return () => {
      active = false;
    };
  }, [tradeId, slot, projectId]);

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
    if (!imageUrl) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = img.naturalWidth || 1600;
        canvas.height = img.naturalHeight || 880;
      }
      renderScene(annotations, draft);
    };
    img.src = imageUrl;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageUrl]);

  useEffect(() => {
    renderScene(annotations, draft);
  }, [annotations, draft, renderScene]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / Math.max(1, rect.width),
      y: ((e.clientY - rect.top) * canvas.height) / Math.max(1, rect.height),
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
    } else if (draft.kind !== 'text') {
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
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${trade?.instrument || 'chart'}_${slot}.png`;
    a.click();
  };

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !trade) return;
    const url = canvas.toDataURL('image/webp', 0.94);
    const field = slot === 'MTF' ? 'chartMtf' : slot === 'LTF' ? 'chartLtf' : 'chartHtf';
    const updated = { ...trade, [field]: url };
    setTrade(updated);
    await saveJournalTrade(updated, projectId);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="flex h-screen w-screen flex-col bg-background text-foreground font-sans overflow-hidden">
      <header className="flex items-center justify-between px-4 py-2.5 border-b border-border/60 bg-card shrink-0">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => window.close()}
            className="h-8 gap-1.5 text-xs"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back</span>
          </Button>
          <span className="text-sm font-semibold">
            {trade ? `${trade.instrument} · ${slot}` : `Chart Editor · ${slot}`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleDownload} className="h-8 text-xs gap-1.5 rounded-lg">
            <Download className="size-3.5" />
            <span>Download PNG</span>
          </Button>
          {trade && (
            <Button type="button" size="sm" onClick={handleSave} className="h-8 text-xs gap-1.5 rounded-lg">
              <Check className="size-3.5" />
              <span>{savedNotice ? 'Saved!' : 'Save to Trade'}</span>
            </Button>
          )}
        </div>
      </header>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <aside className="w-12 shrink-0 border-r border-border/60 bg-muted/20 py-3 flex flex-col items-center gap-1.5 overflow-y-auto">
          {EDITOR_TOOLS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                title={t.label}
                onClick={() => setTool(t.id)}
                className={cn(
                  'size-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer',
                  tool === t.id
                    ? 'bg-foreground text-background shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/70',
                )}
              >
                <Icon className="size-4" />
              </button>
            );
          })}

          <div className="w-6 h-px bg-border/60 my-1" />

          <Popover>
            <PopoverTrigger asChild>
              <button type="button" title="Color" className="size-8 rounded-lg flex items-center justify-center hover:bg-muted/70 cursor-pointer">
                <span className="size-4 rounded-full border border-border" style={{ backgroundColor: color }} />
              </button>
            </PopoverTrigger>
            <PopoverContent side="right" className="w-auto p-2 rounded-xl border border-border bg-popover shadow-xl flex items-center gap-1.5">
              {EDITOR_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={c.name}
                  onClick={() => setColor(c.hex)}
                  className={cn(
                    'size-5 rounded-full border cursor-pointer',
                    color === c.hex ? 'ring-2 ring-foreground ring-offset-1' : 'border-border/80',
                  )}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </PopoverContent>
          </Popover>

          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                title={`Brush size (${strokeSize}px)`}
                className="size-8 rounded-lg flex items-center justify-center text-[10px] font-semibold tabular-nums text-muted-foreground hover:text-foreground hover:bg-muted/70 cursor-pointer"
              >
                {strokeSize}px
              </button>
            </PopoverTrigger>
            <PopoverContent side="right" className="w-auto p-1.5 rounded-xl border border-border bg-popover shadow-xl flex items-center gap-1">
              {EDITOR_SIZES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStrokeSize(s)}
                  className={cn(
                    'px-2 py-1 rounded-md text-[11px] font-medium tabular-nums cursor-pointer',
                    strokeSize === s ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted/70',
                  )}
                >
                  {s}px
                </button>
              ))}
            </PopoverContent>
          </Popover>

          <div className="w-6 h-px bg-border/60 my-1" />

          <button
            type="button"
            title="Undo"
            disabled={annotations.length === 0}
            onClick={() => setAnnotations((prev) => prev.slice(0, -1))}
            className="size-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 disabled:opacity-30 cursor-pointer"
          >
            <Undo2 className="size-4" />
          </button>
          <button
            type="button"
            title="Clear all"
            disabled={annotations.length === 0}
            onClick={() => setAnnotations([])}
            className="size-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-rose-600 hover:bg-muted/70 disabled:opacity-30 cursor-pointer"
          >
            <Trash2 className="size-4" />
          </button>
        </aside>

        <main className="flex-1 bg-muted/15 p-4 flex items-center justify-center overflow-hidden">
          {imageUrl ? (
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className={cn(
                'block max-w-full max-h-full w-auto h-auto rounded-xl border border-border/60 bg-white shadow-sm select-none touch-none',
                tool === 'select' ? 'cursor-default' : tool === 'text' ? 'cursor-text' : 'cursor-crosshair',
              )}
            />
          ) : (
            <div className="text-sm text-muted-foreground">Loading chart snapshot...</div>
          )}
        </main>
      </div>
    </div>
  );
}
