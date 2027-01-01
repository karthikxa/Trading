'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Vela } from '@luxalgo/vela';
import TvGoToDateModal from './TvGoToDateModal';
import { cn } from '@/lib/utils';

const RANGE_PRESETS = [
  { id: '1D', label: '1D', tf: '1', ms: 86_400_000 },
  { id: '5D', label: '5D', tf: '5', ms: 5 * 86_400_000 },
  { id: '1M', label: '1M', tf: '30', ms: 30 * 86_400_000 },
  { id: '3M', label: '3M', tf: '60', ms: 90 * 86_400_000 },
  { id: '6M', label: '6M', tf: '120', ms: 180 * 86_400_000 },
  { id: 'YTD', label: 'YTD', tf: 'D', ms: 0 },
  { id: '1Y', label: '1Y', tf: 'W', ms: 365 * 86_400_000 },
  { id: '5Y', label: '5Y', tf: 'W', ms: 5 * 365 * 86_400_000 },
  { id: 'ALL', label: 'ALL', tf: 'W', ms: 0 },
];

const TV_TEXT_STYLE: React.CSSProperties = {
  fontFamily: '"Trebuchet MS", Arial, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
  letterSpacing: '0px',
};

function formatKolkataClock(): string {
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(now);
    return `${parts} UTC+5:30`;
  } catch {
    return `${new Date().toTimeString().slice(0, 8)} UTC+5:30`;
  }
}

export interface TvBottombarProps {
  getChart: () => Vela | null;
  onOpenSettings: () => void;
  onRangeSelect?: (tf: string) => void;
}

