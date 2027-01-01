'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Vela } from '@luxalgo/vela';
import type { VelaWorkspace } from '@luxalgo/vela/workspace';
import { TV_SETTINGS_TAB_ICONS } from './tvSettingsIcons';
import { cn } from '@/lib/utils';

const TABS = [
  'Symbol',
  'Status line',
  'Scales and lines',
  'Canvas',
  'Trading',
  'Alerts',
  'Events',
] as const;

type TabName = (typeof TABS)[number];
type LineStyle = 'solid' | 'dashed' | 'dotted';

const SETTINGS_KEY = 'tv_chart_settings_v1';

const PRECISIONS = [
  'Default',
  '1/10',
  '1/100',
  '1/1000',
  '1/10000',
  '1/100000',
  '1/1000000',
  '1/10000000',
  '1/100000000',
] as const;

const TIMEZONES = [
  { id: 'Etc/UTC', label: '(UTC) Coordinated Universal Time' },
  { id: 'America/New_York', label: '(UTC-5) New York' },
  { id: 'America/Chicago', label: '(UTC-6) Chicago' },
  { id: 'America/Denver', label: '(UTC-7) Denver' },
  { id: 'America/Los_Angeles', label: '(UTC-8) Los Angeles' },
  { id: 'America/Sao_Paulo', label: '(UTC-3) Sao Paulo' },
  { id: 'Europe/London', label: '(UTC+0) London' },
  { id: 'Europe/Berlin', label: '(UTC+1) Berlin' },
  { id: 'Europe/Paris', label: '(UTC+1) Paris' },
  { id: 'Europe/Zurich', label: '(UTC+1) Zurich' },
  { id: 'Europe/Athens', label: '(UTC+2) Athens' },
  { id: 'Europe/Moscow', label: '(UTC+3) Moscow' },
  { id: 'Asia/Dubai', label: '(UTC+4) Dubai' },
  { id: 'Asia/Muscat', label: '(UTC+4) Muscat' },
  { id: 'Asia/Kabul', label: '(UTC+4:30) Kabul' },
  { id: 'Asia/Ashgabat', label: '(UTC+5) Ashgabat' },
  { id: 'Asia/Almaty', label: '(UTC+5) Astana' },
  { id: 'Asia/Karachi', label: '(UTC+5) Karachi' },
  { id: 'Asia/Colombo', label: '(UTC+5:30) Colombo' },
  { id: 'Asia/Kolkata', label: '(UTC+5:30) Kolkata' },
  { id: 'Asia/Kathmandu', label: '(UTC+5:45) Kathmandu' },
  { id: 'Asia/Dhaka', label: '(UTC+6) Dhaka' },
  { id: 'Asia/Yangon', label: '(UTC+6:30) Yangon' },
  { id: 'Asia/Bangkok', label: '(UTC+7) Bangkok' },
  { id: 'Asia/Ho_Chi_Minh', label: '(UTC+7) Ho Chi Minh' },
  { id: 'Asia/Jakarta', label: '(UTC+7) Jakarta' },
  { id: 'Asia/Chongqing', label: '(UTC+8) Chongqing' },
  { id: 'Asia/Hong_Kong', label: '(UTC+8) Hong Kong' },
  { id: 'Asia/Singapore', label: '(UTC+8) Singapore' },
  { id: 'Asia/Shanghai', label: '(UTC+8) Shanghai' },
  { id: 'Asia/Seoul', label: '(UTC+9) Seoul' },
  { id: 'Asia/Tokyo', label: '(UTC+9) Tokyo' },
  { id: 'Australia/Sydney', label: '(UTC+10) Sydney' },
  { id: 'Pacific/Auckland', label: '(UTC+12) Auckland' },
];

// TradingView 10×8 swatch palette
const TV_PALETTE: string[] = [
  '#ffffff', '#e0e3eb', '#b2b5be', '#9598a1', '#787b86', '#5d606b', '#434651', '#2a2e39', '#131722', '#000000',
  '#f23645', '#ff9800', '#ffeb3b', '#4caf50', '#089981', '#00bcd4', '#2962ff', '#673ab7', '#9c27b0', '#e91e63',
  '#fccbcd', '#ffe0b2', '#fff9c4', '#c8e6c9', '#ace5dc', '#b2ebf2', '#bbd9fb', '#d1c4e9', '#e1bee7', '#f8bbd0',
  '#faa1a4', '#ffcc80', '#fff59d', '#a5d6a7', '#70ccbd', '#80deea', '#90bff9', '#b39ddb', '#ce93d8', '#f48fb1',
  '#f77c80', '#ffb74d', '#fff176', '#81c784', '#42bda8', '#4dd0e1', '#5b9cf6', '#9575cd', '#ba68c8', '#f06292',
  '#f7525f', '#ffa726', '#ffee58', '#66bb6a', '#22ab94', '#26c6da', '#3179f5', '#7e57c2', '#ab47bc', '#ec407a',
  '#b22833', '#f57c00', '#fbc02d', '#388e3c', '#06806b', '#0097a7', '#1848cc', '#512da8', '#7b1fa2', '#c2185b',
  '#801922', '#e65100', '#f57f17', '#1b5e20', '#056656', '#006064', '#0c3299', '#311b92', '#4a148c', '#880e4f',
];

const CHECKER_BG =
  'linear-gradient(45deg,#d1d4dc 25%,transparent 25%),linear-gradient(-45deg,#d1d4dc 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#d1d4dc 75%),linear-gradient(-45deg,transparent 75%,#d1d4dc 75%)';

const TV_TEXT_STYLE: React.CSSProperties = {
  fontFamily: '"Trebuchet MS", Arial, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
  letterSpacing: '0px',
};

