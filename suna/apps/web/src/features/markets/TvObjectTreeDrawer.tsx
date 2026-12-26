'use client';

import React, { useEffect, useState } from 'react';
import type { Vela } from '@luxalgo/vela';
import { cn } from '@/lib/utils';

const TV_TEXT_STYLE: React.CSSProperties = {
  fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
};

interface DrawingRow {
  id: string;
  type: string;
  label: string;
  visible: boolean;
}

interface IndicatorRow {
  id: string;
  title: string;
  visible: boolean;
}

export interface TvObjectTreeDrawerProps {
  open: boolean;
  symbol: string;
  timeframe: string;
  getChart: () => Vela | null;
  onClose: () => void;
}

const NICE_TYPE: Record<string, string> = {
  trendline: 'Trendline',
  ray: 'Ray',
  hline: 'Horizontal line',
  vline: 'Vertical line',
  fib: 'Fib retracement',
  fibext: 'Trend-based fib extension',
  rect: 'Rectangle',
  box: 'Rectangle',
  longposition: 'Long position',
  shortposition: 'Short position',
  xabcd: 'XABCD pattern',
  abcd: 'ABCD pattern',
  headshoulders: 'Head and shoulders',
  text: 'Text',
  callout: 'Callout',
  brush: 'Brush',
  freehand: 'Brush',
  iconstamp: 'Emoji',
};

