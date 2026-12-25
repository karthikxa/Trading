'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Vela } from '@luxalgo/vela';
import { cn } from '@/lib/utils';

const COLOR_SWATCHES = ['#2962ff', '#089981', '#f23645', '#ff9800', '#8b5cf6', '#131722'];
const LINE_WIDTHS = [1, 2, 3, 4] as const;
const LINE_STYLES = ['solid', 'dashed', 'dotted'] as const;

export interface TvFloatingDrawingBarProps {
  getChart: () => Vela | null;
}

export default function TvFloatingDrawingBar({ getChart }: TvFloatingDrawingBarProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lineColor, setLineColor] = useState<string>('#2962ff');
  const [lineWidth, setLineWidth] = useState<number>(2);
  const [lineStyle, setLineStyle] = useState<string>('solid');
  const [locked, setLocked] = useState<boolean>(false);
  const [openPopover, setOpenPopover] = useState<'color' | 'width' | 'style' | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let attachedChart: Vela | null = null;
    const unsubs: Array<() => void> = [];

    const syncFromStore = (chart: Vela, id: string | null) => {
      if (!id) {
        setSelectedId(null);
        setOpenPopover(null);
        return;
      }
      const doc = chart.drawings.all().find((d) => d.id === id);
      if (!doc) {
        setSelectedId(null);
        return;
      }
      setSelectedId(id);
      setLineColor(doc.style?.lineColor || '#2962ff');
      setLineWidth(doc.style?.lineWidth || 2);
      setLineStyle(doc.style?.lineStyle || 'solid');
      setLocked(Boolean(doc.locked));
    };

    const attach = (chart: Vela) => {
      attachedChart = chart;
      unsubs.push(
        chart.on('drawing:selected', ({ id }: { id: string | null }) => {
          syncFromStore(chart, id);
        }),
        chart.on('drawing:removed', ({ id }: { id: string }) => {
          setSelectedId((prev) => (prev === id ? null : prev));
        }),
      );
    };

    const existing = getChart();
    let timer: number | null = null;
    if (existing) {
      attach(existing);
    } else {
      timer = window.setInterval(() => {
        const ch = getChart();
        if (ch && ch !== attachedChart) {
          attach(ch);
          if (timer !== null) window.clearInterval(timer);
        }
      }, 250);
    }

    return () => {
      if (timer !== null) window.clearInterval(timer);
      for (const off of unsubs) off();
    };
  }, [getChart]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      setPos({
        x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
        y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  if (!selectedId) return null;

  const patchStyle = (patch: Partial<{ lineColor: string; lineWidth: number; lineStyle: 'solid' | 'dashed' | 'dotted' }>) => {
    const chart = getChart();
    if (!chart || !selectedId) return;
    const doc = chart.drawings.all().find((d) => d.id === selectedId);
    if (!doc) return;
    chart.drawings.update(selectedId, {
      style: { ...doc.style, ...patch },
    });
    if (patch.lineColor) setLineColor(patch.lineColor);
    if (patch.lineWidth) setLineWidth(patch.lineWidth);
    if (patch.lineStyle) setLineStyle(patch.lineStyle);
  };

  const handleToggleLock = () => {
    const chart = getChart();
    if (!chart || !selectedId) return;
    const next = !locked;
    chart.drawings.lock(selectedId, next);
    setLocked(next);
  };

  const handleOpenSettings = () => {
    const chart = getChart();
    if (!chart || !selectedId) return;
    chart.drawings.openSettings(selectedId);
  };

  const handleDelete = () => {
    const chart = getChart();
    if (!chart || !selectedId) return;
    chart.drawings.remove(selectedId);
    setSelectedId(null);
  };

  const handleDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    const rect = barRef.current?.getBoundingClientRect();
    const parentRect = barRef.current?.offsetParent?.getBoundingClientRect();
    const origX = pos ? pos.x : rect && parentRect ? rect.left - parentRect.left : 220;
    const origY = pos ? pos.y : rect && parentRect ? rect.top - parentRect.top : 56;
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX, origY };
  };

  return (
    <div
      ref={barRef}
      style={{
        borderRadius: '6px',
        boxShadow: 'rgb(219, 219, 219) 0px 0px 2px 0px, rgb(235, 235, 235) 0px 3px 9px 0px',
        ...(pos
          ? { left: `${pos.x}px`, top: `${pos.y}px` }
          : { left: '50%', top: '58px', transform: 'translateX(-50%)' }),
      }}
      className="absolute z-40 flex h-[38px] items-center gap-0.5 bg-white dark:bg-[#1e222d] px-1.5 text-[#131722] dark:text-[#d1d4dc] select-none"
    >
      {/* Drag Handle */}
      <button
        type="button"
        onMouseDown={handleDragStart}
        title="Drag toolbar"
        className="flex h-7 w-5 items-center justify-center text-[#b2b5be] hover:text-[#131722] dark:hover:text-white cursor-grab active:cursor-grabbing"
      >
        <svg width="8" height="14" viewBox="0 0 8 14" fill="currentColor" aria-hidden="true">
          <circle cx="2" cy="2" r="1.2" />
          <circle cx="6" cy="2" r="1.2" />
          <circle cx="2" cy="7" r="1.2" />
          <circle cx="6" cy="7" r="1.2" />
          <circle cx="2" cy="12" r="1.2" />
          <circle cx="6" cy="12" r="1.2" />
        </svg>
      </button>

      <div className="mx-0.5 h-5 w-px bg-[#e0e3eb] dark:bg-[#2a2e39]" />

      {/* Line Color */}
      <div className="relative">
        <button
          type="button"
          title="Line Color"
          onClick={() => setOpenPopover((p) => (p === 'color' ? null : 'color'))}
          className="flex h-7 w-7 flex-col items-center justify-center rounded-[4px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer"
        >
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M13.5 3.5l3 3L7 16H4v-3l9.5-9.5z" />
          </svg>
          <span className="mt-[1px] h-[3px] w-4 rounded-full" style={{ backgroundColor: lineColor }} />
        </button>
        {openPopover === 'color' && (
          <div className="absolute left-0 top-[42px] flex items-center gap-1.5 rounded-[6px] border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#1e222d] p-2 shadow-lg">
            {COLOR_SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  patchStyle({ lineColor: c });
                  setOpenPopover(null);
                }}
                style={{ backgroundColor: c }}
                className={cn(
                  'h-5 w-5 rounded-[4px] cursor-pointer transition-transform hover:scale-110',
                  lineColor === c && 'ring-2 ring-offset-1 ring-[#131722] dark:ring-white',
                )}
              />
            ))}
          </div>
        )}
      </div>

      {/* Line Width */}
      <div className="relative">
        <button
          type="button"
          title="Line Width"
          onClick={() => setOpenPopover((p) => (p === 'width' ? null : 'width'))}
          className="flex h-7 items-center gap-1 rounded-[4px] px-1.5 text-[12px] font-medium hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer"
        >
          <span className="block w-3.5 bg-current rounded-full" style={{ height: `${Math.min(3, lineWidth)}px` }} />
          <span>{lineWidth}px</span>
        </button>
        {openPopover === 'width' && (
          <div className="absolute left-0 top-[42px] min-w-[84px] rounded-[6px] border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#1e222d] py-1 shadow-lg">
            {LINE_WIDTHS.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => {
                  patchStyle({ lineWidth: w });
                  setOpenPopover(null);
                }}
                className={cn(
                  'flex w-full items-center gap-2 px-2.5 py-1.5 text-[12px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer',
                  lineWidth === w && 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]',
                )}
              >
                <span className="block w-5 bg-current rounded-full" style={{ height: `${w}px` }} />
                <span>{w}px</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Line Style */}
      <div className="relative">
        <button
          type="button"
          title="Line Style"
          onClick={() => setOpenPopover((p) => (p === 'style' ? null : 'style'))}
          className="flex h-7 w-7 items-center justify-center rounded-[4px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer"
        >
          <svg width="18" height="4" viewBox="0 0 18 4">
            <line
              x1="0"
              y1="2"
              x2="18"
              y2="2"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray={lineStyle === 'dashed' ? '4 2' : lineStyle === 'dotted' ? '1.5 2.5' : undefined}
            />
          </svg>
        </button>
        {openPopover === 'style' && (
          <div className="absolute left-0 top-[42px] min-w-[100px] rounded-[6px] border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#1e222d] py-1 shadow-lg">
            {LINE_STYLES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  patchStyle({ lineStyle: st });
                  setOpenPopover(null);
                }}
                className={cn(
                  'flex w-full items-center gap-2 px-2.5 py-1.5 text-[12px] capitalize hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer',
                  lineStyle === st && 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]',
                )}
              >
                {st}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mx-0.5 h-5 w-px bg-[#e0e3eb] dark:bg-[#2a2e39]" />

      {/* Settings */}
      <button
        type="button"
        title="Settings"
        onClick={handleOpenSettings}
        className="flex h-7 w-7 items-center justify-center rounded-[4px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" />
        </svg>
      </button>

      {/* Lock */}
      <button
        type="button"
        title={locked ? 'Unlock' : 'Lock'}
        onClick={handleToggleLock}
        className={cn(
          'flex h-7 w-7 items-center justify-center rounded-[4px] transition-colors cursor-pointer',
          locked
            ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
            : 'hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
        )}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d={locked ? 'M8 11V7a4 4 0 018 0v4' : 'M8 11V7a4 4 0 017.87-1'} />
        </svg>
      </button>

      {/* Delete */}
      <button
        type="button"
        title="Remove"
        onClick={handleDelete}
        className="flex h-7 w-7 items-center justify-center rounded-[4px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] hover:text-rose-600 cursor-pointer"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
        </svg>
      </button>
    </div>
  );
}
