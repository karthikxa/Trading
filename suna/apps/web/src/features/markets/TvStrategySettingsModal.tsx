'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

const TV_FONT: React.CSSProperties = {
  fontFamily: '"Trebuchet MS", Arial, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
};

export interface StrategySettingsState {
  // Inputs
  targetVol: number;
  maxExposure: number;
  rebalanceThr: number;
  startDate: string;
  startTime: string;
  // Properties - General
  initialCapital: number;
  currency: string;
  orderSize: number;
  orderSizeMode: 'Quantity' | 'Cash' | '% of equity';
  pyramiding: number;
  // Properties - Detalization and Execution
  barDetalization: 'default' | 'high';
  scriptExecution: 'On bar close' | 'On order fill' | 'On realtime bar tick';
  // Properties - Broker Emulator
  commission: number;
  commissionUnit: 'Percent' | 'Cash per order' | 'Cash per contract';
  longLeverage: string;
  shortLeverage: string;
  slippageTicks: number;
  limitExecution: 'Requested price' | 'Fill on cross';
  orderDelay: 'One tick' | 'Next bar open' | 'None';
  // Style
  showExposure: boolean;
  exposureColor: string;
  exposureOpacity: number;
  exposureThickness: 1 | 2 | 3 | 4;
  exposureLineStyle: 'solid' | 'dashed' | 'dotted';
  exposurePlotStyle: string;
  exposurePriceLine: boolean;
  tradesOnChart: boolean;
  signalLabels: boolean;
  showQuantity: boolean;
  precision: 'Default' | '0' | '1' | '2' | '4' | '6';
  labelsOnPriceScale: boolean;
  valuesInStatusLine: boolean;
  inputsInStatusLine: boolean;
  // Visibility
  visTicks: boolean;
  visSeconds: [boolean, number, number];
  visMinutes: [boolean, number, number];
  visHours: [boolean, number, number];
  visDays: [boolean, number, number];
  visWeeks: [boolean, number, number];
  visMonths: [boolean, number, number];
  visRanges: boolean;
}

export const DEFAULT_STRATEGY_SETTINGS: StrategySettingsState = {
  targetVol: 0.25,
  maxExposure: 2,
  rebalanceThr: 0.2,
  startDate: '2015-01-01',
  startTime: '05:30',
  initialCapital: 100_000,
  currency: 'USD',
  orderSize: 1,
  orderSizeMode: 'Quantity',
  pyramiding: 1,
  barDetalization: 'default',
  scriptExecution: 'On bar close',
  commission: 0.1,
  commissionUnit: 'Percent',
  longLeverage: '2x',
  shortLeverage: 'Infinity',
  slippageTicks: 0,
  limitExecution: 'Requested price',
  orderDelay: 'One tick',
  showExposure: true,
  exposureColor: '#009688',
  exposureOpacity: 100,
  exposureThickness: 1,
  exposureLineStyle: 'solid',
  exposurePlotStyle: 'Line',
  exposurePriceLine: false,
  tradesOnChart: true,
  signalLabels: true,
  showQuantity: true,
  precision: 'Default',
  labelsOnPriceScale: true,
  valuesInStatusLine: true,
  inputsInStatusLine: true,
  visTicks: true,
  visSeconds: [true, 1, 59],
  visMinutes: [true, 1, 59],
  visHours: [true, 1, 24],
  visDays: [true, 1, 366],
  visWeeks: [true, 1, 52],
  visMonths: [true, 1, 12],
  visRanges: true,
};

export const STRATEGY_SETTINGS_KEY = 'tv_strategy_settings_v1';

const CURRENCIES = ['USD', 'EUR', 'AUD', 'GBP', 'NZD', 'CAD', 'CHF', 'INR'];

function TvCheck({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex items-center gap-2.5 text-[14px] text-[#131722] cursor-pointer select-none">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors cursor-pointer',
          checked ? 'border-[#131722] bg-[#131722] text-white' : 'border-[#b2b5be] bg-white',
        )}
      >
        {checked && (
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 6.5 4.8 9.2 10 3" />
          </svg>
        )}
      </button>
      <span>{label}</span>
    </label>
  );
}

function DualRange({
  min,
  max,
  value,
  onChange,
}: {
  min: number;
  max: number;
  value: [number, number];
  onChange: (next: [number, number]) => void;
}) {
  const [lo, hi] = value;
  const leftPct = ((lo - min) / Math.max(1, max - min)) * 100;
  const rightPct = ((hi - min) / Math.max(1, max - min)) * 100;
  return (
    <div className="relative flex h-6 flex-1 items-center px-1">
      <div className="relative h-[4px] w-full rounded-full bg-[#e0e3eb]">
        <div
          className="absolute top-0 bottom-0 rounded-full bg-[#2e2e2e]"
          style={{ left: `${leftPct}%`, right: `${100 - rightPct}%` }}
        />
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={lo}
        onChange={(e) => onChange([Math.min(Number(e.target.value), hi), hi])}
        className="pointer-events-none absolute inset-x-0 h-5 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-[14px] [&::-webkit-slider-thumb]:w-[14px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#2e2e2e] [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:cursor-pointer"
      />
      <input
        type="range"
        min={min}
        max={max}
        value={hi}
        onChange={(e) => onChange([lo, Math.max(Number(e.target.value), lo)])}
        className="pointer-events-none absolute inset-x-0 h-5 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-[14px] [&::-webkit-slider-thumb]:w-[14px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#2e2e2e] [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:cursor-pointer"
      />
    </div>
  );
}