function hexToRgba(hex: string, opacity: number) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(100, opacity)) / 100})`;
}

function useAnchoredPopup(open: boolean, onClose: () => void, triggerRef: React.RefObject<HTMLElement | null>, popupRef: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || popupRef.current?.contains(t)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, triggerRef, popupRef]);
}

function computeFixedPos(rect: DOMRect, width: number, maxH: number) {
  const spaceBelow = window.innerHeight - rect.bottom - 12;
  const openUp = spaceBelow < Math.min(maxH, 220) && rect.top > spaceBelow;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  const top = openUp ? Math.max(8, rect.top - Math.min(maxH, rect.top - 12) - 4) : rect.bottom + 4;
  return { left, top };
}

function OpacitySlider({ color, value, onChange, width = '100%' }: { color: string; value: number; onChange: (v: number) => void; width?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      className="relative flex h-[12px] items-center rounded-full border border-[#2962ff]/70"
      style={{
        width,
        backgroundImage: `linear-gradient(to right, rgba(255,255,255,0), ${color}), ${CHECKER_BG}`,
        backgroundSize: '100% 100%, 8px 8px, 8px 8px, 8px 8px, 8px 8px',
        backgroundPosition: '0 0, 0 0, 0 4px, 4px -4px, -4px 0',
      }}
    >
      <div
        className="pointer-events-none absolute top-1/2 h-[14px] w-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[2px] border-[#000000] bg-white shadow-sm"
        style={{ left: `${pct}%` }}
      />
      <input
        type="range"
        min={0}
        max={100}
        value={pct}
        onChange={(e) => onChange(Number(e.target.value))}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}

function ColorSwatch({
  value,
  opacity = 100,
  onChange,
  onOpacityChange,
  lineStyle,
  onLineStyleChange,
  title,
  disabled,
  splitColor,
}: {
  value: string;
  opacity?: number;
  onChange: (val: string) => void;
  onOpacityChange?: (op: number) => void;
  lineStyle?: LineStyle;
  onLineStyleChange?: (st: LineStyle) => void;
  title: string;
  disabled?: boolean;
  splitColor?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const customRef = useRef<HTMLInputElement | null>(null);
  const hasLine = lineStyle !== undefined;

  useAnchoredPopup(open, () => setOpen(false), triggerRef, popupRef);

  const toggle = () => {
    if (disabled) return;
    if (!open && triggerRef.current) {
      setPos(computeFixedPos(triggerRef.current.getBoundingClientRect(), 256, 330));
    }
    setOpen((v) => !v);
  };

  const swatchBg = splitColor
    ? `linear-gradient(45deg, ${splitColor} 50%, ${value} 50%)`
    : opacity < 100
      ? `linear-gradient(${hexToRgba(value, opacity)}, ${hexToRgba(value, opacity)}), ${CHECKER_BG}`
      : value;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title={title}
        disabled={disabled}
        onClick={toggle}
        className={cn(
          'inline-flex h-[34px] shrink-0 items-center gap-2 rounded-[8px] border bg-white px-[4px] transition-colors',
          hasLine ? 'min-w-[76px] pr-2.5' : 'w-[34px] justify-center',
          open ? 'border-[#2962ff] ring-1 ring-[#2962ff]' : 'border-[#e0e3eb] hover:border-[#b2b5be]',
          disabled ? 'cursor-not-allowed bg-[#f0f3fa] opacity-60' : 'cursor-pointer',
        )}
      >
        <span
          className="block h-[24px] w-[24px] shrink-0 rounded-[4px] border border-black/10"
          style={{
            backgroundImage: splitColor || opacity < 100 ? swatchBg : undefined,
            backgroundColor: !splitColor && opacity >= 100 ? value : undefined,
            backgroundSize: opacity < 100 && !splitColor ? '100% 100%, 8px 8px, 8px 8px, 8px 8px, 8px 8px' : undefined,
            backgroundPosition: opacity < 100 && !splitColor ? '0 0, 0 0, 0 4px, 4px -4px, -4px 0' : undefined,
          }}
        />
        {hasLine && (
          <svg width="32" height="6" viewBox="0 0 32 6" className="shrink-0">
            <line
              x1="0"
              y1="3"
              x2="32"
              y2="3"
              stroke={disabled ? '#9598a1' : opacity < 40 ? '#9598a1' : value}
              strokeWidth="1.5"
              strokeDasharray={lineStyle === 'dashed' ? '4 3' : lineStyle === 'dotted' ? '1.5 3' : undefined}
            />
          </svg>
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popupRef}
            style={{ ...TV_TEXT_STYLE, left: pos.left, top: pos.top, boxShadow: '0 2px 12px rgba(0,0,0,0.12)' }}
            className="fixed z-[300] w-[256px] rounded-[8px] border border-[#e0e3eb] bg-white p-3 select-none"
          >
            <div className="grid grid-cols-10 gap-[5px]">
              {TV_PALETTE.map((hex) => {
                const selected = value.toLowerCase() === hex.toLowerCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={hex}
                    onClick={() => {
                      onChange(hex);
                      if (!onOpacityChange && !onLineStyleChange) setOpen(false);
                    }}
                    className={cn(
                      'h-[18px] w-[18px] rounded-[3px] border cursor-pointer transition-transform hover:scale-110',
                      hex === '#ffffff' ? 'border-[#e0e3eb]' : 'border-transparent',
                      selected && 'ring-[1.5px] ring-[#000000] ring-offset-[1.5px]',
                    )}
                    style={{ backgroundColor: hex }}
                  />
                );
              })}
            </div>

            <div className="my-2.5 border-t border-[#f0f0f0]" />

            <div className="flex items-center gap-2">
              <button
                type="button"
                title="Custom color"
                onClick={() => customRef.current?.click()}
                className="flex h-[26px] w-[26px] items-center justify-center rounded-[5px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M8 3v10M3 8h10" strokeLinecap="round" />
                </svg>
              </button>
              <input
                ref={customRef}
                type="color"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="sr-only"
              />
              {onLineStyleChange && (
                <div className="ml-auto flex items-center gap-1">
                  {(['solid', 'dashed', 'dotted'] as LineStyle[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      title={st}
                      onClick={() => onLineStyleChange(st)}
                      className={cn(
                        'flex h-[26px] w-[34px] items-center justify-center rounded-[5px] border cursor-pointer',
                        lineStyle === st ? 'border-[#1f1f1f] bg-[#f0f0f0]' : 'border-[#e0e3eb] hover:bg-[#f5f5f5]',
                      )}
                    >
                      <svg width="24" height="4" viewBox="0 0 24 4">
                        <line
                          x1="0"
                          y1="2"
                          x2="24"
                          y2="2"
                          stroke="#131722"
                          strokeWidth="1.5"
                          strokeDasharray={st === 'dashed' ? '4 2.5' : st === 'dotted' ? '1.5 2.5' : undefined}
                        />
                      </svg>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {onOpacityChange && (
              <div className="mt-2.5 space-y-1.5">
                <div className="text-[12px] text-[#787b86]">Opacity</div>
                <div className="flex items-center gap-2.5">
                  <div className="flex-1">
                    <OpacitySlider color={value} value={opacity} onChange={onOpacityChange} />
                  </div>
                  <span className="inline-flex h-[26px] w-[48px] items-center justify-center rounded-[6px] border border-[#e0e3eb] text-[12px] text-[#131722]">
                    {opacity}%
                  </span>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

function TvChk({
  label,
  sub,
  checked,
  onChange,
  info,
  indent,
}: {
  label: string;
  sub?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  info?: 'i' | '?';
  indent?: boolean;
}) {
  return (
    <div className={cn(indent && 'pl-7')}>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className="group flex items-center gap-2.5 text-left text-[14px] font-normal text-[#000000] cursor-pointer outline-none"
      >
        <span
          className={cn(
            'flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors group-focus-visible:ring-2 group-focus-visible:ring-[#2962ff] group-focus-visible:ring-offset-1',
            checked ? 'border-[#1f1f1f] bg-[#1f1f1f] text-white' : 'border-[#b2b5be] bg-white',
          )}
        >
          {checked && (
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2.5 6.2 5 8.5l4.5-5" />
            </svg>
          )}
        </span>
        <span>{label}</span>
        {info && (
          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#b2b5be]/70 text-[10px] font-bold text-white">
            {info}
          </span>
        )}
      </button>
      {sub && <p className="mt-1 pl-[28px] text-[12px] leading-[17px] text-[#787b86]">{sub}</p>}
    </div>
  );
}

interface SelectOption {
  value: string;
  label: string;
}

function TvDropdown({
  value,
  options,
  onChange,
  className,
  disabled,
  menuMinWidth,
  maxHeight = 280,
}: {
  value: string;
  options: readonly (string | SelectOption)[];
  onChange: (v: string) => void;
  className?: string;
  disabled?: boolean;
  menuMinWidth?: number;
  maxHeight?: number;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0, width: 180 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);

  useAnchoredPopup(open, () => setOpen(false), triggerRef, popupRef);

  const normalized: SelectOption[] = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  const current = normalized.find((o) => o.value === value) ?? normalized[0];

  const toggle = () => {
    if (disabled) return;
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const w = Math.max(rect.width, menuMinWidth ?? 0);
      const p = computeFixedPos(rect, w, maxHeight);
      setPos({ left: p.left, top: p.top, width: w });
    }
    setOpen((v) => !v);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={toggle}
        style={TV_TEXT_STYLE}
        className={cn(
          'flex h-[34px] items-center justify-between gap-2 rounded-[8px] border bg-white px-3 text-[13.5px] font-normal text-[#131722] outline-none transition-colors',
          open ? 'border-[#1f1f1f]' : 'border-[#e0e3eb] hover:border-[#b2b5be]',
          disabled ? 'cursor-not-allowed bg-[#f0f3fa] text-[#9598a1]' : 'cursor-pointer',
          className,
        )}
      >
        <span className="truncate">{current?.label ?? value}</span>
        <svg
          width="11"
          height="11"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          className={cn('shrink-0 text-[#434651] transition-transform', open && 'rotate-180')}
        >
          <path d="M2.5 4.5 6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popupRef}
            style={{
              ...TV_TEXT_STYLE,
              left: pos.left,
              top: pos.top,
              minWidth: pos.width,
              maxHeight,
              boxShadow: '0 2px 12px rgba(0,0,0,0.10)',
            }}
            className="fixed z-[300] overflow-y-auto rounded-[8px] border border-[#e0e3eb] bg-white p-1.5"
          >
            {normalized.map((opt) => {
              const active = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center rounded-[6px] px-2.5 py-[7px] text-left text-[13.5px] font-normal transition-colors cursor-pointer',
                    active ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div className="text-[11px] font-normal uppercase tracking-[0.04em] text-[#707070]">{children}</div>;
}

function InfoBadge({ label }: { label: '?' | 'i' }) {
  return (
    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#b2b5be]/70 text-[10px] font-bold text-white">
      {label}
    </span>
  );
}

export interface TvSettingsModalProps {
  open: boolean;
  onClose: () => void;
  getWorkspace: () => VelaWorkspace | null;
  getChart: () => Vela | null;
}

export default function TvSettingsModal({ open, onClose, getWorkspace, getChart }: TvSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<TabName>('Symbol');
  // Symbol
  const [colorPrevClose, setColorPrevClose] = useState(false);
  const [bodyVisible, setBodyVisible] = useState(true);
  const [borderVisible, setBorderVisible] = useState(true);
  const [wickVisible, setWickVisible] = useState(true);
  const [upColor, setUpColor] = useState('#089981');
  const [downColor, setDownColor] = useState('#f23645');
  const [borderUpColor, setBorderUpColor] = useState('#089981');
  const [borderDownColor, setBorderDownColor] = useState('#f23645');
  const [wickUpColor, setWickUpColor] = useState('#089981');
  const [wickDownColor, setWickDownColor] = useState('#f23645');
  const [precision, setPrecision] = useState('Default');
  const [timezone, setTimezone] = useState('Asia/Kolkata');

  // Status line
  const [sl, setSl] = useState({
    logo: true,
    title: true,
    titleMode: 'Name',
    chartValues: true,
    barChange: true,
    volume: false,
    lastDayChange: false,
    buySell: true,
    indTitles: true,
    indInputs: true,
    indValues: true,
    bg: true,
    bgOpacity: 50,
  });

  // Scales and lines
  const [priceLine, setPriceLine] = useState(true);
  const [logScale, setLogScale] = useState(false);
  const [sc, setSc] = useState({
    currencyUnit: 'Always visible',
    scaleModes: 'Visible on mouse over',
    lockRatio: false,
    lockRatioVal: '0.0000089',
    placement: 'Auto',
    noOverlap: true,
    plusBtn: true,
    countdown: true,
    symbolMode: 'Value, line',
    symbolScale: 'Value according to scale',
    symbolColor: '#089981',
    symbolSplit: '#f23645',
    symbolStyle: 'solid' as LineStyle,
    prevClose: 'Hidden',
    prevCloseColor: '#9598a1',
    prevCloseStyle: 'solid' as LineStyle,
    indFin: 'Value',
    highLow: 'Hidden',
    highLowColor: '#089981',
    highLowSplit: '#f23645',
    highLowStyle: 'solid' as LineStyle,
    bidAsk: 'Hidden',
    bidColor: '#2962ff',
    askColor: '#f23645',
    dayOfWeek: true,
    dateFmt: "Mon 29 Sep '97",
    timeFmt: '24-hours',
    saveLeftEdge: false,
  });

  // Canvas
  const [cv, setCv] = useState({
    bgType: 'Solid',
    bgColor: '#ffffff',
    vertGrid: true,
    vertGridColor: '#9598a1',
    vertGridOpacity: 20,
    vertGridStyle: 'dotted' as LineStyle,
    horizGrid: true,
    horizGridColor: '#9598a1',
    horizGridOpacity: 20,
    horizGridStyle: 'dotted' as LineStyle,
    cursorColor: '#9598a1',
    cursorOpacity: 100,
    cursorStyle: 'dashed' as LineStyle,
    watermark: 'Replay mode',
    watermarkColor: '#9598a1',
    watermarkOpacity: 15,
    textColor: '#000000',
    textSize: '12',
    scaleLinesColor: '#9598a1',
    scaleLinesOpacity: 25,
    navButtons: 'Visible on mouse over',
    paneButtons: 'Visible on mouse over',
    marginTop: '10',
    marginBottom: '8',
    marginRight: '10',
  });

  // Trading
  const [tr, setTr] = useState({
    buySell: true,
    oneClick: false,
    multiExit: false,
    switchLimitStop: false,
    execSound: false,
    execVolume: 50,
    execTone: 'Alarm Clock',
    onlyRejects: false,
    posAndOrders: true,
    reverseBtn: true,
    controlsVis: 'Visible on mouse over',
    projectMarket: true,
    pnlValue: true,
    pnlPos: true,
    pnlPosMode: 'Money',
    pnlBrackets: true,
    pnlBracketsMode: 'Money',
    execMarks: true,
    execLabels: false,
    extendedLines: true,
    alignment: 'Right',
    inSnapshots: false,
  });

  // Alerts
  const [al, setAl] = useState({
    alertLines: true,
    alertLineColor: '#089981',
    alertLineSplit: '#f23645',
    onlyActive: true,
    volume: 50,
    autoHideToasts: true,
  });

  // Events
  const [ev, setEv] = useState({
    ideas: false,
    ideasMode: 'All ideas',
    sessionBreaks: false,
    sessionColor: '#2962ff',
    sessionOpacity: 60,
    sessionStyle: 'dashed' as LineStyle,
    economic: true,
    onlyFuture: true,
    eventBreaks: false,
    eventColor: '#9598a1',
    eventOpacity: 100,
    eventStyle: 'dashed' as LineStyle,
    latestNews: true,
    newsNotif: false,
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SETTINGS_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as Partial<{
        precision: string;
        colorPrevClose: boolean;
        sl: typeof sl;
        sc: typeof sc;
        cv: typeof cv;
        tr: typeof tr;
        al: typeof al;
        ev: typeof ev;
      }>;
      if (d.precision) setPrecision(d.precision);
      if (typeof d.colorPrevClose === 'boolean') setColorPrevClose(d.colorPrevClose);
      if (d.sl) setSl((p) => ({ ...p, ...d.sl }));
      if (d.sc) setSc((p) => ({ ...p, ...d.sc }));
      if (d.cv) setCv((p) => ({ ...p, ...d.cv }));
      if (d.tr) setTr((p) => ({ ...p, ...d.tr }));
      if (d.al) setAl((p) => ({ ...p, ...d.al }));
      if (d.ev) setEv((p) => ({ ...p, ...d.ev }));
    } catch { /* ignore */ }
  }, []);

  if (!open) return null;

  const applySettings = () => {
    const ws = getWorkspace();
    const ch = getChart();
    if (ws) {
      try { ws.setTimezone(timezone); } catch { /* ignore */ }
    }
    if (ch) {
      try {
        ch.renderer.set({
          upColor,
          downColor,
          currentPriceLine: priceLine,
          logScale,
          countdown: sc.countdown,
        });
        const r = ch.renderer as unknown as {
          applyConfig?: (cfg: Record<string, unknown>) => void;
          setConfig?: (cfg: Record<string, unknown>) => void;
        };
        const candleCfg = {
          bodyVisible,
          borderVisible,
          borderUpColor,
          borderDownColor,
          wickVisible,
          wickUpColor,
          wickDownColor,
        };
        r.applyConfig?.({ candle: candleCfg, candles: candleCfg });
        r.setConfig?.({ candle: candleCfg, candles: candleCfg });
      } catch { /* ignore */ }
    }
    try {
      const payload = { precision, colorPrevClose, sl, sc, cv, tr, al, ev };
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(payload));
      window.dispatchEvent(new CustomEvent('tv-settings-updated', { detail: payload }));
    } catch { /* ignore */ }
    onClose();
  };

  const resetDefaults = () => {
    setColorPrevClose(false);
    setBodyVisible(true);
    setBorderVisible(true);
    setWickVisible(true);
    setUpColor('#089981');
    setDownColor('#f23645');
    setBorderUpColor('#089981');
    setBorderDownColor('#f23645');
    setWickUpColor('#089981');
    setWickDownColor('#f23645');
    setPrecision('Default');
    setTimezone('Asia/Kolkata');
    setPriceLine(true);
    setLogScale(false);
    try { window.localStorage.removeItem(SETTINGS_KEY); } catch { /* ignore */ }
  };

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-transparent"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-label="Chart settings"
        style={{
          width: '750px',
          maxWidth: '94vw',
          height: '562px',
          maxHeight: '90vh',
          borderRadius: '20px',
          boxShadow: 'rgba(0, 0, 0, 0) 0px 0px 0px 1px inset, rgb(219, 219, 219) 0px 0px 2px 0px, rgb(235, 235, 235) 0px 3px 9px 0px',
          ...TV_TEXT_STYLE,
        }}
        className="flex flex-col bg-white text-[#131722] overflow-hidden select-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <h2 style={{ ...TV_TEXT_STYLE, fontWeight: 600 }} className="text-[20px] font-semibold leading-[28px] text-[#000000]">
            Settings
          </h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14" width="18" height="18">
              <path stroke="currentColor" strokeWidth="1.2" d="m1.5 1.5 11 11m0-11-11 11" vectorEffect="non-scaling-stroke" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-1 min-h-0 px-4 pb-2">
          <nav role="tablist" aria-orientation="vertical" className="tv-thin-scroll w-[206px] shrink-0 space-y-0.5 overflow-y-auto">
            {TABS.map((tab) => {
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    'flex h-[40px] w-full items-center gap-2 rounded-[8px] pl-[12px] pr-[16px] text-[14px] text-[#000000] transition-colors cursor-pointer text-left',
                    active ? 'bg-[#f2f2f2] font-semibold' : 'font-normal hover:bg-[#f5f5f5]',
                  )}
                >
                  <span
                    className="flex h-[28px] w-[28px] shrink-0 items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
                    dangerouslySetInnerHTML={{ __html: TV_SETTINGS_TAB_ICONS[tab] || '' }}
                  />
                  <span style={TV_TEXT_STYLE}>{tab}</span>
                </button>
              );
            })}
          </nav>

          <div className="tv-thin-scroll flex-1 overflow-y-auto px-6 py-2 space-y-5">
            {activeTab === 'Symbol' && (
              <>
                <div className="space-y-4">
                  <SectionTitle>Candles</SectionTitle>
                  <TvChk label="Color bars based on previous close" checked={colorPrevClose} onChange={setColorPrevClose} />
                  <div className="grid grid-cols-[110px_auto] items-center gap-3">
                    <TvChk label="Body" checked={bodyVisible} onChange={setBodyVisible} />
                    <div className="flex items-center gap-2.5">
                      <ColorSwatch value={upColor} onChange={setUpColor} title="Bullish Body" />
                      <ColorSwatch value={downColor} onChange={setDownColor} title="Bearish Body" />
                    </div>
                  </div>
                  <div className="grid grid-cols-[110px_auto] items-center gap-3">
                    <TvChk label="Borders" checked={borderVisible} onChange={setBorderVisible} />
                    <div className="flex items-center gap-2.5">
                      <ColorSwatch value={borderUpColor} onChange={setBorderUpColor} title="Bullish Border" />
                      <ColorSwatch value={borderDownColor} onChange={setBorderDownColor} title="Bearish Border" />
                    </div>
                  </div>
                  <div className="grid grid-cols-[110px_auto] items-center gap-3">
                    <TvChk label="Wick" checked={wickVisible} onChange={setWickVisible} />
                    <div className="flex items-center gap-2.5">
                      <ColorSwatch value={wickUpColor} onChange={setWickUpColor} title="Bullish Wick" />
                      <ColorSwatch value={wickDownColor} onChange={setWickDownColor} title="Bearish Wick" />
                    </div>
                  </div>
                </div>
                <div className="space-y-4 pt-3 border-t border-[#f0f0f0]">
                  <SectionTitle>Data modification</SectionTitle>
                  <div className="grid grid-cols-[110px_1fr] items-center gap-3 max-w-[360px]">
                    <span className="text-[14px]">Precision</span>
                    <TvDropdown value={precision} options={PRECISIONS} onChange={setPrecision} className="w-[156px]" />
                  </div>
                  <div className="grid grid-cols-[110px_1fr] items-center gap-3 max-w-[360px]">
                    <span className="text-[14px]">Timezone</span>
                    <TvDropdown
                      value={timezone}
                      options={TIMEZONES.map((tz) => ({ value: tz.id, label: tz.label }))}
                      onChange={setTimezone}
                      className="w-[156px]"
                      menuMinWidth={240}
                      maxHeight={300}
                    />
                  </div>
                </div>
              </>
            )}

            {activeTab === 'Status line' && (
              <>
                <div className="space-y-3.5">
                  <SectionTitle>Instrument</SectionTitle>
                  <TvChk label="Logo" checked={sl.logo} onChange={(v) => setSl((p) => ({ ...p, logo: v }))} />
                  <div className="grid grid-cols-[120px_auto] items-center gap-3">
                    <TvChk label="Title" checked={sl.title} onChange={(v) => setSl((p) => ({ ...p, title: v }))} />
                    <TvDropdown value={sl.titleMode} options={['Name', 'Ticker', 'Description']} onChange={(v) => setSl((p) => ({ ...p, titleMode: v }))} className="w-[150px]" />
                  </div>
                  <TvChk label="Chart values" checked={sl.chartValues} onChange={(v) => setSl((p) => ({ ...p, chartValues: v }))} />
                  <TvChk label="Bar change values" checked={sl.barChange} onChange={(v) => setSl((p) => ({ ...p, barChange: v }))} />
                  <TvChk label="Volume" checked={sl.volume} onChange={(v) => setSl((p) => ({ ...p, volume: v }))} />
                  <TvChk label="Last day change values" checked={sl.lastDayChange} onChange={(v) => setSl((p) => ({ ...p, lastDayChange: v }))} />
                  <TvChk label="Buy/sell buttons" sub="Displays buy and sell buttons directly on the chart" checked={sl.buySell} onChange={(v) => setSl((p) => ({ ...p, buySell: v }))} />
                </div>
                <div className="space-y-3.5 pt-3 border-t border-[#f0f0f0]">
                  <SectionTitle>Indicators</SectionTitle>
                  <TvChk label="Titles" checked={sl.indTitles} onChange={(v) => setSl((p) => ({ ...p, indTitles: v }))} />
                  <TvChk indent label="Inputs" checked={sl.indInputs} onChange={(v) => setSl((p) => ({ ...p, indInputs: v }))} />
                  <TvChk label="Values" checked={sl.indValues} onChange={(v) => setSl((p) => ({ ...p, indValues: v }))} />
                  <div className="grid grid-cols-[140px_160px] items-center gap-3">
                    <TvChk label="Background" checked={sl.bg} onChange={(v) => setSl((p) => ({ ...p, bg: v }))} />
                    <div className={cn(!sl.bg && 'opacity-40 pointer-events-none')}>
                      <OpacitySlider
                        color="#2962ff"
                        value={sl.bgOpacity}
                        onChange={(v) => setSl((p) => ({ ...p, bgOpacity: v }))}
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {activeTab === 'Scales and lines' && (
              <>
                <div className="space-y-3.5">
                  <SectionTitle>Price scale</SectionTitle>
                  <div className="grid grid-cols-[190px_1fr] items-center gap-3">
                    <span className="text-[14px]">Currency and Unit</span>
                    <TvDropdown value={sc.currencyUnit} options={['Visible on mouse over', 'Always visible', 'Always invisible']} onChange={(v) => setSc((p) => ({ ...p, currencyUnit: v }))} className="w-[196px]" />
                  </div>
                  <div className="grid grid-cols-[190px_1fr] items-center gap-3">
                    <span className="text-[14px]">Scale modes (A and L)</span>
                    <TvDropdown value={sc.scaleModes} options={['Visible on mouse over', 'Always visible', 'Always invisible']} onChange={(v) => setSc((p) => ({ ...p, scaleModes: v }))} className="w-[196px]" />
                  </div>
                  <TvChk label="Logarithmic scale" checked={logScale} onChange={setLogScale} />
                  <div className="grid grid-cols-[190px_1fr] items-center gap-3">
                    <TvChk label="Lock price to bar ratio" checked={sc.lockRatio} onChange={(v) => setSc((p) => ({ ...p, lockRatio: v }))} />
                    <input
                      type="text"
                      disabled={!sc.lockRatio}
                      value={sc.lockRatioVal}
                      onChange={(e) => setSc((p) => ({ ...p, lockRatioVal: e.target.value }))}
                      className="h-[34px] w-[140px] rounded-[8px] border border-[#e0e3eb] px-3 text-[13.5px] outline-none disabled:bg-[#f0f3fa] disabled:text-[#787b86]"
                    />
                  </div>
                  <div className="grid grid-cols-[190px_1fr] items-center gap-3">
                    <span className="text-[14px]">Scales placement</span>
                    <TvDropdown value={sc.placement} options={['Auto', 'Left', 'Right']} onChange={(v) => setSc((p) => ({ ...p, placement: v }))} className="w-[196px]" />
                  </div>
                </div>
                <div className="space-y-3.5 pt-3 border-t border-[#f0f0f0]">
                  <SectionTitle>Price labels &amp; lines</SectionTitle>
                  <TvChk label="No overlapping labels" checked={sc.noOverlap} onChange={(v) => setSc((p) => ({ ...p, noOverlap: v }))} />
                  <TvChk label="Plus button" info="?" checked={sc.plusBtn} onChange={(v) => setSc((p) => ({ ...p, plusBtn: v }))} />
                  <TvChk label="Countdown to bar close" checked={sc.countdown} onChange={(v) => setSc((p) => ({ ...p, countdown: v }))} />
                  <TvChk label="Current price line" checked={priceLine} onChange={setPriceLine} />

                  <div className="grid grid-cols-[190px_auto] items-start gap-3">
                    <span className="pt-1.5 text-[14px]">Symbol</span>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <TvDropdown value={sc.symbolMode} options={['Value, line', 'Value', 'Line', 'Hidden']} onChange={(v) => setSc((p) => ({ ...p, symbolMode: v }))} className="w-[165px]" />
                        <ColorSwatch
                          value={sc.symbolColor}
                          splitColor={sc.symbolSplit}
                          lineStyle={sc.symbolStyle}
                          onChange={(v) => setSc((p) => ({ ...p, symbolColor: v }))}
                          onLineStyleChange={(st) => setSc((p) => ({ ...p, symbolStyle: st }))}
                          disabled={sc.symbolMode === 'Hidden'}
                          title="Symbol price line"
                        />
                      </div>
                      <TvDropdown
                        value={sc.symbolScale}
                        options={['Value according to scale', 'Price', 'Percentage', 'Indexed to 100']}
                        onChange={(v) => setSc((p) => ({ ...p, symbolScale: v }))}
                        className="w-[165px]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Previous day close</span>
                    <div className="flex items-center gap-2">
                      <TvDropdown value={sc.prevClose} options={['Hidden', 'Value, line', 'Value']} onChange={(v) => setSc((p) => ({ ...p, prevClose: v }))} className="w-[165px]" />
                      <ColorSwatch
                        value={sc.prevCloseColor}
                        lineStyle={sc.prevCloseStyle}
                        onChange={(v) => setSc((p) => ({ ...p, prevCloseColor: v }))}
                        onLineStyleChange={(st) => setSc((p) => ({ ...p, prevCloseStyle: st }))}
                        disabled={sc.prevClose === 'Hidden'}
                        title="Previous day close"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Indicators and financials</span>
                    <TvDropdown value={sc.indFin} options={['Value', 'Name and value', 'Hidden']} onChange={(v) => setSc((p) => ({ ...p, indFin: v }))} className="w-[165px]" />
                  </div>

                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">High and low</span>
                    <div className="flex items-center gap-2">
                      <TvDropdown value={sc.highLow} options={['Hidden', 'Value, line', 'Value']} onChange={(v) => setSc((p) => ({ ...p, highLow: v }))} className="w-[165px]" />
                      <ColorSwatch
                        value={sc.highLowColor}
                        splitColor={sc.highLowSplit}
                        lineStyle={sc.highLowStyle}
                        onChange={(v) => setSc((p) => ({ ...p, highLowColor: v }))}
                        onLineStyleChange={(st) => setSc((p) => ({ ...p, highLowStyle: st }))}
                        disabled={sc.highLow === 'Hidden'}
                        title="High and low"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Bid and ask</span>
                    <div className="flex items-center gap-2">
                      <TvDropdown value={sc.bidAsk} options={['Hidden', 'Value, line', 'Value']} onChange={(v) => setSc((p) => ({ ...p, bidAsk: v }))} className="w-[165px]" />
                      <ColorSwatch value={sc.bidColor} onChange={(v) => setSc((p) => ({ ...p, bidColor: v }))} disabled={sc.bidAsk === 'Hidden'} title="Bid" />
                      <ColorSwatch value={sc.askColor} onChange={(v) => setSc((p) => ({ ...p, askColor: v }))} disabled={sc.bidAsk === 'Hidden'} title="Ask" />
                    </div>
                  </div>
                </div>
                <div className="space-y-3.5 pt-3 border-t border-[#f0f0f0]">
                  <SectionTitle>Time scale</SectionTitle>
                  <TvChk label="Day of week on labels" checked={sc.dayOfWeek} onChange={(v) => setSc((p) => ({ ...p, dayOfWeek: v }))} />
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Date format</span>
                    <TvDropdown value={sc.dateFmt} options={["Mon 29 Sep '97", '29 Sep 97', '1997-09-29']} onChange={(v) => setSc((p) => ({ ...p, dateFmt: v }))} className="w-[165px]" />
                  </div>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Time hours format</span>
                    <TvDropdown value={sc.timeFmt} options={['24-hours', '12-hours']} onChange={(v) => setSc((p) => ({ ...p, timeFmt: v }))} className="w-[120px]" />
                  </div>
                  <TvChk label="Save chart left edge position when changing interval" checked={sc.saveLeftEdge} onChange={(v) => setSc((p) => ({ ...p, saveLeftEdge: v }))} />
                </div>
              </>
            )}

            {activeTab === 'Canvas' && (
              <>
                <div className="space-y-3.5">
                  <SectionTitle>Chart basic styles</SectionTitle>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Background</span>
                    <div className="flex items-center gap-2">
                      <TvDropdown value={cv.bgType} options={['Solid', 'Gradient']} onChange={(v) => setCv((p) => ({ ...p, bgType: v }))} className="w-[150px]" />
                      <ColorSwatch value={cv.bgColor} onChange={(v) => setCv((p) => ({ ...p, bgColor: v }))} title="Background" />
                    </div>
                  </div>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <TvChk label="Vertical grid lines" checked={cv.vertGrid} onChange={(v) => setCv((p) => ({ ...p, vertGrid: v }))} />
                    <ColorSwatch
                      value={cv.vertGridColor}
                      opacity={cv.vertGridOpacity}
                      lineStyle={cv.vertGridStyle}
                      onChange={(v) => setCv((p) => ({ ...p, vertGridColor: v }))}
                      onOpacityChange={(op) => setCv((p) => ({ ...p, vertGridOpacity: op }))}
                      onLineStyleChange={(st) => setCv((p) => ({ ...p, vertGridStyle: st }))}
                      disabled={!cv.vertGrid}
                      title="Vertical grid lines"
                    />
                  </div>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <TvChk label="Horizontal grid lines" checked={cv.horizGrid} onChange={(v) => setCv((p) => ({ ...p, horizGrid: v }))} />
                    <ColorSwatch
                      value={cv.horizGridColor}
                      opacity={cv.horizGridOpacity}
                      lineStyle={cv.horizGridStyle}
                      onChange={(v) => setCv((p) => ({ ...p, horizGridColor: v }))}
                      onOpacityChange={(op) => setCv((p) => ({ ...p, horizGridOpacity: op }))}
                      onLineStyleChange={(st) => setCv((p) => ({ ...p, horizGridStyle: st }))}
                      disabled={!cv.horizGrid}
                      title="Horizontal grid lines"
                    />
                  </div>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Cursor lines</span>
                    <ColorSwatch
                      value={cv.cursorColor}
                      opacity={cv.cursorOpacity}
                      lineStyle={cv.cursorStyle}
                      onChange={(v) => setCv((p) => ({ ...p, cursorColor: v }))}
                      onOpacityChange={(op) => setCv((p) => ({ ...p, cursorOpacity: op }))}
                      onLineStyleChange={(st) => setCv((p) => ({ ...p, cursorStyle: st }))}
                      title="Cursor lines"
                    />
                  </div>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Watermark</span>
                    <div className="flex items-center gap-2">
                      <TvDropdown value={cv.watermark} options={['Replay mode', 'Always visible', 'Hidden']} onChange={(v) => setCv((p) => ({ ...p, watermark: v }))} className="w-[175px]" />
                      <ColorSwatch
                        value={cv.watermarkColor}
                        opacity={cv.watermarkOpacity}
                        onChange={(v) => setCv((p) => ({ ...p, watermarkColor: v }))}
                        onOpacityChange={(op) => setCv((p) => ({ ...p, watermarkOpacity: op }))}
                        title="Watermark color"
                      />
                    </div>
                  </div>
                </div>
                <div className="space-y-3.5 pt-3 border-t border-[#f0f0f0]">
                  <SectionTitle>Scales</SectionTitle>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Text</span>
                    <div className="flex items-center gap-2">
                      <ColorSwatch value={cv.textColor} onChange={(v) => setCv((p) => ({ ...p, textColor: v }))} title="Scale text" />
                      <TvDropdown value={cv.textSize} options={['10', '11', '12', '14', '16']} onChange={(v) => setCv((p) => ({ ...p, textSize: v }))} className="w-[100px]" />
                    </div>
                  </div>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Lines</span>
                    <ColorSwatch
                      value={cv.scaleLinesColor}
                      opacity={cv.scaleLinesOpacity}
                      onChange={(v) => setCv((p) => ({ ...p, scaleLinesColor: v }))}
                      onOpacityChange={(op) => setCv((p) => ({ ...p, scaleLinesOpacity: op }))}
                      title="Scale lines"
                    />
                  </div>
                </div>
                <div className="space-y-3.5 pt-3 border-t border-[#f0f0f0]">
                  <SectionTitle>Buttons</SectionTitle>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Navigation</span>
                    <TvDropdown value={cv.navButtons} options={['Visible on mouse over', 'Always visible', 'Always invisible']} onChange={(v) => setCv((p) => ({ ...p, navButtons: v }))} className="w-[196px]" />
                  </div>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Pane</span>
                    <TvDropdown value={cv.paneButtons} options={['Visible on mouse over', 'Always visible', 'Always invisible']} onChange={(v) => setCv((p) => ({ ...p, paneButtons: v }))} className="w-[196px]" />
                  </div>
                </div>
                <div className="space-y-3 pt-3 border-t border-[#f0f0f0]">
                  <SectionTitle>Margins</SectionTitle>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Top</span>
                    <div className="flex items-center gap-2"><input type="number" value={cv.marginTop} onChange={(e) => setCv((p) => ({ ...p, marginTop: e.target.value }))} className="h-[34px] w-[100px] rounded-[8px] border border-[#e0e3eb] px-3 text-[13.5px] outline-none focus:border-[#1f1f1f]" /><span className="text-[13px] text-[#787b86]">%</span></div>
                  </div>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Bottom</span>
                    <div className="flex items-center gap-2"><input type="number" value={cv.marginBottom} onChange={(e) => setCv((p) => ({ ...p, marginBottom: e.target.value }))} className="h-[34px] w-[100px] rounded-[8px] border border-[#e0e3eb] px-3 text-[13.5px] outline-none focus:border-[#1f1f1f]" /><span className="text-[13px] text-[#787b86]">%</span></div>
                  </div>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Right</span>
                    <div className="flex items-center gap-2"><input type="number" value={cv.marginRight} onChange={(e) => setCv((p) => ({ ...p, marginRight: e.target.value }))} className="h-[34px] w-[100px] rounded-[8px] border border-[#e0e3eb] px-3 text-[13.5px] outline-none focus:border-[#1f1f1f]" /><span className="text-[13px] text-[#131722]">bars</span></div>
                  </div>
                </div>
              </>
            )}

            {activeTab === 'Trading' && (
              <>
                <div className="space-y-3.5">
                  <SectionTitle>General</SectionTitle>
                  <TvChk label="Buy/sell buttons" sub="Displays buy and sell buttons directly on the chart" checked={tr.buySell} onChange={(v) => setTr((p) => ({ ...p, buySell: v }))} />
                  <TvChk label="One-click trading" info="?" sub="Instantly place, edit, cancel orders, or close positions without confirmation" checked={tr.oneClick} onChange={(v) => setTr((p) => ({ ...p, oneClick: v }))} />
                  <TvChk label="Multiple exit levels" sub="Allows adding multiple take profit and stop loss levels directly on the chart" checked={tr.multiExit} onChange={(v) => setTr((p) => ({ ...p, multiExit: v }))} />
                  <TvChk label="Switch between limit and stop orders on drag" sub="Changes the order type based on where you drag it relative to the current price" checked={tr.switchLimitStop} onChange={(v) => setTr((p) => ({ ...p, switchLimitStop: v }))} />
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <TvChk label="Execution sound" checked={tr.execSound} onChange={(v) => setTr((p) => ({ ...p, execSound: v }))} />
                    <input type="range" min={0} max={100} disabled={!tr.execSound} value={tr.execVolume} onChange={(e) => setTr((p) => ({ ...p, execVolume: Number(e.target.value) }))} className="w-[150px] accent-[#1f1f1f] disabled:opacity-40" />
                  </div>
                  <div className="pl-[202px]">
                    <TvDropdown value={tr.execTone} options={['Alarm Clock', 'Beep', 'Chime', 'Fault']} onChange={(v) => setTr((p) => ({ ...p, execTone: v }))} className="w-[175px]" />
                  </div>
                  <TvChk label="Show only rejection notifications" checked={tr.onlyRejects} onChange={(v) => setTr((p) => ({ ...p, onlyRejects: v }))} />
                </div>
                <div className="space-y-3.5 pt-3 border-t border-[#f0f0f0]">
                  <SectionTitle>Appearance</SectionTitle>
                  <TvChk label="Positions and orders" info="i" checked={tr.posAndOrders} onChange={(v) => setTr((p) => ({ ...p, posAndOrders: v }))} />
                  <TvChk indent label="Reverse position button" sub="Adds the reverse button next to the open position on the chart" checked={tr.reverseBtn} onChange={(v) => setTr((p) => ({ ...p, reverseBtn: v }))} />
                  <div className="pl-7">
                    <div className="flex items-center gap-6">
                      <span className="text-[14px]">Trading controls</span>
                      <TvDropdown value={tr.controlsVis} options={['Visible on mouse over', 'Always visible', 'Always invisible']} onChange={(v) => setTr((p) => ({ ...p, controlsVis: v }))} className="w-[196px]" />
                    </div>
                    <p className="mt-1 text-[12px] text-[#787b86]">Sets visibility of elements for trade actions</p>
                  </div>
                  <TvChk label="Project order for market orders" sub="Shows a project order on the chart before sending a market order" checked={tr.projectMarket} onChange={(v) => setTr((p) => ({ ...p, projectMarket: v }))} />
                  <TvChk label="Profit and loss value" info="?" checked={tr.pnlValue} onChange={(v) => setTr((p) => ({ ...p, pnlValue: v }))} />
                  <div className="pl-7 grid grid-cols-[130px_auto] items-center gap-3"><TvChk label="Positions" checked={tr.pnlPos} onChange={(v) => setTr((p) => ({ ...p, pnlPos: v }))} /><TvDropdown value={tr.pnlPosMode} options={['Money', 'Ticks', 'Percent']} onChange={(v) => setTr((p) => ({ ...p, pnlPosMode: v }))} className="w-[120px]" /></div>
                  <div className="pl-7 grid grid-cols-[130px_auto] items-center gap-3"><TvChk label="Brackets" checked={tr.pnlBrackets} onChange={(v) => setTr((p) => ({ ...p, pnlBrackets: v }))} /><TvDropdown value={tr.pnlBracketsMode} options={['Money', 'Ticks', 'Percent']} onChange={(v) => setTr((p) => ({ ...p, pnlBracketsMode: v }))} className="w-[120px]" /></div>
                  <TvChk label="Execution marks" info="i" checked={tr.execMarks} onChange={(v) => setTr((p) => ({ ...p, execMarks: v }))} />
                  <TvChk indent label="Execution labels" checked={tr.execLabels} onChange={(v) => setTr((p) => ({ ...p, execLabels: v }))} />
                  <TvChk label="Extended price lines across the entire chart width" checked={tr.extendedLines} onChange={(v) => setTr((p) => ({ ...p, extendedLines: v }))} />
                  <div className="grid grid-cols-[210px_auto] items-center gap-3"><span className="text-[14px]">Order and position alignment</span><TvDropdown value={tr.alignment} options={['Right', 'Left', 'Center']} onChange={(v) => setTr((p) => ({ ...p, alignment: v }))} className="w-[110px]" /></div>
                  <TvChk label="Orders, executions, and positions in chart snapshots" sub="Shows your trades on the chart in snapshots" checked={tr.inSnapshots} onChange={(v) => setTr((p) => ({ ...p, inSnapshots: v }))} />
                </div>
              </>
            )}

            {activeTab === 'Alerts' && (
              <>
                <div className="space-y-3.5">
                  <SectionTitle>Chart line visibility</SectionTitle>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <TvChk label="Alert lines" checked={al.alertLines} onChange={(v) => setAl((p) => ({ ...p, alertLines: v }))} />
                    <ColorSwatch
                      value={al.alertLineColor}
                      splitColor={al.alertLineSplit}
                      onChange={(v) => setAl((p) => ({ ...p, alertLineColor: v }))}
                      disabled={!al.alertLines}
                      title="Alert lines"
                    />
                  </div>
                  <TvChk label="Only active alerts" checked={al.onlyActive} onChange={(v) => setAl((p) => ({ ...p, onlyActive: v }))} />
                </div>
                <div className="space-y-3.5 pt-3 border-t border-[#f0f0f0]">
                  <SectionTitle>Notifications</SectionTitle>
                  <div className="grid grid-cols-[190px_auto] items-center gap-3">
                    <span className="text-[14px]">Alert volume</span>
                    <input type="range" min={0} max={100} value={al.volume} onChange={(e) => setAl((p) => ({ ...p, volume: Number(e.target.value) }))} className="w-[150px] accent-[#1f1f1f]" />
                  </div>
                  <TvChk label="Automatically hide toasts" info="?" checked={al.autoHideToasts} onChange={(v) => setAl((p) => ({ ...p, autoHideToasts: v }))} />
                </div>
              </>
            )}

            {activeTab === 'Events' && (
              <div className="space-y-3.5">
                <SectionTitle>Events</SectionTitle>
                <div className="grid grid-cols-[160px_auto] items-center gap-3">
                  <TvChk label="Ideas" checked={ev.ideas} onChange={(v) => setEv((p) => ({ ...p, ideas: v }))} />
                  <div className="flex items-center gap-2">
                    <TvDropdown
                      value={ev.ideasMode}
                      options={['All ideas', 'Following']}
                      onChange={(v) => setEv((p) => ({ ...p, ideasMode: v }))}
                      disabled={!ev.ideas}
                      className="w-[116px]"
                    />
                    <InfoBadge label="?" />
                  </div>
                </div>
                <div className="grid grid-cols-[160px_auto] items-center gap-3">
                  <TvChk label="Session breaks" checked={ev.sessionBreaks} onChange={(v) => setEv((p) => ({ ...p, sessionBreaks: v }))} />
                  <ColorSwatch
                    value={ev.sessionColor}
                    opacity={ev.sessionOpacity}
                    lineStyle={ev.sessionStyle}
                    onChange={(v) => setEv((p) => ({ ...p, sessionColor: v }))}
                    onOpacityChange={(op) => setEv((p) => ({ ...p, sessionOpacity: op }))}
                    onLineStyleChange={(st) => setEv((p) => ({ ...p, sessionStyle: st }))}
                    disabled={!ev.sessionBreaks}
                    title="Session breaks"
                  />
                </div>
                <TvChk label="Economic events" checked={ev.economic} onChange={(v) => setEv((p) => ({ ...p, economic: v }))} />
                <TvChk indent label="Only future events" checked={ev.onlyFuture} onChange={(v) => setEv((p) => ({ ...p, onlyFuture: v }))} />
                <div className="grid grid-cols-[160px_auto] items-center gap-3">
                  <TvChk indent label="Events breaks" checked={ev.eventBreaks} onChange={(v) => setEv((p) => ({ ...p, eventBreaks: v }))} />
                  <ColorSwatch
                    value={ev.eventColor}
                    opacity={ev.eventOpacity}
                    lineStyle={ev.eventStyle}
                    onChange={(v) => setEv((p) => ({ ...p, eventColor: v }))}
                    onOpacityChange={(op) => setEv((p) => ({ ...p, eventOpacity: op }))}
                    onLineStyleChange={(st) => setEv((p) => ({ ...p, eventStyle: st }))}
                    disabled={!ev.eventBreaks}
                    title="Events breaks"
                  />
                </div>
                <TvChk label="Latest news" checked={ev.latestNews} onChange={(v) => setEv((p) => ({ ...p, latestNews: v }))} />
                <TvChk label="News notification" checked={ev.newsNotif} onChange={(v) => setEv((p) => ({ ...p, newsNotif: v }))} />
              </div>
            )}
          </div>
        </div>

        {/* Footer (exact TV spec: no borderTop, 16px 20px pad, crisp black Cancel outline, #222222 Ok) */}
        <div className="flex items-center justify-between px-[20px] py-[16px]">
          <button
            type="button"
            onClick={resetDefaults}
            className="flex h-[34px] items-center justify-center gap-1.5 rounded-[8px] border border-[#ebebeb] px-3 text-[14px] font-normal text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
          >
            <span>Template</span>
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M2.5 4.5L6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-[34px] rounded-[8px] border border-[#000000] bg-transparent px-[11px] text-[14px] font-normal text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={applySettings}
              className="h-[34px] rounded-[8px] border border-[#222222] bg-[#222222] px-[11px] text-[14px] font-normal text-white hover:bg-[#000000] cursor-pointer"
            >
              Ok
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