export default function TvBottombar({
  getChart,
  onOpenSettings,
  onRangeSelect,
}: TvBottombarProps) {
  const [clock, setClock] = useState<string>(formatKolkataClock);
  const [activeRange, setActiveRange] = useState<string | null>(null);
  const [logOn, setLogOn] = useState<boolean>(false);
  const [autoOn, setAutoOn] = useState<boolean>(true);
  const [scaleMenuOpen, setScaleMenuOpen] = useState<boolean>(false);
  const [scaleMode, setScaleMode] = useState<'regular' | 'percent' | 'indexed' | 'log'>('regular');
  const [invertScale, setInvertScale] = useState<boolean>(false);
  const [lockRatio, setLockRatio] = useState<boolean>(false);
  const [scalePriceOnly, setScalePriceOnly] = useState<boolean>(false);
  const [scaleLeft, setScaleLeft] = useState<boolean>(false);
  const [subMenu, setSubMenu] = useState<'labels' | 'lines' | null>(null);
  const [labelOpts, setLabelOpts] = useState({
    indicatorNameLabels: false,
    indicatorValueLabels: true,
    priceLabel: true,
    bidAskLabels: false,
  });
  const [lineOpts, setLineOpts] = useState({
    currentPriceLine: true,
    countdown: true,
    bidAskLines: false,
  });
  const [plusBtn, setPlusBtn] = useState<boolean>(true);
  const [goToOpen, setGoToOpen] = useState<boolean>(false);
  const [tzOpen, setTzOpen] = useState<boolean>(false);
  const [tzId, setTzId] = useState<string>('Asia/Kolkata');
  const tzMenuRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      try {
        const parts = new Intl.DateTimeFormat('en-GB', {
          timeZone: tzId === 'Exchange' ? 'Asia/Kolkata' : tzId,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }).format(new Date());
        const offset = tzId === 'Etc/UTC' ? 'UTC' : tzId === 'Asia/Kolkata' ? 'UTC+5:30' : tzId === 'America/New_York' ? 'UTC-5' : tzId === 'Europe/London' ? 'UTC+0' : tzId === 'Asia/Tokyo' ? 'UTC+9' : tzId === 'Asia/Singapore' ? 'UTC+8' : tzId === 'Asia/Dubai' ? 'UTC+4' : tzId;
        setClock(`${parts} ${offset}`);
      } catch {
        setClock(formatKolkataClock());
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [tzId]);

  useEffect(() => {
    if (!scaleMenuOpen && !tzOpen) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (scaleMenuOpen && !menuRef.current?.contains(t) && !(t as HTMLElement)?.closest?.('[data-tv-scale-gear]')) setScaleMenuOpen(false);
      if (tzOpen && !tzMenuRef.current?.contains(t) && !(t as HTMLElement)?.closest?.('[data-tv-tz-btn]')) setTzOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setScaleMenuOpen(false);
        setTzOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [scaleMenuOpen, tzOpen]);

  // TradingView global chart keyboard shortcuts
  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement | null)?.isContentEditable) return;
      const key = e.key.toLowerCase();
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (key === 'l') {
          e.preventDefault();
          setLogOn((prev) => {
            const next = !prev;
            setScaleMode(next ? 'log' : 'regular');
            try {
              const r = getChart()?.renderer as unknown as { set?: (k: string, v: unknown) => void };
              r?.set?.('logScale', next);
              if (!next) r?.set?.('scaleMode', 'price');
            } catch {}
            return next;
          });
        } else if (key === 'i') {
          e.preventDefault();
          setInvertScale((prev) => {
            const next = !prev;
            try { (getChart()?.renderer as unknown as { set?: (k: string, v: unknown) => void })?.set?.('invertScale', next); } catch {}
            return next;
          });
        } else if (key === 'p') {
          e.preventDefault();
          setScaleMode((prev) => {
            const next = prev === 'percent' ? 'regular' : 'percent';
            setLogOn(false);
            try {
              const r = getChart()?.renderer as unknown as { set?: (k: string, v: unknown) => void };
              r?.set?.('logScale', false);
              r?.set?.('scaleMode', next === 'percent' ? 'percent' : 'price');
            } catch {}
            return next;
          });
        } else if (key === 'r') {
          e.preventDefault();
          setAutoOn(true);
          try {
            const ch = getChart() as unknown as {
              renderer?: { set?: (k: string, v: unknown) => void };
              bars?: () => Array<{ time: number }>;
              visibleBars?: () => Array<{ time: number }>;
              setVisibleRange?: (r: { from: number; to: number }) => void;
              resetView?: () => void;
              fit?: () => void;
            } | null;
            ch?.renderer?.set?.('autoScale', true);
            const win = window as unknown as { __tvLastBars?: Array<{ t?: number }>; __tvLastBarStepMs?: number };
            const cached = (win.__tvLastBars ?? []).filter((b) => typeof b.t === 'number' && Number.isFinite(b.t));
            const stepMs = win.__tvLastBarStepMs || 900_000;
            if (cached.length > 2 && ch?.setVisibleRange) {
              const last = cached[cached.length - 1].t!;
              ch.setVisibleRange({ from: last - 130 * stepMs, to: last + 10 * stepMs });
            } else if (ch?.setVisibleRange) {
              const last = Date.now();
              ch.setVisibleRange({ from: last - 130 * stepMs, to: last + 10 * stepMs });
            } else {
              ch?.resetView?.();
              ch?.fit?.();
            }
          } catch {}
        } else if (key === 'a') {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('tv-open-alert-modal'));
        }
      } else if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && key === 't') {
        e.preventDefault();
        document.querySelector<HTMLElement>('[data-tv-quick-trade="buy"]')?.click();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [getChart]);

  const handleRange = (preset: (typeof RANGE_PRESETS)[number]) => {
    setActiveRange(preset.id);
    const ch = getChart();
    if (!ch) return;
    try {
      void ch.setMarket({ timeframe: preset.tf });
      onRangeSelect?.(preset.tf);
    } catch {
      // Ignore
    }
  };

  const toggleLog = () => {
    const next = !logOn;
    setLogOn(next);
    setScaleMode(next ? 'log' : 'regular');
    const ch = getChart();
    if (!ch) return;
    try {
      ch.renderer.set('logScale', next);
    } catch {
      // Ignore
    }
  };

  const resetScale = () => {
    const ch = getChart() as unknown as { resetView?: () => void; fit?: () => void } | null;
    try {
      ch?.resetView?.();
      ch?.fit?.();
    } catch { /* ignore */ }
    setScaleMenuOpen(false);
  };

  const chk = (on: boolean) => (
    <span className="flex w-4 shrink-0 items-center justify-center text-[#131722]">
      {on && (
        <svg width="13" height="13" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 6.3 4.8 9 10 3.2" />
        </svg>
      )}
    </span>
  );

  const rowCls = 'flex w-full items-center gap-2.5 px-3.5 py-[4.5px] text-left text-[13.5px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer';

  return (
    <footer
      style={TV_TEXT_STYLE}
      className="relative z-30 flex h-[38px] w-full shrink-0 items-center justify-between overflow-visible rounded-b-[6px] bg-white dark:bg-[#131722] px-3 text-[13.5px] text-[#131722] dark:text-[#d1d4dc] select-none"
    >
      {/* Left: Range Presets */}
      <div className="flex items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {RANGE_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            style={TV_TEXT_STYLE}
            onClick={() => handleRange(p)}
            className={cn(
              'h-[38px] px-[6px] text-[14px] font-normal transition-colors cursor-pointer whitespace-nowrap hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
              activeRange === p.id
                ? 'bg-[#f0f3fa] text-[#000000] dark:bg-[#2a2e39] dark:text-white'
                : 'text-[#000000] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
            )}
          >
            {p.label}
          </button>
        ))}
        <div className="mx-1.5 h-[16px] w-px shrink-0 bg-[#e0e3eb] dark:bg-[#2a2e39]" />
        <button
          type="button"
          title="Go to date"
          onClick={() => setGoToOpen(true)}
          className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[6px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          <svg width="22" height="22" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 5v3M19 5v3M6 10h16" />
            <path d="M6 13.5V9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-7.5" />
            <path d="M4.5 18.5h7M9 15.5l3 3-3 3" />
          </svg>
        </button>
      </div>

      {/* Right: Kolkata Clock + Scale Controls + Price Scale Settings Gear */}
      <div className="relative flex items-center gap-1 shrink-0">
        <div className="relative">
          <button
            type="button"
            data-tv-tz-btn="1"
            onClick={() => setTzOpen((v) => !v)}
            style={TV_TEXT_STYLE}
            className={cn(
              'rounded-[6px] px-[8px] py-1 text-[13px] font-normal leading-[18px] tabular-nums text-[#000000] hover:bg-[#f0f3fa] cursor-pointer',
              tzOpen && 'bg-[#f0f3fa]',
            )}
          >
            {clock}
          </button>
          {tzOpen && (
            <div
              ref={tzMenuRef}
              style={{ ...TV_TEXT_STYLE, boxShadow: '0 6px 24px rgba(0, 0, 0, 0.14)' }}
              className="fixed right-3 bottom-[44px] z-[300] max-h-[calc(100vh-80px)] w-[250px] overflow-y-auto rounded-[10px] border border-[#e0e3eb] bg-white p-1.5"
            >
              {[
                { id: 'Etc/UTC', label: 'UTC' },
                { id: 'Exchange', label: 'Exchange' },
                { id: 'Pacific/Honolulu', label: '(UTC-10) Honolulu' },
                { id: 'America/Anchorage', label: '(UTC-9) Anchorage' },
                { id: 'America/Los_Angeles', label: '(UTC-8) Los Angeles' },
                { id: 'America/Denver', label: '(UTC-7) Denver' },
                { id: 'America/Chicago', label: '(UTC-6) Chicago' },
                { id: 'America/New_York', label: '(UTC-5) New York' },
                { id: 'America/Toronto', label: '(UTC-5) Toronto' },
                { id: 'America/Sao_Paulo', label: '(UTC-3) Sao Paulo' },
                { id: 'Europe/London', label: '(UTC) London' },
                { id: 'Europe/Amsterdam', label: '(UTC+1) Amsterdam' },
                { id: 'Europe/Berlin', label: '(UTC+1) Berlin' },
                { id: 'Europe/Athens', label: '(UTC+2) Athens' },
                { id: 'Asia/Dubai', label: '(UTC+4) Dubai' },
                { id: 'Asia/Karachi', label: '(UTC+5) Karachi' },
                { id: 'Asia/Colombo', label: '(UTC+5:30) Colombo' },
                { id: 'Asia/Kolkata', label: '(UTC+5:30) Kolkata' },
                { id: 'Asia/Bangkok', label: '(UTC+7) Bangkok' },
                { id: 'Asia/Singapore', label: '(UTC+8) Singapore' },
                { id: 'Asia/Tokyo', label: '(UTC+9) Tokyo' },
                { id: 'Australia/Sydney', label: '(UTC+10) Sydney' },
              ].map((tz) => (
                <button
                  key={tz.id}
                  type="button"
                  onClick={() => { setTzId(tz.id); setTzOpen(false); }}
                  className={cn(
                    'flex w-full rounded-[6px] px-3 py-1.5 text-left text-[13.5px] cursor-pointer',
                    tzId === tz.id ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                  )}
                >
                  {tz.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Price-scale gear positioned squarely inside the bottom-right time-axis/price-scale corner */}
        <button
          type="button"
          data-tv-scale-gear="1"
          title="Price scale settings"
          onClick={() => setScaleMenuOpen((v) => !v)}
          className={cn(
            'absolute -top-[30px] right-[20px] z-40 flex h-[22px] w-[24px] items-center justify-center rounded-[4px] bg-white text-[#131722] hover:bg-[#f0f3fa] transition-colors cursor-pointer',
            scaleMenuOpen && 'bg-[#f0f3fa]',
          )}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
            <path d="M12 3l7.5 4.3v9.4L12 21l-7.5-4.3V7.3L12 3z" strokeLinejoin="round" />
            <circle cx="12" cy="12" r="2.8" />
          </svg>
        </button>

        {scaleMenuOpen && (
          <div
            ref={menuRef}
            style={{ ...TV_TEXT_STYLE, boxShadow: '0 4px 20px rgba(0, 0, 0, 0.14)' }}
            className="absolute right-[10px] bottom-[66px] z-[260] max-h-[calc(100vh-80px)] w-[280px] overflow-y-auto rounded-[12px] border border-[#e0e3eb] bg-white py-1 text-[#131722]"
          >
            <button type="button" className={rowCls} onClick={resetScale}>
              <span className="flex w-4 items-center justify-center">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M3 3v5h5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span>Reset price scale</span>
              <span className="ml-auto text-[12px] text-[#9598a1]">Alt + R</span>
            </button>

            <div className="my-1 border-t border-[#f0f0f0]" />

            <button
              type="button"
              className={rowCls}
              onClick={() => {
                const next = !autoOn;
                setAutoOn(next);
                try { getChart()?.renderer.set('autoScale', next); } catch {}
                setScaleMenuOpen(false);
              }}
            >
              {chk(autoOn)}
              <span>Auto (fits data to screen)</span>
            </button>
            <button
              type="button"
              disabled
              title="Not supported by Vela renderer"
              className={`${rowCls} opacity-50 cursor-not-allowed`}
            >
              <span className="w-4" />
              <span>Lock price to bar ratio</span>
              <span className="ml-auto text-[11px] text-[#9598a1]">N/A</span>
            </button>
            <button
              type="button"
              className={rowCls}
              onClick={() => {
                const next = !scalePriceOnly;
                setScalePriceOnly(next);
                try { (getChart()?.renderer as unknown as { set?: (k: string, v: unknown) => void })?.set?.('scalePriceOnly', next); } catch {}
                setScaleMenuOpen(false);
              }}
            >
              {chk(scalePriceOnly)}
              <span>Scale price chart only</span>
            </button>
            <button
              type="button"
              className={rowCls}
              onClick={() => {
                const next = !invertScale;
                setInvertScale(next);
                try { (getChart()?.renderer as unknown as { set?: (k: string, v: unknown) => void })?.set?.('invertScale', next); } catch {}
                setScaleMenuOpen(false);
              }}
            >
              {chk(invertScale)}
              <span>Invert scale</span>
              <span className="ml-auto text-[12px] text-[#9598a1]">Alt + I</span>
            </button>

            <div className="my-1 border-t border-[#f0f0f0]" />

            <button
              type="button"
              className={rowCls}
              onClick={() => {
                setScaleMode('regular');
                setLogOn(false);
                try {
                  getChart()?.renderer.set('logScale', false);
                  (getChart()?.renderer as unknown as { set?: (k: string, v: unknown) => void })?.set?.('scaleMode', 'price');
                } catch {}
                setScaleMenuOpen(false);
              }}
            >
              {chk(scaleMode === 'regular')}
              <span>Regular</span>
            </button>
            <button
              type="button"
              className={rowCls}
              onClick={() => {
                setScaleMode('percent');
                setLogOn(false);
                try {
                  getChart()?.renderer.set('logScale', false);
                  (getChart()?.renderer as unknown as { set?: (k: string, v: unknown) => void })?.set?.('scaleMode', 'percent');
                } catch {}
                setScaleMenuOpen(false);
              }}
            >
              {chk(scaleMode === 'percent')}
              <span>Percent</span>
              <span className="ml-auto text-[12px] text-[#9598a1]">Alt + P</span>
            </button>
            <button
              type="button"
              className={rowCls}
              onClick={() => {
                setScaleMode('indexed');
                setLogOn(false);
                try {
                  getChart()?.renderer.set('logScale', false);
                  (getChart()?.renderer as unknown as { set?: (k: string, v: unknown) => void })?.set?.('scaleMode', 'indexed');
                } catch {}
                setScaleMenuOpen(false);
              }}
            >
              {chk(scaleMode === 'indexed')}
              <span>Indexed to 100</span>
            </button>
            <button
              type="button"
              className={rowCls}
              onClick={() => {
                setScaleMode('log');
                setLogOn(true);
                try { getChart()?.renderer.set('logScale', true); } catch {}
                setScaleMenuOpen(false);
              }}
            >
              {chk(scaleMode === 'log')}
              <span>Logarithmic</span>
              <span className="ml-auto text-[12px] text-[#9598a1]">Alt + L</span>
            </button>

            <div className="my-1 border-t border-[#f0f0f0]" />

            <button
              type="button"
              disabled
              title="Not supported by Vela renderer"
              className={`${rowCls} opacity-50 cursor-not-allowed`}
            >
              <span className="w-4" />
              <span>Move scale to left</span>
              <span className="ml-auto text-[11px] text-[#9598a1]">N/A</span>
            </button>

            <div className="my-1 border-t border-[#f0f0f0]" />

            <div
              className="relative"
              onMouseEnter={() => setSubMenu('labels')}
              onMouseLeave={() => setSubMenu((cur) => (cur === 'labels' ? null : cur))}
            >
              <button type="button" className={rowCls} onClick={() => setSubMenu((cur) => (cur === 'labels' ? null : 'labels'))}>
                <span className="w-4" />
                <span>Labels</span>
                <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" className="ml-auto text-[#787b86]">
                  <path d="M4.5 2.5 8 6l-3.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {subMenu === 'labels' && (
                <div className="absolute right-full bottom-0 mr-1 w-[210px] rounded-[8px] border border-[#e0e3eb] bg-white py-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.12)]">
                  {([
                    ['priceLabel', 'Symbol last price'],
                    ['indicatorNameLabels', 'Indicator name'],
                    ['indicatorValueLabels', 'Indicator value'],
                    ['bidAskLabels', 'Bid and ask'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={rowCls}
                      onClick={() => {
                        const next = !labelOpts[key];
                        setLabelOpts((p) => ({ ...p, [key]: next }));
                        try { (getChart()?.renderer as unknown as { set?: (k: string, v: unknown) => void })?.set?.(key, next); } catch {}
                      }}
                    >
                      {chk(labelOpts[key])}
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div
              className="relative"
              onMouseEnter={() => setSubMenu('lines')}
              onMouseLeave={() => setSubMenu((cur) => (cur === 'lines' ? null : cur))}
            >
              <button type="button" className={rowCls} onClick={() => setSubMenu((cur) => (cur === 'lines' ? null : 'lines'))}>
                <span className="w-4" />
                <span>Lines</span>
                <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" className="ml-auto text-[#787b86]">
                  <path d="M4.5 2.5 8 6l-3.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {subMenu === 'lines' && (
                <div className="absolute right-full bottom-0 mr-1 w-[220px] rounded-[8px] border border-[#e0e3eb] bg-white py-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.12)]">
                  {([
                    ['currentPriceLine', 'Price line'],
                    ['countdown', 'Countdown to bar close'],
                    ['bidAskLines', 'Bid and ask lines'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={rowCls}
                      onClick={() => {
                        const next = !lineOpts[key];
                        setLineOpts((p) => ({ ...p, [key]: next }));
                        try { (getChart()?.renderer as unknown as { set?: (k: string, v: unknown) => void })?.set?.(key, next); } catch {}
                      }}
                    >
                      {chk(lineOpts[key])}
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button type="button" className={rowCls} onClick={() => { setPlusBtn((v) => !v); setScaleMenuOpen(false); }}>
              {chk(plusBtn)}
              <span>Plus button</span>
            </button>

            <div className="my-1 border-t border-[#f0f0f0]" />

            <button type="button" className={rowCls} onClick={() => { setScaleMenuOpen(false); onOpenSettings(); }}>
              <span className="flex w-4 items-center justify-center">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" />
                </svg>
              </span>
              <span>More settings...</span>
            </button>
          </div>
        )}
      </div>
      <TvGoToDateModal open={goToOpen} onClose={() => setGoToOpen(false)} getChart={getChart} />
    </footer>
  );
}