const inputCls =
  'h-[34px] rounded-[8px] border border-[#ebebeb] bg-white px-2.5 text-[14px] text-[#000000] outline-none focus:border-[#2962ff] tabular-nums';

function TvSelect<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const btnRef = React.useRef<HTMLButtonElement | null>(null);
  const current = options.find((o) => o.value === value)?.label ?? value;

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const estH = options.length * 34 + 12;
      const openUp = rect.bottom + estH + 8 > window.innerHeight && rect.top > estH;
      setPos({
        top: openUp ? Math.max(8, rect.top - estH - 4) : rect.bottom + 4,
        left: rect.left,
        width: rect.width,
      });
    }
    setOpen(true);
  };

  return (
    <div className={cn('relative', className)}>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        className="flex h-[34px] w-full items-center justify-between gap-2 rounded-[8px] border border-[#ebebeb] bg-white px-2.5 text-[14px] text-[#000000] hover:border-[#b2b5be] cursor-pointer"
      >
        <span className="truncate">{current}</span>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18" className="shrink-0 text-[#000000]">
          <path fill="currentColor" d="M3.92 7.83 9 12.29l5.08-4.46-1-1.13L9 10.29l-4.09-3.6-.99 1.14Z" />
        </svg>
      </button>
      {open && pos && typeof document !== 'undefined' && createPortal(
        <div style={TV_FONT}>
          <div className="fixed inset-0 z-[100001]" onMouseDown={() => setOpen(false)} />
          <div
            style={{ top: pos.top, left: pos.left, minWidth: pos.width }}
            className="fixed z-[100002] rounded-[10px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_8px_24px_rgba(19,23,34,0.16)]"
          >
            {options.map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center rounded-[6px] px-2.5 py-1.5 text-left text-[14px] whitespace-nowrap cursor-pointer',
                  o.value === value ? 'bg-[#2e2e2e] text-white' : 'text-[#000000] hover:bg-[#f0f3fa]',
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

const TV_PALETTE: string[][] = [
  ['#ffffff', '#e0e3eb', '#b2b5be', '#9598a1', '#787b86', '#5d606b', '#434651', '#2a2e39', '#131722', '#000000'],
  ['#f23645', '#ff9800', '#ffeb3b', '#4caf50', '#009688', '#00bcd4', '#2962ff', '#673ab7', '#9c27b0', '#e91e63'],
  ['#fccbcd', '#ffe0b2', '#fff9c4', '#c8e6c9', '#b2dfdb', '#b2ebf2', '#bbd9fb', '#d1c4e9', '#e1bee7', '#f8bbd0'],
  ['#faa1a4', '#ffcc80', '#fff59d', '#a5d6a7', '#80cbc4', '#80deea', '#90bff9', '#b39ddb', '#ce93d8', '#f48fb1'],
  ['#f77c80', '#ffb74d', '#fff176', '#81c784', '#4db6ac', '#4dd0e1', '#5b9cf6', '#9575cd', '#ba68c8', '#f06292'],
  ['#f7525f', '#ffa726', '#ffee58', '#66bb6a', '#26a69a', '#26c6da', '#3179f5', '#7e57c2', '#ab47bc', '#ec407a'],
  ['#b22833', '#f57c00', '#fbc02d', '#388e3c', '#00796b', '#0097a7', '#1848cc', '#512da8', '#7b1fa2', '#c2185b'],
  ['#801922', '#e65100', '#f57f17', '#1b5e20', '#004d40', '#006064', '#0c3299', '#311b92', '#4a148c', '#880e4f'],
];

const PLOT_STYLES: Array<{ id: string; path: string }> = [
  { id: 'Line', path: 'M2 12l4-4 3.5 3.5L16 5' },
  { id: 'Line with breaks', path: 'M2 12l3-3M7 7l3 3M12 8l4-4' },
  { id: 'Step line', path: 'M2 12h4V7h4v5h3V5h3' },
  { id: 'Step line with breaks', path: 'M2 12h4V7M10 7v5h3M13 5h3' },
  { id: 'Step line with diamonds', path: 'M2 12h4V7h4v5h4M9 12l1-1 1 1-1 1z' },
  { id: 'Histogram', path: 'M3 15V9M6.5 15V5M10 15V10M13.5 15V4' },
  { id: 'Cross', path: 'M4 8h4M6 6v4M10 11h4M12 9v4' },
  { id: 'Area', path: 'M2 14V11l4-4 3.5 3.5L16 5v9H2Z' },
  { id: 'Area with breaks', path: 'M2 14v-3l3-3v6M10 14V8l6-3v9' },
  { id: 'Columns', path: 'M3 15V8h2.5v7M8 15V5h2.5v10M13 15V9h2.5v6' },
  { id: 'Circles', path: 'M4 11a1.5 1.5 0 1 0 0 .01M9 6a1.5 1.5 0 1 0 0 .01M14 10a1.5 1.5 0 1 0 0 .01' },
];

const TV_DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const TV_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const TIME_SLOTS = Array.from({ length: 96 }, (_, i) => {
  const hh = String(Math.floor(i / 4)).padStart(2, '0');
  const mm = String((i % 4) * 15).padStart(2, '0');
  return `${hh}:${mm}`;
});

function TvDatePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [pending, setPending] = useState(value);
  const btnRef = React.useRef<HTMLDivElement | null>(null);
  const parsed = value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date();
  const [viewY, setViewY] = useState(parsed.getFullYear());
  const [viewM, setViewM] = useState(parsed.getMonth());

  const openPop = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const openUp = r.bottom + 356 > window.innerHeight && r.top > 356;
      setPos({
        top: openUp ? Math.max(8, r.top - 350) : r.bottom + 6,
        left: Math.max(8, Math.min(window.innerWidth - 292, r.left)),
      });
    }
    const d = value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date();
    setViewY(d.getFullYear());
    setViewM(d.getMonth());
    setPending(value);
    setOpen((v) => !v);
  };

  const firstDay = (new Date(viewY, viewM, 1).getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(viewY, viewM + 1, 0).getDate();
  const cells: Array<number | null> = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  return (
    <div ref={btnRef} className="relative">
      <div className={cn(
        'flex h-[34px] items-center justify-between gap-1 rounded-[8px] border bg-white px-2.5',
        open ? 'border-[#2962ff]' : 'border-[#ebebeb] focus-within:border-[#2962ff]',
      )}>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="YYYY-MM-DD"
          className="w-full bg-transparent text-[14px] text-[#000000] outline-none tabular-nums"
        />
        <button type="button" onClick={openPop} title="Pick date" className="shrink-0 text-[#787b86] hover:text-[#131722] cursor-pointer">
          <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2.5" y="3.5" width="13" height="12" rx="2" />
            <path d="M5.5 2v3M12.5 2v3M2.5 7h13" />
          </svg>
        </button>
      </div>
      {open && pos && typeof document !== 'undefined' && createPortal(
        <div style={TV_FONT}>
          <div className="fixed inset-0 z-[100001]" onMouseDown={() => setOpen(false)} />
          <div
            style={{ top: pos.top, left: pos.left }}
            className="fixed z-[100002] w-[280px] rounded-[12px] border border-[#e0e3eb] bg-white p-3 shadow-[0_12px_32px_rgba(19,23,34,0.16)]"
          >
            <div className="mb-2.5 flex items-center justify-between px-1">
              <button
                type="button"
                onClick={() => {
                  if (viewM === 0) { setViewY((y) => y - 1); setViewM(11); } else setViewM((m) => m - 1);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3.5 5.5 8 10 12.5" /></svg>
              </button>
              <span className="text-[15px] font-medium text-[#131722]">
                {TV_MONTHS[viewM]} {viewY}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (viewM === 11) { setViewY((y) => y + 1); setViewM(0); } else setViewM((m) => m + 1);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#b2b5be] hover:bg-[#f0f3fa] hover:text-[#131722] cursor-pointer"
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3.5 10.5 8 6 12.5" /></svg>
              </button>
            </div>
            <div className="mb-2 grid grid-cols-7 rounded-[6px] bg-[#f2f3f5] py-1 text-center text-[12px] text-[#787b86]">
              {TV_DAYS.map((d) => <span key={d}>{d}</span>)}
            </div>
            <div className="grid grid-cols-7 gap-y-1 text-center">
              {cells.map((day, idx) => {
                if (day == null) return <span key={`e-${idx}`} />;
                const iso = `${viewY}-${String(viewM + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const isSel = iso === pending;
                const isToday = iso === todayIso;
                const isFuture = iso > todayIso;
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={isFuture}
                    onClick={() => setPending(iso)}
                    className={cn(
                      'mx-auto flex h-[34px] w-[34px] flex-col items-center justify-center rounded-[8px] text-[14px] tabular-nums',
                      isSel
                        ? 'bg-[#1f1f1f] text-white font-medium cursor-pointer'
                        : isToday
                          ? 'bg-[#1f1f1f] text-white font-medium cursor-pointer'
                          : isFuture
                            ? 'text-[#b2b5be] cursor-default'
                            : 'text-[#131722] hover:bg-[#f2f3f5] cursor-pointer',
                    )}
                  >
                    <span>{day}</span>
                    {isToday && (
                      <span className="mt-[1px] h-[2px] w-4 rounded-full bg-white" />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex items-center justify-end gap-2 border-t border-[#f0f3fa] pt-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-[32px] rounded-[8px] border border-[#000000] bg-white px-3.5 text-[13.5px] font-medium text-[#000000] hover:bg-[#f0f3fa] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(pending);
                  setOpen(false);
                }}
                className="h-[32px] rounded-[8px] bg-[#1f1f1f] px-3.5 text-[13.5px] font-medium text-white hover:bg-[#000000] cursor-pointer"
              >
                Go to
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

function TvTimePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const btnRef = React.useRef<HTMLDivElement | null>(null);
  const listRef = React.useRef<HTMLDivElement | null>(null);

  const openPop = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const openUp = r.bottom + 240 > window.innerHeight && r.top > 240;
      setPos({
        top: openUp ? Math.max(8, r.top - 236) : r.bottom + 2,
        left: Math.max(8, Math.min(window.innerWidth - r.width - 8, r.left)),
        width: r.width,
      });
    }
    setOpen((v) => !v);
  };

  useEffect(() => {
    if (!open || !listRef.current) return;
    const active = listRef.current.querySelector<HTMLButtonElement>('[data-active="1"]');
    if (active) active.scrollIntoView({ block: 'start' });
  }, [open]);

  return (
    <div ref={btnRef} className="relative">
      <div className={cn(
        'flex h-[34px] items-center justify-between gap-1 rounded-[8px] border bg-white px-2',
        open ? 'border-[#2962ff]' : 'border-[#ebebeb] focus-within:border-[#2962ff]',
      )}>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          placeholder="HH:MM"
          className="w-full bg-transparent text-[14px] text-[#000000] outline-none tabular-nums"
        />
        <button type="button" onClick={openPop} title="Pick time" className="shrink-0 text-[#787b86] hover:text-[#131722] cursor-pointer">
          <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="9" cy="9" r="6.5" />
            <path d="M9 5.5V9h-2" />
          </svg>
        </button>
      </div>
      {open && pos && typeof document !== 'undefined' && createPortal(
        <div style={TV_FONT}>
          <div className="fixed inset-0 z-[100001]" onMouseDown={() => setOpen(false)} />
          <div
            ref={listRef}
            style={{ top: pos.top, left: pos.left, width: pos.width }}
            className="fixed z-[100002] max-h-[232px] overflow-y-auto rounded-[8px] border border-[#e0e3eb] bg-white py-1 shadow-[0_8px_24px_rgba(19,23,34,0.16)]"
          >
            {TIME_SLOTS.map((t) => {
              const isAct = value === t;
              return (
                <button
                  key={t}
                  type="button"
                  data-active={isAct ? '1' : undefined}
                  onClick={() => {
                    onChange(t);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center px-3 py-1.5 text-left text-[14px] tabular-nums cursor-pointer',
                    isAct ? 'bg-[#1f1f1f] text-white font-medium' : 'text-[#131722] hover:bg-[#f0f3fa]',
                  )}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

function TvHelpIcon({ title }: { title: string }) {
  return (
    <span title={title} className="inline-flex text-[#b2b5be] hover:text-[#787b86] cursor-help">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="16" height="16">
        <path fill="currentColor" fillRule="evenodd" d="M9 17A8 8 0 1 0 9 1a8 8 0 0 0 0 16Zm-1-4a1 1 0 1 0 2 0 1 1 0 0 0-2 0Zm2.83-3.52c-.49.43-.97.85-1.06 1.52H8.26c.08-1.18.74-1.69 1.32-2.13.49-.38.92-.71.92-1.37C10.5 6.67 9.82 6 9 6s-1.5.67-1.5 1.5V8H6v-.5a3 3 0 1 1 6 0c0 .96-.6 1.48-1.17 1.98Z" />
      </svg>
    </span>
  );
}

export default function TvStrategySettingsModal({
  open,
  title,
  value,
  onClose,
  onApply,
}: {
  open: boolean;
  title: string;
  value: StrategySettingsState;
  onClose: () => void;
  onApply: (next: StrategySettingsState) => void;
}) {
  const [tab, setTab] = useState<'inputs' | 'properties' | 'style' | 'visibility'>('inputs');
  const [draft, setDraft] = useState<StrategySettingsState>(value);
  const [pinned, setPinned] = useState(false);
  const [defaultsOpen, setDefaultsOpen] = useState(false);
  const [colorPop, setColorPop] = useState<{ top: number; left: number } | null>(null);
  const [plotPop, setPlotPop] = useState<{ top: number; left: number } | null>(null);
  const colorBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const plotBtnRef = React.useRef<HTMLButtonElement | null>(null);

  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragStartRef = React.useRef<{ mx: number; my: number; x: number; y: number } | null>(null);

  useEffect(() => {
    if (open) {
      setDraft({ ...DEFAULT_STRATEGY_SETTINGS, ...value });
      setDragOffset({ x: 0, y: 0 });
    }
  }, [open, value]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const s = dragStartRef.current;
      if (!s) return;
      setDragOffset({ x: s.x + (e.clientX - s.mx), y: s.y + (e.clientY - s.my) });
    };
    const onUp = () => { dragStartRef.current = null; };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const set = <K extends keyof StrategySettingsState>(k: K, v: StrategySettingsState[K]) =>
    setDraft((prev) => ({ ...prev, [k]: v }));

  const visRows: Array<{
    key: 'visSeconds' | 'visMinutes' | 'visHours' | 'visDays' | 'visWeeks' | 'visMonths';
    label: string;
    min: number;
    max: number;
  }> = [
    { key: 'visSeconds', label: 'Seconds', min: 1, max: 59 },
    { key: 'visMinutes', label: 'Minutes', min: 1, max: 59 },
    { key: 'visHours', label: 'Hours', min: 1, max: 24 },
    { key: 'visDays', label: 'Days', min: 1, max: 366 },
    { key: 'visWeeks', label: 'Weeks', min: 1, max: 52 },
    { key: 'visMonths', label: 'Months', min: 1, max: 12 },
  ];

  return createPortal(
    <div
      style={TV_FONT}
      className={cn(
        'fixed inset-0 z-[100000] flex bg-transparent p-4',
        pinned ? 'items-stretch justify-end p-0' : 'items-center justify-center',
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !pinned) onClose();
      }}
    >
      <div
        style={!pinned ? { transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)` } : undefined}
        className={cn(
          'flex flex-col overflow-hidden bg-white',
          pinned
            ? 'h-full w-[462px] border-l border-[#e0e3eb] rounded-none shadow-[-8px_0_24px_rgba(19,23,34,0.12)]'
            : 'max-h-[88vh] w-full max-w-[462px] rounded-[12px] border border-[#e0e3eb] shadow-[0_12px_40px_rgba(19,23,34,0.18)]',
        )}
      >
        {/* Header (draggable when floating) */}
        <div
          onPointerDown={(e) => {
            if (pinned || (e.target as HTMLElement).closest('button')) return;
            dragStartRef.current = { mx: e.clientX, my: e.clientY, x: dragOffset.x, y: dragOffset.y };
          }}
          className={cn(
            'flex items-center justify-between px-5 pt-4 pb-2.5 select-none',
            !pinned && 'cursor-grab active:cursor-grabbing',
          )}
        >
          <h2 className="text-[20px] font-semibold text-[#000000] truncate">{title}</h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              title={pinned ? 'Undock dialog' : 'Dock to right'}
              onClick={() => setPinned((p) => !p)}
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-[6px] hover:bg-[#f0f3fa] cursor-pointer',
                pinned ? 'text-[#2962ff]' : 'text-[#000000]',
              )}
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="24" height="24" fill="none">
                <path fill="currentColor" d="m24.4 12.378-.354.353a3.5 3.5 0 0 1-4.95 0l-.352-.351-1.538 1.537a6.5 6.5 0 0 1-.937 8.007l-.354.353-9.192-9.192.353-.354a6.5 6.5 0 0 1 8.01-.936l1.537-1.537-.354-.355a3.5 3.5 0 0 1 0-4.95l.353-.353zm-12.731 5.654-3.535 3.535-.707-.707 3.535-3.535zM16.657 6.05a2.5 2.5 0 0 0 .319 3.146l1.061 1.062-2.804 2.805-.673-.417a5.5 5.5 0 0 0-6.407.455l7.746 7.746a5.5 5.5 0 0 0 .457-6.405l-.416-.672 2.804-2.805 1.06 1.06a2.5 2.5 0 0 0 3.146.318z" />
              </svg>
            </button>
            <button
              type="button"
              title="Close"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f0f3fa] cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14" width="18" height="18">
                <path stroke="currentColor" strokeWidth="1.2" d="m1.5 1.5 11 11m0-11-11 11" vectorEffect="non-scaling-stroke" />
              </svg>
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-5 border-b border-[#ebebeb] px-5">
          {([
            ['inputs', 'Inputs'],
            ['properties', 'Properties'],
            ['style', 'Style'],
            ['visibility', 'Visibility'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                'relative pb-2.5 text-[16px] font-semibold transition-colors cursor-pointer',
                tab === id
                  ? 'text-[#000000] after:absolute after:inset-x-0 after:-bottom-[1px] after:h-[3px] after:rounded-full after:bg-[#131722]'
                  : 'text-[#787b86] hover:text-[#000000]',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
          {tab === 'inputs' && (
            <>
              <div className="grid grid-cols-[1fr_118px] items-center gap-3">
                <span className="text-[14px] text-[#131722]">Target yearly volatility</span>
                <input
                  type="number"
                  step="0.01"
                  value={draft.targetVol}
                  onChange={(e) => set('targetVol', Number(e.target.value) || 0)}
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-[1fr_118px] items-center gap-3">
                <span className="text-[14px] text-[#131722]">Max exposure (1 = no leverage)</span>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={draft.maxExposure}
                  onChange={(e) => set('maxExposure', Math.max(0.1, Number(e.target.value) || 1))}
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-[1fr_118px] items-center gap-3">
                <span className="text-[14px] text-[#131722]">Rebalance threshold</span>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  value={draft.rebalanceThr}
                  onChange={(e) => set('rebalanceThr', Math.max(0, Number(e.target.value) || 0))}
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-[1fr_228px] items-center gap-3">
                <span className="text-[14px] text-[#131722]">Start date</span>
                <div className="grid grid-cols-[1fr_86px] gap-2">
                  <TvDatePicker value={draft.startDate} onChange={(v) => set('startDate', v)} />
                  <TvTimePicker value={draft.startTime} onChange={(v) => set('startTime', v)} />
                </div>
              </div>
            </>
          )}

          {tab === 'properties' && (
            <>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#787b86]">
                <span>GENERAL</span>
                <TvHelpIcon title="Initial account capital, default order sizing, and pyramiding entries." />
              </div>
              <div className="grid grid-cols-[1fr_112px_108px] items-center gap-2">
                <span className="text-[14px] text-[#000000]">Initial capital</span>
                <input
                  type="number"
                  min="100"
                  value={draft.initialCapital}
                  onChange={(e) => set('initialCapital', Math.max(100, Number(e.target.value) || 100000))}
                  className={inputCls}
                />
                <TvSelect
                  value={draft.currency}
                  options={CURRENCIES.map((c) => ({ value: c, label: c }))}
                  onChange={(v) => set('currency', v)}
                />
              </div>
              <div className="grid grid-cols-[1fr_112px_108px] items-center gap-2">
                <span className="text-[14px] text-[#000000]">Default order size</span>
                <input
                  type="number"
                  min="0.0001"
                  value={draft.orderSize}
                  onChange={(e) => set('orderSize', Math.max(0.0001, Number(e.target.value) || 1))}
                  className={inputCls}
                />
                <TvSelect
                  value={draft.orderSizeMode}
                  options={[
                    { value: 'Quantity', label: 'Quantity' },
                    { value: 'Cash', label: 'Cash' },
                    { value: '% of equity', label: '% of equity' },
                  ]}
                  onChange={(v) => set('orderSizeMode', v)}
                />
              </div>
              <div className="grid grid-cols-[1fr_112px_108px] items-center gap-2">
                <span className="text-[14px] text-[#000000]">Pyramiding</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={draft.pyramiding}
                  onChange={(e) => set('pyramiding', Math.max(1, Math.round(Number(e.target.value) || 1)))}
                  className={inputCls}
                />
                <span />
              </div>

              <div className="flex items-center gap-1.5 pt-2 text-[11px] font-semibold tracking-wider text-[#787b86]">
                <span>DETALIZATION AND EXECUTION</span>
                <TvHelpIcon title="Intrabar tick simulation resolution and when the strategy script executes." />
              </div>
              <div className="grid grid-cols-[1fr_228px] items-center gap-2">
                <span className="text-[14px] text-[#000000]">Bar detalization</span>
                <TvSelect
                  value={draft.barDetalization}
                  options={[
                    { value: 'default', label: 'Default (4 ticks per bar)' },
                    { value: 'high', label: 'High (~24 ticks per bar)' },
                  ]}
                  onChange={(v) => set('barDetalization', v)}
                />
              </div>
              <div className="grid grid-cols-[1fr_228px] items-center gap-2">
                <span className="text-[14px] text-[#000000]">Script execution</span>
                <TvSelect
                  value={draft.scriptExecution}
                  options={[
                    { value: 'On bar close', label: 'On bar close' },
                    { value: 'On order fill', label: 'On order fill' },
                    { value: 'On realtime bar tick', label: 'On realtime bar tick' },
                  ]}
                  onChange={(v) => set('scriptExecution', v)}
                />
              </div>

              <div className="flex items-center gap-1.5 pt-2 text-[11px] font-semibold tracking-wider text-[#787b86]">
                <span>BROKER EMULATOR</span>
                <TvHelpIcon title="Simulated commission, leverage, slippage, and order fill assumptions." />
              </div>
              <div className="grid grid-cols-[1fr_112px_108px] items-center gap-2">
                <span className="text-[14px] text-[#000000]">Commission</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={draft.commission}
                  onChange={(e) => set('commission', Math.max(0, Number(e.target.value) || 0))}
                  className={inputCls}
                />
                <TvSelect
                  value={draft.commissionUnit}
                  options={[
                    { value: 'Percent', label: 'Percent' },
                    { value: 'Cash per order', label: 'Cash per order' },
                    { value: 'Cash per contract', label: 'Cash per contract' },
                  ]}
                  onChange={(v) => set('commissionUnit', v)}
                />
              </div>
              <div className="grid grid-cols-[1fr_112px_108px] items-center gap-2">
                <span className="text-[14px] text-[#000000]">Long leverage</span>
                <input
                  type="text"
                  value={draft.longLeverage}
                  onChange={(e) => set('longLeverage', e.target.value)}
                  className={inputCls}
                />
                <span />
              </div>
              <div className="grid grid-cols-[1fr_112px_108px] items-center gap-2">
                <span className="text-[14px] text-[#000000]">Short leverage</span>
                <input
                  type="text"
                  value={draft.shortLeverage}
                  onChange={(e) => set('shortLeverage', e.target.value)}
                  className={inputCls}
                />
                <span />
              </div>
              <div className="grid grid-cols-[1fr_112px_108px] items-center gap-2">
                <span className="text-[14px] text-[#000000]">Slippage</span>
                <div className="relative flex items-center">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={draft.slippageTicks}
                    onChange={(e) => set('slippageTicks', Math.max(0, Math.round(Number(e.target.value) || 0)))}
                    className={cn(inputCls, 'w-full pr-10')}
                  />
                  <span className="pointer-events-none absolute right-2.5 text-[12px] text-[#787b86]">ticks</span>
                </div>
                <span />
              </div>
              <div className="grid grid-cols-[1fr_228px] items-center gap-2">
                <span className="text-[14px] text-[#000000]">Limit order execution</span>
                <TvSelect
                  value={draft.limitExecution}
                  options={[
                    { value: 'Requested price', label: 'Requested price' },
                    { value: 'Fill on cross', label: 'Fill on cross' },
                  ]}
                  onChange={(v) => set('limitExecution', v)}
                />
              </div>
              <div className="grid grid-cols-[1fr_228px] items-center gap-2">
                <span className="text-[14px] text-[#000000]">Order execution delay</span>
                <TvSelect
                  value={draft.orderDelay}
                  options={[
                    { value: 'One tick', label: 'One tick' },
                    { value: 'Next bar open', label: 'Next bar open' },
                    { value: 'None', label: 'None' },
                  ]}
                  onChange={(v) => set('orderDelay', v)}
                />
              </div>
            </>
          )}

          {tab === 'style' && (
            <>
              <div className="flex items-center justify-between gap-3">
                <TvCheck checked={draft.showExposure} onChange={(v) => set('showExposure', v)} label="BTC exposure %" />
                <div className="flex items-center gap-2">
                  <button
                    ref={colorBtnRef}
                    type="button"
                    onClick={() => {
                      setPlotPop(null);
                      if (colorPop) { setColorPop(null); return; }
                      const r = colorBtnRef.current?.getBoundingClientRect();
                      if (r) setColorPop({ top: Math.min(window.innerHeight - 360, r.bottom + 6), left: Math.max(8, Math.min(window.innerWidth - 260, r.left)) });
                    }}
                    className={cn(
                      'flex h-[34px] items-center gap-2 rounded-[8px] border px-2 cursor-pointer',
                      colorPop ? 'border-[#2962ff]' : 'border-[#d1d4dc]',
                    )}
                  >
                    <span
                      className="h-[22px] w-[26px] rounded-[4px]"
                      style={{
                        backgroundColor: draft.exposureColor || '#009688',
                        opacity: (Number.isFinite(draft.exposureOpacity) ? draft.exposureOpacity : 100) / 100,
                      }}
                    />
                    <span
                      className="w-7"
                      style={{
                        borderTopWidth: draft.exposureThickness || 1,
                        borderTopStyle: draft.exposureLineStyle || 'solid',
                        borderTopColor: draft.exposureColor || '#009688',
                        opacity: (Number.isFinite(draft.exposureOpacity) ? draft.exposureOpacity : 100) / 100,
                      }}
                    />
                  </button>
                  <button
                    ref={plotBtnRef}
                    type="button"
                    onClick={() => {
                      setColorPop(null);
                      if (plotPop) { setPlotPop(null); return; }
                      const r = plotBtnRef.current?.getBoundingClientRect();
                      if (r) setPlotPop({ top: Math.min(window.innerHeight - 400, r.bottom + 6), left: Math.max(8, Math.min(window.innerWidth - 230, r.left - 80)) });
                    }}
                    className={cn(
                      'flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border text-[#131722] cursor-pointer',
                      plotPop ? 'border-[#2962ff]' : 'border-[#d1d4dc]',
                    )}
                  >
                    <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d={PLOT_STYLES.find((p) => p.id === draft.exposurePlotStyle)?.path ?? 'M2 11l4-4 4 4 6-6'} />
                    </svg>
                  </button>
                </div>
                {colorPop && createPortal(
                  <div style={TV_FONT}>
                    <div className="fixed inset-0 z-[100001]" onMouseDown={() => setColorPop(null)} />
                    <div
                      style={{ top: colorPop.top, left: colorPop.left }}
                      className="fixed z-[100002] w-[250px] rounded-[10px] border border-[#e0e3eb] bg-white p-3 shadow-[0_8px_24px_rgba(19,23,34,0.18)]"
                    >
                      <div className="grid grid-cols-10 gap-1">
                        {TV_PALETTE.flat().map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => set('exposureColor', hex)}
                            className={cn(
                              'h-[18px] w-[18px] rounded-[3px] border cursor-pointer',
                              draft.exposureColor.toLowerCase() === hex ? 'border-[#131722] ring-1 ring-[#131722]' : 'border-[#e0e3eb]',
                            )}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <label className="mt-2.5 flex w-fit items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[16px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                        <span>+</span>
                        <input
                          type="color"
                          value={draft.exposureColor}
                          onChange={(e) => set('exposureColor', e.target.value)}
                          className="sr-only"
                        />
                      </label>
                      <div className="mt-2 text-[12px] text-[#787b86]">Opacity</div>
                      <div className="mt-1 flex items-center gap-2">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={draft.exposureOpacity}
                          onChange={(e) => set('exposureOpacity', Number(e.target.value))}
                          className="h-2 flex-1 accent-[#009688] cursor-pointer"
                        />
                        <span className="flex h-[26px] w-[48px] items-center justify-center rounded-[5px] border border-[#d1d4dc] text-[12px] text-[#131722] tabular-nums">
                          {draft.exposureOpacity}%
                        </span>
                      </div>
                      <div className="mt-2.5 text-[12px] text-[#787b86]">Thickness</div>
                      <div className="mt-1 grid grid-cols-4 overflow-hidden rounded-[6px] border border-[#d1d4dc]">
                        {([1, 2, 3, 4] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => set('exposureThickness', t)}
                            className={cn(
                              'flex h-[28px] items-center justify-center border-r last:border-r-0 border-[#d1d4dc] cursor-pointer',
                              draft.exposureThickness === t ? 'bg-[#1f1f1f] text-white' : 'bg-white text-[#131722] hover:bg-[#f0f3fa]',
                            )}
                          >
                            <span className="w-6 rounded-full bg-current" style={{ height: t }} />
                          </button>
                        ))}
                      </div>
                      <div className="mt-2.5 text-[12px] text-[#787b86]">Line style</div>
                      <div className="mt-1 grid grid-cols-3 overflow-hidden rounded-[6px] border border-[#d1d4dc]">
                        {(['solid', 'dashed', 'dotted'] as const).map((ls) => (
                          <button
                            key={ls}
                            type="button"
                            onClick={() => set('exposureLineStyle', ls)}
                            className={cn(
                              'flex h-[28px] items-center justify-center border-r last:border-r-0 border-[#d1d4dc] cursor-pointer',
                              draft.exposureLineStyle === ls ? 'bg-[#1f1f1f] text-white' : 'bg-white text-[#131722] hover:bg-[#f0f3fa]',
                            )}
                          >
                            <span className="w-8 border-t-2 border-current" style={{ borderTopStyle: ls }} />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>,
                  document.body,
                )}
                {plotPop && createPortal(
                  <div style={TV_FONT}>
                    <div className="fixed inset-0 z-[100001]" onMouseDown={() => setPlotPop(null)} />
                    <div
                      style={{ top: plotPop.top, left: plotPop.left }}
                      className="fixed z-[100002] w-[220px] rounded-[10px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_8px_24px_rgba(19,23,34,0.18)]"
                    >
                      <div className="flex items-center justify-between border-b border-[#ebebeb] px-2.5 py-2 mb-1">
                        <span className="text-[13.5px] text-[#131722]">Price line</span>
                        <button
                          type="button"
                          onClick={() => set('exposurePriceLine', !draft.exposurePriceLine)}
                          className={cn(
                            'relative h-[18px] w-[34px] rounded-full transition-colors cursor-pointer',
                            draft.exposurePriceLine ? 'bg-[#1f1f1f]' : 'bg-[#b2b5be]',
                          )}
                        >
                          <span
                            className={cn(
                              'absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white transition-transform',
                              draft.exposurePriceLine ? 'left-[18px]' : 'left-[2px]',
                            )}
                          />
                        </button>
                      </div>
                      {PLOT_STYLES.map((ps) => (
                        <button
                          key={ps.id}
                          type="button"
                          onClick={() => {
                            set('exposurePlotStyle', ps.id);
                            setPlotPop(null);
                          }}
                          className={cn(
                            'flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-left text-[13.5px] cursor-pointer',
                            draft.exposurePlotStyle === ps.id ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                          )}
                        >
                          <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d={ps.path} />
                          </svg>
                          <span>{ps.id}</span>
                        </button>
                      ))}
                    </div>
                  </div>,
                  document.body,
                )}
              </div>
              <TvCheck checked={draft.tradesOnChart} onChange={(v) => set('tradesOnChart', v)} label="Trades on chart" />
              <TvCheck checked={draft.signalLabels} onChange={(v) => set('signalLabels', v)} label="Signal labels" />
              <TvCheck checked={draft.showQuantity} onChange={(v) => set('showQuantity', v)} label="Quantity" />

              <div className="pt-2 text-[11px] font-semibold tracking-wider text-[#787b86]">OUTPUT VALUES</div>
              <div className="grid grid-cols-[1fr_140px] items-center gap-2">
                <span className="text-[14px] text-[#000000]">Precision</span>
                <TvSelect
                  value={draft.precision}
                  options={['Default', '0', '1', '2', '4', '6'].map((p) => ({ value: p as StrategySettingsState['precision'], label: p }))}
                  onChange={(v) => set('precision', v)}
                />
              </div>
              <TvCheck checked={draft.labelsOnPriceScale} onChange={(v) => set('labelsOnPriceScale', v)} label="Labels on price scale" />
              <TvCheck checked={draft.valuesInStatusLine} onChange={(v) => set('valuesInStatusLine', v)} label="Values in status line" />

              <div className="pt-2 text-[11px] font-semibold tracking-wider text-[#787b86]">INPUT VALUES</div>
              <TvCheck checked={draft.inputsInStatusLine} onChange={(v) => set('inputsInStatusLine', v)} label="Inputs in status line" />
            </>
          )}

          {tab === 'visibility' && (
            <>
              <TvCheck checked={draft.visTicks} onChange={(v) => set('visTicks', v)} label="Ticks" />
              {visRows.map((row) => {
                const [enabled, lo, hi] = draft[row.key];
                return (
                  <div key={row.key} className="grid grid-cols-[96px_64px_1fr_64px] items-center gap-2">
                    <TvCheck
                      checked={enabled}
                      onChange={(v) => set(row.key, [v, lo, hi])}
                      label={row.label}
                    />
                    <input
                      type="number"
                      min={row.min}
                      max={hi}
                      value={lo}
                      onChange={(e) => set(row.key, [enabled, Math.max(row.min, Math.min(hi, Number(e.target.value) || row.min)), hi])}
                      className={cn(inputCls, 'w-full px-2')}
                    />
                    <DualRange
                      min={row.min}
                      max={row.max}
                      value={[lo, hi]}
                      onChange={([nLo, nHi]) => set(row.key, [enabled, nLo, nHi])}
                    />
                    <input
                      type="number"
                      min={lo}
                      max={row.max}
                      value={hi}
                      onChange={(e) => set(row.key, [enabled, lo, Math.min(row.max, Math.max(lo, Number(e.target.value) || row.max))])}
                      className={cn(inputCls, 'w-full px-2')}
                    />
                  </div>
                );
              })}
              <TvCheck checked={draft.visRanges} onChange={(v) => set('visRanges', v)} label="Ranges" />
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#ebebeb] px-5 py-3">
          <div className="relative">
            <button
              type="button"
              onClick={() => setDefaultsOpen((v) => !v)}
              className="flex h-[34px] items-center gap-1.5 rounded-[8px] border border-[#ebebeb] bg-white px-3 text-[14px] font-medium text-[#000000] hover:bg-[#f0f3fa] cursor-pointer"
            >
              <span>Defaults</span>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="16" height="16">
                <path fill="currentColor" d="M3.92 7.83 9 12.29l5.08-4.46-1-1.13L9 10.29l-4.09-3.6-.99 1.14Z" />
              </svg>
            </button>
            {defaultsOpen && (
              <div className="absolute bottom-[40px] left-0 z-10 w-[160px] rounded-[8px] border border-[#e0e3eb] bg-white py-1 shadow-[0_8px_24px_rgba(19,23,34,0.16)]">
                <button
                  type="button"
                  onClick={() => {
                    setDraft(DEFAULT_STRATEGY_SETTINGS);
                    setDefaultsOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-[13.5px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  Reset settings
                </button>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      window.localStorage.setItem(STRATEGY_SETTINGS_KEY, JSON.stringify(draft));
                    } catch { /* ignore */ }
                    setDefaultsOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-[13.5px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  Save as default
                </button>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-[34px] rounded-[8px] border border-[#000000] bg-white px-4 text-[14px] font-medium text-[#000000] hover:bg-[#f0f3fa] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(draft);
                onClose();
              }}
              className="h-[34px] rounded-[8px] border border-[#222222] bg-[#222222] px-4 text-[14px] font-medium text-white hover:bg-[#000000] cursor-pointer"
            >
              Ok
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