export default function TvObjectTreeDrawer({
  open,
  symbol,
  timeframe,
  getChart,
  onClose,
}: TvObjectTreeDrawerProps) {
  const [tab, setTab] = useState<'tree' | 'data'>('tree');
  const [drawings, setDrawings] = useState<DrawingRow[]>([]);
  const [indicators, setIndicators] = useState<IndicatorRow[]>([]);
  const [lastBar, setLastBar] = useState<{ t: number; o: number; h: number; l: number; c: number; v: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const sync = () => {
      const ch = getChart();
      if (!ch) return;
      try {
        const list = ch.drawings.all() as unknown as Array<{
          id: string;
          type: string;
          visible?: boolean;
          props?: { label?: string; text?: string };
        }>;
        setDrawings(
          list.map((d) => ({
            id: d.id,
            type: d.type,
            label: d.props?.label || d.props?.text || NICE_TYPE[d.type.toLowerCase()] || d.type,
            visible: d.visible !== false,
          })),
        );
      } catch { /* ignore */ }
      try {
        const inds = ch.indicators() as unknown as Array<{
          id: string;
          title?: string;
          visible?: boolean;
          isVisible?: () => boolean;
        }>;
        setIndicators(
          inds.map((x) => ({
            id: x.id,
            title: x.title || x.id,
            visible: typeof x.isVisible === 'function' ? x.isVisible() : x.visible !== false,
          })),
        );
      } catch { /* ignore */ }
      try {
        const cAny = ch as unknown as {
          bars?: () => Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>;
          visibleBars?: () => Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>;
        };
        const bars = cAny.visibleBars?.() ?? cAny.bars?.() ?? [];
        const b = bars[bars.length - 1];
        if (b) {
          setLastBar({ t: b.time, o: b.open, h: b.high, l: b.low, c: b.close, v: b.volume ?? 0 });
        }
      } catch { /* ignore */ }
    };
    sync();
    const id = window.setInterval(sync, 700);
    return () => window.clearInterval(id);
  }, [open, getChart]);

  if (!open) return null;

  const toggleDrawing = (row: DrawingRow) => {
    const ch = getChart();
    if (!ch) return;
    try {
      ch.drawings.update(row.id, { visible: !row.visible });
      setDrawings((prev) => prev.map((d) => (d.id === row.id ? { ...d, visible: !d.visible } : d)));
    } catch { /* ignore */ }
  };

  const removeDrawing = (id: string) => {
    const ch = getChart();
    if (!ch) return;
    try {
      ch.drawings.remove(id);
      setDrawings((prev) => prev.filter((d) => d.id !== id));
    } catch { /* ignore */ }
  };

  const cleanSym = symbol.replace(/^.*:/, '');
  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: n >= 100 ? 2 : 5, maximumFractionDigits: n >= 100 ? 2 : 5 });
  const isUp = lastBar ? lastBar.c >= lastBar.o : true;
  const valColor = isUp ? 'text-[#089981]' : 'text-[#f23645]';
  const chg = lastBar ? lastBar.c - lastBar.o : 0;
  const chgPct = lastBar && lastBar.o > 0 ? (chg / lastBar.o) * 100 : 0;
  const dObj = lastBar ? new Date(lastBar.t) : null;

  return (
    <aside
      style={TV_TEXT_STYLE}
      className="relative z-40 flex h-full w-[290px] shrink-0 flex-col border-l border-[#e0e3eb] bg-white text-[#131722] select-none"
    >
      {/* Header tabs */}
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <div className="flex flex-1 rounded-[10px] bg-[#f2f3f5] p-0.5">
          <button
            type="button"
            onClick={() => setTab('tree')}
            className={cn(
              'flex-1 rounded-[8px] py-1.5 text-[13.5px] font-medium transition-colors cursor-pointer',
              tab === 'tree' ? 'bg-white text-[#000000] shadow-xs' : 'text-[#5d606b] hover:text-[#131722]',
            )}
          >
            Object tree
          </button>
          <button
            type="button"
            onClick={() => setTab('data')}
            className={cn(
              'flex-1 rounded-[8px] py-1.5 text-[13.5px] font-medium transition-colors cursor-pointer',
              tab === 'data' ? 'bg-white text-[#000000] shadow-xs border border-[#2962ff]/60' : 'text-[#5d606b] hover:text-[#131722]',
            )}
          >
            Data window
          </button>
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#787b86] hover:bg-[#f0f3fa] hover:text-[#131722] cursor-pointer"
        >
          <svg width="14" height="14" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path d="M4 4l10 10M14 4L4 14" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {tab === 'tree' ? (
        <div className="flex-1 overflow-y-auto px-2 pb-4">
          {/* Action icon bar */}
          <div className="flex items-center gap-3 px-2 py-2 text-[#9598a1]">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" /></svg>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="4" y="4" width="12" height="12" rx="2" /><path d="M8 20h10a2 2 0 0 0 2-2V8" /></svg>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M7 10l5-5 5 5M7 14l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>

          {/* Root Symbol */}
          <div className="flex items-center gap-2.5 rounded-[6px] px-2 py-2 text-[13.5px] font-medium text-[#131722] hover:bg-[#f0f3fa]">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M8 3v4M8 17v4M16 5v4M16 15v4" strokeLinecap="round" />
              <rect x="6" y="7" width="4" height="10" rx="0.5" />
              <rect x="14" y="9" width="4" height="6" rx="0.5" />
            </svg>
            <span className="truncate">{cleanSym} · {timeframe}</span>
          </div>

          {/* Drawings */}
          {drawings.map((d) => (
            <div
              key={d.id}
              className={cn(
                'group flex items-center gap-2.5 rounded-[6px] px-2 py-1.5 text-[13.5px] text-[#131722] hover:bg-[#f0f3fa]',
                !d.visible && 'opacity-45',
              )}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="shrink-0 text-[#434651]">
                <circle cx="6" cy="18" r="2" />
                <circle cx="18" cy="6" r="2" />
                <path d="M7.5 16.5 16.5 7.5" />
              </svg>
              <span className="flex-1 truncate">{d.label}</span>
              <span className="hidden items-center gap-1 group-hover:flex">
                <button type="button" onClick={() => toggleDrawing(d)} className="rounded p-0.5 hover:bg-[#e0e3eb] cursor-pointer">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z" />
                    <circle cx="12" cy="12" r="2.6" />
                  </svg>
                </button>
                <button type="button" onClick={() => removeDrawing(d.id)} className="rounded p-0.5 hover:bg-[#fee2e2] hover:text-[#f23645] cursor-pointer">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" strokeLinecap="round" />
                  </svg>
                </button>
              </span>
            </div>
          ))}

          {/* Indicators */}
          {indicators.map((ind) => (
            <div key={ind.id} className="flex items-center gap-2.5 rounded-[6px] px-2 py-1.5 text-[13.5px] text-[#131722] hover:bg-[#f0f3fa]">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="shrink-0 text-[#434651]">
                <path d="M3 16c3-7 6-7 9 0s6 7 9 0" strokeLinecap="round" />
              </svg>
              <span className="truncate">{ind.title}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-4 pb-4 text-[13.5px]">
          <div className="space-y-1.5 border-b border-[#f0f0f0] py-2.5">
            <div className="flex justify-between"><span className="text-[#131722]">Date</span><span className="tabular-nums">{dObj ? dObj.toDateString() : '—'}</span></div>
            <div className="flex justify-between"><span className="text-[#131722]">Time</span><span className="tabular-nums">{dObj ? dObj.toTimeString().slice(0, 5) : '—'}</span></div>
          </div>
          <div className="space-y-1.5 border-b border-[#f0f0f0] py-3">
            <div className="mb-2 flex items-center gap-2 font-medium">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M8 3v4M8 17v4M16 5v4M16 15v4" strokeLinecap="round" />
                <rect x="6" y="7" width="4" height="10" rx="0.5" />
                <rect x="14" y="9" width="4" height="6" rx="0.5" />
              </svg>
              <span>{cleanSym} · {timeframe}</span>
            </div>
            <div className="flex justify-between"><span>Open</span><span className={cn('tabular-nums', valColor)}>{lastBar ? fmt(lastBar.o) : '—'}</span></div>
            <div className="flex justify-between"><span>High</span><span className={cn('tabular-nums', valColor)}>{lastBar ? fmt(lastBar.h) : '—'}</span></div>
            <div className="flex justify-between"><span>Low</span><span className={cn('tabular-nums', valColor)}>{lastBar ? fmt(lastBar.l) : '—'}</span></div>
            <div className="flex justify-between"><span>Close</span><span className={cn('tabular-nums', valColor)}>{lastBar ? fmt(lastBar.c) : '—'}</span></div>
            <div className="flex justify-between"><span>Change</span><span className={cn('tabular-nums', valColor)}>{lastBar ? `${chg >= 0 ? '+' : ''}${fmt(chg)} (${chgPct >= 0 ? '+' : ''}${chgPct.toFixed(2)}%)` : '—'}</span></div>
            <div className="flex justify-between"><span>Vol</span><span className={cn('tabular-nums', valColor)}>{lastBar ? lastBar.v.toFixed(lastBar.v < 10 ? 2 : 0) : '—'}</span></div>
          </div>
          {indicators.map((ind) => (
            <div key={ind.id} className="border-b border-[#f0f0f0] py-3">
              <div className="flex items-center gap-2 font-medium">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 16c3-7 6-7 9 0s6 7 9 0" strokeLinecap="round" /></svg>
                <span className="truncate">{ind.title}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
