'use client';

import React, { useEffect, useState } from 'react';
import type { Vela } from '@luxalgo/vela';
import { cn } from '@/lib/utils';

const TV_TEXT_STYLE: React.CSSProperties = {
  fontFamily: '"Trebuchet MS", Arial, sans-serif',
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
  locked: boolean;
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
  fibextension: 'Trend-based fib extension',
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
  const [manageOpen, setManageOpen] = useState(false);
  const [manageTab, setManageTab] = useState<'global' | 'layout' | 'unsynced'>('layout');
  const [layoutExpanded, setLayoutExpanded] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cloneMenuOpen, setCloneMenuOpen] = useState(false);
  const [groups, setGroups] = useState<Array<{ id: string; name: string; open: boolean; itemIds: string[] }>>([]);
  const [hiddenDrawingIds, setHiddenDrawingIds] = useState<Set<string>>(() => new Set());
  const [lockedDrawingIds, setLockedDrawingIds] = useState<Set<string>>(() => new Set());
  const [hiddenIndicatorIds, setHiddenIndicatorIds] = useState<Set<string>>(() => new Set());
  const [drawings, setDrawings] = useState<DrawingRow[]>([]);
  const [indicators, setIndicators] = useState<IndicatorRow[]>([]);
  const [lastBar, setLastBar] = useState<{ t: number; o: number; h: number; l: number; c: number; v: number; prevClose?: number } | null>(null);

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
          locked?: boolean;
          props?: { label?: string; text?: string };
        }>;
        setDrawings(
          list.map((d) => ({
            id: d.id,
            type: d.type,
            label: d.props?.label || d.props?.text || NICE_TYPE[d.type.toLowerCase()] || d.type,
            visible: d.visible !== false && !hiddenDrawingIds.has(d.id),
            locked: Boolean(d.locked) || lockedDrawingIds.has(d.id),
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
            visible: (typeof x.isVisible === 'function' ? x.isVisible() : x.visible !== false) && !hiddenIndicatorIds.has(x.id),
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
        const prev = bars[bars.length - 2];
        if (b) {
          setLastBar({ t: b.time, o: b.open, h: b.high, l: b.low, c: b.close, v: b.volume ?? 0, prevClose: prev?.close });
        }
      } catch { /* ignore */ }
    };
    sync();
    const id = window.setInterval(sync, 700);
    return () => window.clearInterval(id);
  }, [open, getChart, hiddenDrawingIds, lockedDrawingIds, hiddenIndicatorIds]);

  // Fallback live kline fetch for Data Window so values never render as "—"
  useEffect(() => {
    if (!open || tab !== 'data') return;
    let alive = true;
    const rawSym = symbol.replace(/^.*:/, '').toUpperCase();
    const binSym = rawSym.endsWith('USDT') ? rawSym : 'BTCUSDT';
    const tfMap: Record<string, string> = { '1': '1m', '3': '3m', '5': '5m', '15': '15m', '30': '30m', '60': '1h', '240': '4h', D: '1d', '1D': '1d', W: '1w', '1W': '1w' };
    const iv = tfMap[timeframe] || (timeframe.endsWith('m') || timeframe.endsWith('h') || timeframe.endsWith('d') ? timeframe : '15m');
    fetch(`https://api.binance.com/api/v3/klines?symbol=${binSym}&interval=${iv}&limit=2`)
      .then((r) => (r.ok ? r.json() : null))
      .then((rows) => {
        if (!alive || !Array.isArray(rows) || rows.length === 0) return;
        const b = rows[rows.length - 1];
        const prev = rows.length > 1 ? rows[0] : b;
        setLastBar({
          t: Number(b[0]),
          o: Number(b[1]),
          h: Number(b[2]),
          l: Number(b[3]),
          c: Number(b[4]),
          v: Number(b[5]),
          prevClose: Number(prev[4]),
        });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [open, tab, symbol, timeframe]);

  if (!open) return null;

  const toggleLock = (row: DrawingRow) => {
    const nextLocked = !row.locked;
    setLockedDrawingIds((prev) => {
      const n = new Set(prev);
      if (nextLocked) n.add(row.id);
      else n.delete(row.id);
      return n;
    });
    setDrawings((prev) => prev.map((d) => (d.id === row.id ? { ...d, locked: nextLocked } : d)));
    try {
      getChart()?.drawings.update(row.id, { locked: nextLocked } as never);
    } catch { /* ignore */ }
  };

  const toggleDrawing = (row: DrawingRow) => {
    const nextVis = !row.visible;
    setHiddenDrawingIds((prev) => {
      const n = new Set(prev);
      if (nextVis) n.delete(row.id);
      else n.add(row.id);
      return n;
    });
    setDrawings((prev) => prev.map((d) => (d.id === row.id ? { ...d, visible: nextVis } : d)));
    try {
      getChart()?.drawings.update(row.id, { visible: nextVis });
    } catch { /* ignore */ }
  };

  const removeDrawing = (id: string) => {
    const ch = getChart();
    if (ch) {
      try { ch.drawings.remove(id); } catch { /* ignore */ }
    }
    setDrawings((prev) => prev.filter((d) => d.id !== id));
    setGroups((prev) => prev.map((g) => ({ ...g, itemIds: g.itemIds.filter((x) => x !== id) })));
  };

  const toggleIndicator = (ind: IndicatorRow) => {
    const nextVis = !ind.visible;
    setHiddenIndicatorIds((prev) => {
      const n = new Set(prev);
      if (nextVis) n.delete(ind.id);
      else n.add(ind.id);
      return n;
    });
    setIndicators((prev) => prev.map((x) => (x.id === ind.id ? { ...x, visible: nextVis } : x)));
    try {
      const ch = getChart() as unknown as {
        indicators?: () => Array<{ id: string; setVisible?: (v: boolean) => void; hide?: () => void; show?: () => void }>;
        indicator?: (id: string) => { setVisible?: (v: boolean) => void; hide?: () => void; show?: () => void };
        setIndicatorVisible?: (id: string, v: boolean) => void;
      };
      const obj = ch?.indicator?.(ind.id) ?? ch?.indicators?.().find((x) => x.id === ind.id);
      if (obj?.setVisible) obj.setVisible(nextVis);
      else if (nextVis && obj?.show) obj.show();
      else if (!nextVis && obj?.hide) obj.hide();
      else ch?.setIndicatorVisible?.(ind.id, nextVis);
    } catch { /* ignore */ }
  };

  const cloneSelected = () => {
    const ch = getChart();
    if (!ch || !selectedId) return;
    try {
      const all = ch.drawings.all() as unknown as Array<Record<string, unknown> & { id: string }>;
      const src = all.find((x) => x.id === selectedId);
      if (src) {
        const clone = { ...src };
        delete (clone as { id?: string }).id;
        (ch.drawings as unknown as { add?: (d: Record<string, unknown>) => void }).add?.(clone);
      }
    } catch { /* ignore */ }
    setCloneMenuOpen(false);
  };

  const removeIndicator = (id: string) => {
    setIndicators((prev) => prev.filter((x) => x.id !== id));
    try {
      const ch = getChart() as unknown as { removeIndicator?: (id: string) => void };
      ch?.removeIndicator?.(id);
    } catch { /* ignore */ }
  };

  const createGroup = () => {
    const nextIdx = groups.length + 1;
    const itemIds = selectedId && drawings.some((d) => d.id === selectedId) ? [selectedId] : [];
    setGroups((prev) => [...prev, { id: `grp-${Date.now()}`, name: `Group ${nextIdx}`, open: true, itemIds }]);
  };

  const cleanSym = symbol.replace(/^.*:/, '');
  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: n >= 100 ? 2 : 5, maximumFractionDigits: n >= 100 ? 2 : 5 });
  const isUp = lastBar ? lastBar.c >= lastBar.o : true;
  const valColor = isUp ? 'text-[#089981]' : 'text-[#cc2f3c]';
  const chg = lastBar ? lastBar.c - lastBar.o : 0;
  const chgPct = lastBar && lastBar.o > 0 ? (chg / lastBar.o) * 100 : 0;
  const dayChg = lastBar && lastBar.prevClose ? lastBar.c - lastBar.prevClose : 0;
  const dayChgPct = lastBar && lastBar.prevClose ? (dayChg / lastBar.prevClose) * 100 : 0;
  const dObj = lastBar ? new Date(lastBar.t) : null;
  const EYE_SVG = (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" fill="none"><path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M2.448 10.124a10.82 10.82 0 0 1-.336-.609L2.105 9.5l.007-.015a12.159 12.159 0 0 1 1.686-2.466C5.002 5.665 6.752 4.373 9.05 4.373c2.297 0 4.047 1.292 5.25 2.646a12.166 12.166 0 0 1 1.687 2.466l.007.015-.007.015a12.163 12.163 0 0 1-1.686 2.466c-1.204 1.354-2.954 2.646-5.251 2.646-2.298 0-4.048-1.292-5.252-2.646a12.16 12.16 0 0 1-1.35-1.857zm14.558-.827l-.456.203.456.203v.002l-.003.005-.006.015-.025.052a11.813 11.813 0 0 1-.461.857 13.163 13.163 0 0 1-1.463 2.011c-1.296 1.46-3.296 2.982-5.998 2.982-2.703 0-4.703-1.522-6-2.982a13.162 13.162 0 0 1-1.83-2.677 7.883 7.883 0 0 1-.118-.243l-.007-.015-.002-.005v-.001l.456-.204-.456-.203v-.002l.002-.005.007-.015a4.66 4.66 0 0 1 .119-.243 13.158 13.158 0 0 1 1.83-2.677c1.296-1.46 3.296-2.982 5.999-2.982 2.702 0 4.702 1.522 5.998 2.981a13.158 13.158 0 0 1 1.83 2.678 8.097 8.097 0 0 1 .119.243l.006.015.003.005v.001zm-.456.203l.456-.203.09.203-.09.203-.456-.203zM1.092 9.297l.457.203-.457.203-.09-.203.09-.203zm9.958.203c0 1.164-.917 2.07-2 2.07-1.084 0-2-.906-2-2.07 0-1.164.916-2.07 2-2.07 1.083 0 2 .906 2 2.07zm1 0c0 1.695-1.344 3.07-3 3.07-1.657 0-3-1.375-3-3.07 0-1.695 1.343-3.07 3-3.07 1.656 0 3 1.375 3 3.07z" /></svg>
  );
  const EYE_OFF_SVG = (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" fill="none"><path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M14.692 3.012l-12 12.277.715.699 12-12.277-.715-.699zM9.05 15.627a7.042 7.042 0 0 1-3.144-.741l.742-.76c.72.311 1.52.5 2.402.5 2.297 0 4.047-1.29 5.25-2.645a12.168 12.168 0 0 0 1.687-2.466l.007-.015-.007-.015A12.166 12.166 0 0 0 14.3 7.019c-.11-.124-.225-.247-.344-.37l.699-.715c.137.14.268.28.392.42a13.16 13.16 0 0 1 1.83 2.678 8.117 8.117 0 0 1 .119.243l.006.015.003.005v.001l-.456.204.456.203v.002l-.003.005-.006.015-.025.052a11.762 11.762 0 0 1-.461.857 13.158 13.158 0 0 1-1.463 2.011c-1.296 1.46-3.296 2.982-5.998 2.982zm7.5-6.127l.456-.203.09.203-.09.203-.456-.203zm-7.5 3.07c-.27 0-.53-.037-.778-.105l.879-.899c.999-.052 1.833-.872 1.895-1.938l.902-.923c.066.253.102.52.102.795 0 1.695-1.344 3.07-3 3.07zM6.15 10.294l.902-.923c.063-1.066.896-1.886 1.895-1.938l.879-.9a2.94 2.94 0 0 0-.777-.103c-1.657 0-3 1.374-3 3.069 0 .275.035.541.101.795zM9.05 4.373c.88 0 1.68.19 2.4.5l.743-.759a7.043 7.043 0 0 0-3.143-.74c-2.703 0-4.703 1.521-6 2.98a13.159 13.159 0 0 0-1.83 2.678 7.886 7.886 0 0 0-.118.243l-.007.015-.002.005v.001l.456.204-.457-.203-.09.203.09.203.457-.203-.456.203v.002l.002.005.007.015a4.5 4.5 0 0 0 .119.243 13.152 13.152 0 0 0 1.83 2.677c.124.14.255.28.392.42l.7-.715c-.12-.122-.235-.245-.345-.369a12.156 12.156 0 0 1-1.686-2.466L2.105 9.5l.007-.015a12.158 12.158 0 0 1 1.686-2.466C5.002 5.665 6.752 4.373 9.05 4.373z" /></svg>
  );
  const LOCK_CLOSED_SVG = (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" fill="none"><path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M7 5.5a2.5 2.5 0 0 1 5 0V7H7V5.5zM6 7V5.5a3.5 3.5 0 1 1 7 0V7a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zm8 2a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V9zm-3 2.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z" /></svg>
  );
  const LOCK_OPEN_SVG = (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" fill="none"><path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M11.5 4A2.5 2.5 0 0 0 7 5.5V7h6a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2V5.5a3.5 3.5 0 0 1 6.231-2.19c-.231.19-.73.69-.73.69zM13 8H6a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1zm-2 3.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z" /></svg>
  );
  const TRASH_SVG = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18"><path fill="currentColor" d="M12 4h3v1h-1.04l-.88 9.64a1.5 1.5 0 0 1-1.5 1.36H6.42a1.5 1.5 0 0 1-1.5-1.36L4.05 5H3V4h3v-.5C6 2.67 6.67 2 7.5 2h3c.83 0 1.5.67 1.5 1.5V4ZM7.5 3a.5.5 0 0 0-.5.5V4h4v-.5a.5.5 0 0 0-.5-.5h-3ZM5.05 5l.87 9.55a.5.5 0 0 0 .5.45h5.17a.5.5 0 0 0 .5-.45L12.94 5h-7.9Z" /></svg>
  );

  return (
    <aside
      style={TV_TEXT_STYLE}
      className="relative z-40 flex h-full min-h-0 max-h-full w-[290px] shrink-0 flex-col rounded-tl-[4px] bg-white text-[#131722] select-none overflow-hidden"
    >
      {/* Header tabs (exact TV spec: 34px track, 3px pad, 8px radius, 28px tab pill) */}
      <div className="px-4 pt-3 pb-1">
        <div className="flex h-[34px] w-full rounded-[8px] bg-[#f2f2f2] p-[3px]">
          <button
            type="button"
            onClick={() => setTab('tree')}
            className={cn(
              'flex h-[28px] flex-1 items-center justify-center rounded-[5px] text-[14px] font-medium leading-[18px] transition-colors cursor-pointer',
              tab === 'tree'
                ? 'bg-white text-[#000000] shadow-[0_0_2px_#dbdbdb]'
                : 'text-[#464646] hover:text-[#000000]',
            )}
          >
            Object tree
          </button>
          <button
            type="button"
            onClick={() => setTab('data')}
            className={cn(
              'flex h-[28px] flex-1 items-center justify-center rounded-[5px] text-[14px] font-medium leading-[18px] transition-colors cursor-pointer',
              tab === 'data'
                ? 'bg-white text-[#000000] shadow-[0_0_2px_#dbdbdb]'
                : 'text-[#464646] hover:text-[#000000]',
            )}
          >
            Data window
          </button>
        </div>
      </div>

      {tab === 'tree' ? (
        <div className="tv-thin-scroll flex-1 overflow-y-auto pb-4">
          {/* Action icon bar (exact 38×38 buttons with verbatim 28×28 SVGs) */}
          <div className="relative flex items-center justify-between px-2 py-0.5 text-[#9598a1]">
            <div className="flex items-center">
              <button
                type="button"
                title="Create a group of drawings"
                onClick={createGroup}
                className="flex h-[38px] w-[38px] items-center justify-center rounded-[6px] hover:bg-[#f2f2f2] hover:text-[#000000] cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none"><path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M5.5 6C4.67 6 4 6.67 4 7.5V20.5c0 .83.67 1.5 1.5 1.5H16v-1H5.5a.5.5 0 0 1-.5-.5V12h16v1h1V9.5c0-.83-.67-1.5-1.5-1.5h-8.8L9.86 6.15 9.71 6H5.5zM21 11H5V7.5c0-.28.22-.5.5-.5h3.8l1.85 1.85.14.15h9.21c.28 0 .5.22.5.5V11zm1 11v-3h3v-1h-3v-3h-1v3h-3v1h3v3h1z" /></svg>
              </button>
              <div className="relative">
                <button
                  type="button"
                  title="Clone, Copy"
                  onClick={() => setCloneMenuOpen((v) => !v)}
                  className={cn('flex h-[38px] w-[38px] items-center justify-center rounded-[6px] hover:bg-[#f2f2f2] hover:text-[#000000] cursor-pointer', cloneMenuOpen && 'bg-[#f2f2f2] text-[#000000]')}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none"><path stroke="currentColor" d="M8 9.5H6.5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V20m-8-1.5h11a1 1 0 0 0 1-1v-11a1 1 0 0 0-1-1h-11a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1z" /></svg>
                </button>
                {cloneMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setCloneMenuOpen(false)} />
                    <div className="absolute left-0 top-[40px] z-40 w-[112px] rounded-[10px] border border-[#ebebeb] bg-white py-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.14)]">
                      <button
                        type="button"
                        onClick={() => {
                          const d = drawings.find((x) => x.id === selectedId);
                          if (d) void navigator.clipboard?.writeText(d.label);
                          setCloneMenuOpen(false);
                        }}
                        className="flex h-[34px] w-full items-center px-3.5 text-[14px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                      >
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={cloneSelected}
                        className="flex h-[34px] w-full items-center px-3.5 text-[14px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                      >
                        Clone
                      </button>
                    </div>
                  </>
                )}
              </div>
              <button type="button" title="Move to" className="flex h-[38px] w-[38px] items-center justify-center rounded-[6px] hover:bg-[#f2f2f2] hover:text-[#000000] cursor-pointer">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none"><path stroke="currentColor" d="M21.106 12.5H6.894a.5.5 0 0 1-.318-.886L14 5.5l7.424 6.114a.5.5 0 0 1-.318.886zM21.106 16.5H6.894a.5.5 0 0 0-.318.886L14 23.5l7.424-6.114a.5.5 0 0 0-.318-.886z" /></svg>
              </button>
            </div>
            <button
              type="button"
              title="Manage layout drawings"
              onClick={() => setManageOpen(true)}
              className="flex h-[38px] w-[38px] items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none"><path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M4 6.5C4 5.67 4.67 5 5.5 5h4.2l.15.15L11.71 7h8.79c.83 0 1.5.67 1.5 1.5V11H5V20.5c0 .28.22.5.5.5H9v1H5.5A1.5 1.5 0 0 1 4 20.5V6.5zM5 10h16V8.5a.5.5 0 0 0-.5-.5h-9.2l-.15-.15L9.29 6H5.5a.5.5 0 0 0-.5.5V10z" /><path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M14.85 16.85l3.5-3.5-.7-.7-3.5 3.5a1.5 1.5 0 1 0 0 2.7l1.64 1.65-1.64 1.65a1.5 1.5 0 1 0 .7.7l1.65-1.64 1.65 1.64a1.5 1.5 0 1 0 2.7 0l3.5-3.5-.7-.7-3.5 3.5a1.5 1.5 0 0 0-1.3 0l-1.64-1.65 4.14-4.15-.7-.7-4.15 4.14-1.65-1.64a1.5 1.5 0 0 0 0-1.3zm-.85.65a.5.5 0 1 1-1 0 .5.5 0 0 1 1 0zm6 6a.5.5 0 1 1-1 0 .5.5 0 0 1 1 0zm-6.5.5a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1z" /></svg>
            </button>
          </div>

          {/* Indicators / Strategies (above main symbol pane, separated by border-b, hover Eye/Trash) */}
          {indicators.length > 0 && (
            <div className="border-t border-b border-[#ebebeb]">
              {indicators.map((ind) => (
                <div
                  key={ind.id}
                  onClick={() => setSelectedId(ind.id)}
                  onDoubleClick={() => window.dispatchEvent(new CustomEvent('tv-open-strategy-settings', { detail: { id: ind.id, title: ind.title } }))}
                  className={cn(
                    'group flex h-[38px] items-center gap-2.5 px-3 text-[14px] font-normal text-[#000000] cursor-pointer',
                    selectedId === ind.id ? 'bg-[#bbdefb]/70' : 'hover:bg-[#f2f2f2]',
                    !ind.visible && 'text-[#b8b8b8]',
                  )}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none" className="shrink-0 text-[#000000]">
                    <path stroke="currentColor" d="M4.5 12.5l4.59-4.59a2 2 0 0 1 2.83 0l3.17 3.17a2 2 0 0 0 2.83 0L22.5 6.5m-8 9.5v5.5M12 19l2.5 2.5L17 19m4.5 3v-5.5M19 19l2.5-2.5L24 19" />
                  </svg>
                  <span className="flex-1 truncate">{ind.title}</span>
                  <span className={cn('items-center gap-1.5 text-[#808080]', ind.visible ? 'hidden group-hover:flex' : 'flex')}>
                    <button
                      type="button"
                      title={ind.visible ? 'Hide' : 'Show'}
                      onClick={(e) => { e.stopPropagation(); toggleIndicator(ind); }}
                      className="flex h-[22px] w-[22px] items-center justify-center rounded hover:bg-[#e0e3eb] hover:text-[#000000] cursor-pointer"
                    >
                      {ind.visible ? EYE_SVG : EYE_OFF_SVG}
                    </button>
                    <button
                      type="button"
                      title="Remove"
                      onClick={(e) => { e.stopPropagation(); removeIndicator(ind.id); }}
                      className="hidden h-[22px] w-[22px] items-center justify-center rounded hover:bg-[#e0e3eb] hover:text-[#f23645] group-hover:flex cursor-pointer"
                    >
                      {TRASH_SVG}
                    </button>
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Root Symbol (38px, 600 weight, verbatim 28×28 candles SVG) */}
          <div
            onClick={() => setSelectedId('__symbol__')}
            onDoubleClick={() => window.dispatchEvent(new CustomEvent('tv-open-settings-modal'))}
            className={cn(
              'flex h-[38px] items-center gap-2.5 px-3 text-[14px] font-semibold text-[#000000] cursor-pointer',
              selectedId === '__symbol__' ? 'bg-[#bbdefb]/70' : 'hover:bg-[#f2f2f2]',
            )}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="currentColor" className="shrink-0">
              <path d="M17 11v6h3v-6h-3zm-.5-1h4a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-.5.5h-4a.5.5 0 0 1-.5-.5v-7a.5.5 0 0 1 .5-.5z" />
              <path d="M18 7h1v3.5h-1zm0 10.5h1V21h-1z" />
              <path d="M9 8v12h3V8H9zm-.5-1h4a.5.5 0 0 1 .5.5v13a.5.5 0 0 1-.5.5h-4a.5.5 0 0 1-.5-.5v-13a.5.5 0 0 1 .5-.5z" />
              <path d="M10 4h1v3.5h-1zm0 16.5h1V24h-1z" />
            </svg>
            <span className="truncate">{cleanSym} · {timeframe}</span>
          </div>

          {/* Drawing groups created with Folder+ button (with nested indented children matching TV Img 2) */}
          {(() => {
            const groupedIds = new Set(groups.flatMap((g) => g.itemIds));
            const renderDrawingRow = (d: DrawingRow, nested: boolean) => {
              const t = d.type.toLowerCase();
              return (
                <div
                  key={d.id}
                  onClick={() => setSelectedId(d.id)}
                  onDoubleClick={() => window.dispatchEvent(new CustomEvent('tv-open-settings-modal'))}
                  className={cn(
                    'group flex h-[38px] items-center gap-2.5 pr-3 text-[14px] font-normal text-[#000000] cursor-pointer',
                    nested ? 'pl-9' : 'pl-3',
                    selectedId === d.id ? 'bg-[#bbdefb]/70' : 'hover:bg-[#f2f2f2]',
                    !d.visible && 'text-[#b8b8b8]',
                  )}
                >
                  {t.includes('fib') ? (
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" className="shrink-0">
                      <g fill="currentColor" fillRule="nonzero"><path d="M3 5h22v-1h-22z" /><path d="M3 17h22v-1h-22z" /><path d="M3 11h19.5v-1h-19.5z" /><path d="M5.5 23h19.5v-1h-19.5z" /><path d="M3.5 24c.828 0 1.5-.672 1.5-1.5s-.672-1.5-1.5-1.5-1.5.672-1.5 1.5.672 1.5 1.5 1.5zm0 1c-1.381 0-2.5-1.119-2.5-2.5s1.119-2.5 2.5-2.5 2.5 1.119 2.5 2.5-1.119 2.5-2.5 2.5zM24.5 12c.828 0 1.5-.672 1.5-1.5s-.672-1.5-1.5-1.5-1.5.672-1.5 1.5.672 1.5 1.5 1.5zm0 1c-1.381 0-2.5-1.119-2.5-2.5s1.119-2.5 2.5-2.5 2.5 1.119 2.5 2.5-1.119 2.5-2.5 2.5z" /></g>
                    </svg>
                  ) : t.includes('image') ? (
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" className="shrink-0">
                      <path fill="currentColor" fillRule="evenodd" d="M21 5H7a3 3 0 0 0-3 3v12q0 .71.3 1.32l5.31-6.63.38-.48.4.47 2.6 3.15 4.61-6.13.4-.53.4.53 5.6 7.32V8a3 3 0 0 0-3-3m2.94 15.6L18 12.82l-4.36 5.8 3.6 4.37H21a3 3 0 0 0 2.94-2.4m-8 2.4-3.33-4.04-2.6-3.17-5.1 6.37c.54.52 1.28.84 2.09.84zM7 4a4 4 0 0 0-4 4v12a4 4 0 0 0 4 4h14a4 4 0 0 0 4-4V8a4 4 0 0 0-4-4zm3 7a1 1 0 1 0 0-2 1 1 0 0 0 0 2m0 1a2 2 0 1 0 0-4 2 2 0 0 0 0 4" />
                    </svg>
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" className="shrink-0">
                      <g fill="currentColor" fillRule="nonzero"><path d="M7.354 21.354l14-14-.707-.707-14 14z" /><path d="M22.5 7c.828 0 1.5-.672 1.5-1.5s-.672-1.5-1.5-1.5-1.5.672-1.5 1.5.672 1.5 1.5 1.5zm0 1c-1.381 0-2.5-1.119-2.5-2.5s1.119-2.5 2.5-2.5 2.5 1.119 2.5 2.5-1.119 2.5-2.5 2.5zM5.5 24c.828 0 1.5-.672 1.5-1.5s-.672-1.5-1.5-1.5-1.5.672-1.5 1.5.672 1.5 1.5 1.5zm0 1c-1.381 0-2.5-1.119-2.5-2.5s1.119-2.5 2.5-2.5 2.5 1.119 2.5 2.5-1.119 2.5-2.5 2.5z" /></g>
                    </svg>
                  )}
                  <span className="flex-1 truncate">{d.label}</span>
                  <span className={cn('items-center gap-1.5 text-[#808080]', (!d.visible || d.locked) ? 'flex' : 'hidden group-hover:flex')}>
                    <button
                      type="button"
                      title={d.locked ? 'Unlock' : 'Lock'}
                      onClick={(e) => { e.stopPropagation(); toggleLock(d); }}
                      className={cn('flex h-[22px] w-[22px] items-center justify-center rounded hover:bg-[#e0e3eb] hover:text-[#000000] cursor-pointer', d.locked ? 'text-[#000000]' : 'hidden group-hover:flex')}
                    >
                      {d.locked ? LOCK_CLOSED_SVG : LOCK_OPEN_SVG}
                    </button>
                    <button
                      type="button"
                      title={d.visible ? 'Hide' : 'Show'}
                      onClick={(e) => { e.stopPropagation(); toggleDrawing(d); }}
                      className={cn('flex h-[22px] w-[22px] items-center justify-center rounded hover:bg-[#e0e3eb] hover:text-[#000000] cursor-pointer', !d.visible ? 'text-[#000000]' : 'hidden group-hover:flex')}
                    >
                      {d.visible ? EYE_SVG : EYE_OFF_SVG}
                    </button>
                    <button
                      type="button"
                      title="Remove"
                      onClick={(e) => { e.stopPropagation(); removeDrawing(d.id); }}
                      className="hidden h-[22px] w-[22px] items-center justify-center rounded hover:bg-[#e0e3eb] hover:text-[#f23645] group-hover:flex cursor-pointer"
                    >
                      {TRASH_SVG}
                    </button>
                  </span>
                </div>
              );
            };
            return (
              <>
                {groups.map((g) => {
                  const children = g.itemIds.map((id) => drawings.find((x) => x.id === id)).filter((x): x is DrawingRow => Boolean(x));
                  const allLocked = children.length > 0 && children.every((c) => c.locked);
                  const allHidden = children.length > 0 && children.every((c) => !c.visible);
                  const isGrpSel = selectedId === g.id;
                  return (
                  <div key={g.id}>
                    <div
                      onClick={() => setSelectedId(g.id)}
                      className={cn(
                        'group flex h-[38px] items-center gap-1.5 pl-1 pr-3 text-[14px] font-normal text-[#000000] cursor-pointer',
                        isGrpSel ? 'bg-[#bbdefb]/70' : 'hover:bg-[#f2f2f2]',
                        allHidden && 'text-[#b8b8b8]',
                      )}
                    >
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setGroups((p) => p.map((x) => (x.id === g.id ? { ...x, open: !x.open } : x))); }}
                        className="flex h-5 w-4 items-center justify-center text-[#707070] cursor-pointer"
                      >
                        <svg viewBox="0 0 16 16" width="12" height="12" className={cn('transition-transform', !g.open && '-rotate-90')}><path fill="currentColor" d="M4 6l4 4 4-4z" /></svg>
                      </button>
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="24" height="24" fill="none" className="shrink-0 text-[#000000]">
                        <path fill="currentColor" d="M4 7.5C4 6.67 4.67 6 5.5 6h4.2l1.86 1.85.15.15h8.79c.83 0 1.5.67 1.5 1.5v11c0 .83-.67 1.5-1.5 1.5h-15A1.5 1.5 0 0 1 4 20.5v-13zM5 10v10.5c0 .28.22.5.5.5h15c.28 0 .5-.22.5-.5V10H5z" />
                      </svg>
                      <span className="flex-1 truncate">{g.name}</span>
                      <span className={cn('items-center gap-1.5 text-[#808080]', (allLocked || allHidden) ? 'flex' : 'hidden group-hover:flex')}>
                        <button
                          type="button"
                          title={allLocked ? 'Unlock group' : 'Lock group'}
                          onClick={(e) => {
                            e.stopPropagation();
                            const target = !allLocked;
                            children.forEach((c) => {
                              if (c.locked !== target) toggleLock(c);
                            });
                          }}
                          className={cn('flex h-[22px] w-[22px] items-center justify-center rounded hover:bg-[#e0e3eb] hover:text-[#000000] cursor-pointer', allLocked ? 'text-[#000000]' : 'hidden group-hover:flex')}
                        >
                          {allLocked ? LOCK_CLOSED_SVG : LOCK_OPEN_SVG}
                        </button>
                        <button
                          type="button"
                          title={allHidden ? 'Show group' : 'Hide group'}
                          onClick={(e) => {
                            e.stopPropagation();
                            const targetVis = allHidden;
                            children.forEach((c) => {
                              if (c.visible !== targetVis) toggleDrawing(c);
                            });
                          }}
                          className={cn('flex h-[22px] w-[22px] items-center justify-center rounded hover:bg-[#e0e3eb] hover:text-[#000000] cursor-pointer', allHidden ? 'text-[#000000]' : 'hidden group-hover:flex')}
                        >
                          {allHidden ? EYE_OFF_SVG : EYE_SVG}
                        </button>
                        <button
                          type="button"
                          title="Ungroup"
                          onClick={(e) => { e.stopPropagation(); setGroups((p) => p.filter((x) => x.id !== g.id)); }}
                          className="hidden h-[22px] w-[22px] items-center justify-center rounded hover:bg-[#e0e3eb] hover:text-[#f23645] group-hover:flex cursor-pointer"
                        >
                          {TRASH_SVG}
                        </button>
                      </span>
                    </div>
                    {g.open && (
                      <div className={cn(isGrpSel && 'bg-[#e8f2fd]')}>
                        {children.map((d) => renderDrawingRow(d, true))}
                      </div>
                    )}
                  </div>
                  );
                })}
                {drawings.filter((d) => !groupedIds.has(d.id)).map((d) => renderDrawingRow(d, false))}
              </>
            );
          })()}
        </div>
      ) : (
        <div className="tv-thin-scroll flex-1 overflow-y-auto text-[14px]">
          <div className="space-y-1.5 border-b border-[#ebebeb] px-4 py-2.5">
            <div className="flex justify-between">
              <span className="text-[#000000]">Date</span>
              <span className="tabular-nums text-[#000000]">
                {dObj ? `${dObj.toLocaleString('en-US', { weekday: 'short' })} ${String(dObj.getDate()).padStart(2, '0')} ${dObj.toLocaleString('en-US', { month: 'short' })} '${String(dObj.getFullYear()).slice(-2)}` : '—'}
              </span>
            </div>
            <div className="flex justify-between"><span className="text-[#000000]">Time</span><span className="tabular-nums text-[#000000]">{dObj ? dObj.toTimeString().slice(0, 5) : '—'}</span></div>
          </div>
          {indicators.length > 0 && (
            <div className="border-b border-[#ebebeb]">
              {indicators.map((ind) => (
                <div
                  key={ind.id}
                  onClick={() => setSelectedId(ind.id)}
                  className={cn('flex items-center gap-2.5 px-4 py-2.5 font-semibold text-[#000000] cursor-pointer', selectedId === ind.id ? 'bg-[#bbdefb]/70' : 'hover:bg-[#f5f5f5]')}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="24" height="24" fill="none" className="shrink-0">
                    <path stroke="currentColor" d="M4.5 12.5l4.59-4.59a2 2 0 0 1 2.83 0l3.17 3.17a2 2 0 0 0 2.83 0L22.5 6.5m-8 9.5v5.5M12 19l2.5 2.5L17 19m4.5 3v-5.5M19 19l2.5-2.5L24 19" />
                  </svg>
                  <span className="truncate">{ind.title}</span>
                </div>
              ))}
            </div>
          )}
          <div className="px-4 py-3">
            <div className="group mb-2 flex items-center justify-between font-semibold text-[#000000]">
              <span className="inline-flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="24" height="24" fill="currentColor" className="shrink-0">
                  <path d="M17 11v6h3v-6h-3zm-.5-1h4a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-.5.5h-4a.5.5 0 0 1-.5-.5v-7a.5.5 0 0 1 .5-.5z" />
                  <path d="M18 7h1v3.5h-1zm0 10.5h1V21h-1z" />
                  <path d="M9 8v12h3V8H9zm-.5-1h4a.5.5 0 0 1 .5.5v13a.5.5 0 0 1-.5.5h-4a.5.5 0 0 1-.5-.5v-13a.5.5 0 0 1 .5-.5z" />
                  <path d="M10 4h1v3.5h-1zm0 16.5h1V24h-1z" />
                </svg>
                <span>{cleanSym} · {timeframe} · BINANCE</span>
              </span>
              <span className="text-[#808080] opacity-0 group-hover:opacity-100">{EYE_SVG}</span>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between"><span>Open</span><span className={cn('tabular-nums', valColor)}>{lastBar ? fmt(lastBar.o) : '—'}</span></div>
              <div className="flex justify-between"><span>High</span><span className={cn('tabular-nums', valColor)}>{lastBar ? fmt(lastBar.h) : '—'}</span></div>
              <div className="flex justify-between"><span>Low</span><span className={cn('tabular-nums', valColor)}>{lastBar ? fmt(lastBar.l) : '—'}</span></div>
              <div className="flex justify-between"><span>Close</span><span className={cn('tabular-nums', valColor)}>{lastBar ? fmt(lastBar.c) : '—'}</span></div>
              <div className="flex justify-between"><span>Change</span><span className={cn('tabular-nums', valColor)}>{lastBar ? `${chg >= 0 ? '' : '−'}${fmt(Math.abs(chg))} (${chgPct >= 0 ? '' : '−'}${Math.abs(chgPct).toFixed(2)}%)` : '—'}</span></div>
              <div className="flex justify-between"><span>Vol</span><span className={cn('tabular-nums', valColor)}>{lastBar ? lastBar.v.toFixed(lastBar.v < 10 ? 2 : 0) : '—'}</span></div>
              <div className="flex justify-between"><span>Last day change</span><span className={cn('tabular-nums', dayChg >= 0 ? 'text-[#089981]' : 'text-[#cc2f3c]')}>{lastBar?.prevClose ? `${dayChg >= 0 ? '' : '−'}${fmt(Math.abs(dayChg))} (${dayChgPct >= 0 ? '' : '−'}${Math.abs(dayChgPct).toFixed(2)}%)` : '—'}</span></div>
            </div>
          </div>
        </div>
      )}

      {/* Manage layout drawings modal (exact TV console spec: 480×540, rounded-[20px]) */}
      {manageOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-transparent"
          onClick={() => setManageOpen(false)}
        >
          <div
            style={TV_TEXT_STYLE}
            onClick={(e) => e.stopPropagation()}
            className="flex h-[540px] w-[480px] max-w-[95vw] flex-col rounded-[20px] bg-white shadow-[0_0_2px_#dbdbdb,0_3px_9px_#ebebeb,0_12px_36px_rgba(0,0,0,0.14)] overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-start justify-between px-5 pt-4 pb-2">
              <div>
                <div className="text-[20px] font-semibold leading-[28px] text-[#000000]">Manage layout drawings</div>
                <div className="mt-0.5 text-[16px] font-normal leading-[24px] text-[#000000]">Unnamed</div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setManageOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14" width="18" height="18"><path stroke="currentColor" strokeWidth="1.2" d="m1.5 1.5 11 11m0-11-11 11" vectorEffect="non-scaling-stroke" /></svg>
              </button>
            </div>

            {/* 3 Pill Tabs */}
            <div className="flex items-center gap-2 px-5 pt-2 pb-3">
              {([
                ['global', 'Synced globally'],
                ['layout', 'Synced in layout'],
                ['unsynced', 'Not synced'],
              ] as const).map(([id, lbl]) => {
                const active = manageTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setManageTab(id)}
                    className={cn(
                      'inline-flex h-[28px] items-center rounded-[14px] px-[11px] text-[14px] font-normal leading-[18px] cursor-pointer transition-colors border',
                      active
                        ? 'border-[#222222] bg-[#222222] text-white'
                        : 'border-[#f2f2f2] bg-[#f2f2f2] text-[#000000] hover:bg-[#e8e8e8]',
                    )}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="tv-thin-scroll flex-1 min-h-0 overflow-y-auto">
              {manageTab === 'layout' ? (
                <>
                  {/* Dark Symbol Header Bar (exact 50px, #222222) */}
                  <div className="flex h-[50px] items-center justify-between bg-[#222222] px-3 text-white">
                    <button
                      type="button"
                      onClick={() => setLayoutExpanded((v) => !v)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18" className={cn('shrink-0 transition-transform', layoutExpanded && 'rotate-90')}>
                        <path fill="currentColor" d="M7.83 3.92 12.28 9l-4.45 5.08-1.13-1L10.29 9l-3.6-4.09 1.14-.99Z" />
                      </svg>
                      <div className="min-w-0">
                        <div className="truncate text-[14px] font-medium leading-[18px] text-white">{cleanSym}</div>
                        <div className="text-[12px] leading-[16px] text-[#8c8c8c]">{drawings.length} drawing{drawings.length === 1 ? '' : 's'}</div>
                      </div>
                    </button>
                    {drawings.length > 0 && (
                      <button
                        type="button"
                        title="Delete all drawings on symbol"
                        onClick={() => {
                          const ch = getChart();
                          if (!ch) return;
                          drawings.forEach((d) => {
                            try { ch.drawings.remove(d.id); } catch { /* ignore */ }
                          });
                          setDrawings([]);
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-[6px] text-white/85 hover:bg-white/15 hover:text-white cursor-pointer"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18"><path fill="currentColor" d="M12 4h3v1h-1.04l-.88 9.64a1.5 1.5 0 0 1-1.5 1.36H6.42a1.5 1.5 0 0 1-1.5-1.36L4.05 5H3V4h3v-.5C6 2.67 6.67 2 7.5 2h3c.83 0 1.5.67 1.5 1.5V4ZM7.5 3a.5.5 0 0 0-.5.5V4h4v-.5a.5.5 0 0 0-.5-.5h-3ZM5.05 5l.87 9.55a.5.5 0 0 0 .5.45h5.17a.5.5 0 0 0 .5-.45L12.94 5h-7.9Z" /></svg>
                      </button>
                    )}
                  </div>
                  {layoutExpanded && (
                    drawings.length === 0 ? (
                      <div className="px-5 py-8 text-center text-[14px] text-[#707070]">No drawings on {cleanSym} yet.</div>
                    ) : (
                      drawings.map((d) => {
                        const t = d.type.toLowerCase();
                        return (
                          <div key={d.id} className="group flex items-center gap-3 px-5 py-2.5 hover:bg-[#f5f5f5]">
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center text-[#000000]">
                              {t.includes('fib') ? (
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="26" height="26"><g fill="currentColor" fillRule="nonzero"><path d="M3 5h22v-1h-22z" /><path d="M3 17h22v-1h-22z" /><path d="M3 11h19.5v-1h-19.5z" /><path d="M5.5 23h19.5v-1h-19.5z" /><path d="M3.5 24c.828 0 1.5-.672 1.5-1.5s-.672-1.5-1.5-1.5-1.5.672-1.5 1.5.672 1.5 1.5 1.5zm0 1c-1.381 0-2.5-1.119-2.5-2.5s1.119-2.5 2.5-2.5 2.5 1.119 2.5 2.5-1.119 2.5-2.5 2.5zM24.5 12c.828 0 1.5-.672 1.5-1.5s-.672-1.5-1.5-1.5-1.5.672-1.5 1.5.672 1.5 1.5 1.5zm0 1c-1.381 0-2.5-1.119-2.5-2.5s1.119-2.5 2.5-2.5 2.5 1.119 2.5 2.5-1.119 2.5-2.5 2.5z" /></g></svg>
                              ) : (
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="26" height="26"><g fill="currentColor" fillRule="nonzero"><path d="M7.354 21.354l14-14-.707-.707-14 14z" /><path d="M22.5 7c.828 0 1.5-.672 1.5-1.5s-.672-1.5-1.5-1.5-1.5.672-1.5 1.5.672 1.5 1.5 1.5zm0 1c-1.381 0-2.5-1.119-2.5-2.5s1.119-2.5 2.5-2.5 2.5 1.119 2.5 2.5-1.119 2.5-2.5 2.5zM5.5 24c.828 0 1.5-.672 1.5-1.5s-.672-1.5-1.5-1.5-1.5.672-1.5 1.5.672 1.5 1.5 1.5zm0 1c-1.381 0-2.5-1.119-2.5-2.5s1.119-2.5 2.5-2.5 2.5 1.119 2.5 2.5-1.119 2.5-2.5 2.5z" /></g></svg>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[14px] font-medium text-[#000000]">{d.label}</div>
                              <div className="text-[12px] text-[#707070]">Synced in layout</div>
                            </div>
                            <button
                              type="button"
                              title="Remove"
                              onClick={() => removeDrawing(d.id)}
                              className="hidden h-7 w-7 items-center justify-center rounded text-[#808080] hover:text-[#f23645] group-hover:flex cursor-pointer"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18"><path fill="currentColor" d="M12 4h3v1h-1.04l-.88 9.64a1.5 1.5 0 0 1-1.5 1.36H6.42a1.5 1.5 0 0 1-1.5-1.36L4.05 5H3V4h3v-.5C6 2.67 6.67 2 7.5 2h3c.83 0 1.5.67 1.5 1.5V4ZM7.5 3a.5.5 0 0 0-.5.5V4h4v-.5a.5.5 0 0 0-.5-.5h-3ZM5.05 5l.87 9.55a.5.5 0 0 0 .5.45h5.17a.5.5 0 0 0 .5-.45L12.94 5h-7.9Z" /></svg>
                            </button>
                          </div>
                        );
                      })
                    )
                  )}
                </>
              ) : (
                <div className="flex h-full flex-col items-center justify-center px-8 text-center">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72" width="72" height="72" className="text-[#000000]">
                    <path fill="currentColor" d="M36.54 4.01c3.78.17 6.98 2.2 8.5 5.07C51.54 10.73 56 14.11 56 18.01v.26c-.16 2.93-2.83 5.54-6.98 7.32L69 68h-2.2L47.13 26.3A36 36 0 0 1 36 28a35 35 0 0 1-11.96-1.98L5.2 68h-2.2l19.2-42.76c-3.7-1.76-6.04-4.23-6.18-6.97L16 18c0-3.9 4.46-7.28 10.97-8.93 1.6-3 5.06-5.08 9.06-5.08zM41.1 34c.28 0 .6 1.24.55 2.5a4 4 0 0 1 3.03.85l.53.42.53.04A3.53 3.53 0 0 1 49 41.34v.25a3.5 3.5 0 0 1-2.14 3.01l-2.04.86v.04a18 18 0 0 1-1.9 6.56l1.84 5.4L39.4 60l-3.27-3.88-2.48 1.27a13 13 0 0 1-.53 1.7l.88 3.18L28.24 65l-7.27-13.22a2 2 0 0 0-.63 2.41l2.22 5-1.83.81-2.22-5a4 4 0 0 1 1.79-5.16c.07-.61.45-1.17 1.04-1.46l14.2-6.78L34 38.57l3.6-.45a7.6 7.6 0 0 0 3.29-3.8q.09-.33.21-.32m2.33 4.91a2 2 0 0 0-2.29-.15l-1.77 1.07-.18.1-.2.03-1.92.24.7 1.4.47.92-.92.44-14.98 7.16 6.74 12.29 2.55-1.22-.63-2.2.22-.53A11 11 0 0 0 32 54.4V52h2v2.4l-.01.57 2.65-1.35 3.3 3.91 2.35-1.12-1.54-4.52.25-.48a16 16 0 0 0 1.83-6.1l.06-.63.05-.6.55-.23 2.59-1.09a1.54 1.54 0 0 0-.49-2.95l-.84-.07-.3-.02-.25-.2zM26.15 11.38q-1.88.59-3.4 1.34c-3.4 1.7-4.75 3.7-4.75 5.29 0 1.6 1.35 3.58 4.75 5.28C26.04 24.93 30.72 26 36 26s9.96-1.07 13.25-2.71C52.65 21.59 54 19.6 54 18s-1.35-3.58-4.75-5.29q-1.52-.76-3.4-1.33.15.73.15 1.5C46 15 43.36 18 36.03 18c-3-.04-10.03-.82-10.03-5.1q0-.78.15-1.52M36 21a1 1 0 1 1 0 2 1 1 0 0 1 0-2m-13-4a1 1 0 1 1 0 2 1 1 0 0 1 0-2m26 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2M36.03 6C31.36 6 28 9.3 28 12.9c0 .18.2.92 1.6 1.72 1.32.76 3.46 1.38 6.43 1.38 3.41 0 5.5-.7 6.65-1.45C43.85 13.8 44 13.1 44 12.9 44 9.3 40.68 6 36.03 6" />
                  </svg>
                  <div className="mt-4 text-[16px] font-semibold text-[#000000]">
                    {manageTab === 'global' ? 'No drawings synced globally yet' : 'No un-synced drawings yet'}
                  </div>
                  <div className="mt-1.5 text-[14px] leading-[18px] text-[#000000]">
                    {manageTab === 'global'
                      ? 'The drawings you sync across your layouts will appear here.'
                      : "Drawings you create, but don't sync, will appear here."}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
