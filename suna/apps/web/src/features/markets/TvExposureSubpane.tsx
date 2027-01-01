'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const TV_FONT: React.CSSProperties = {
  fontFamily: '"Trebuchet MS", Arial, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
};

// Verbatim SVGs extracted from signed-in TradingView console JSON
const TV_EYE_SVG = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18">
    <path fill="currentColor" fillRule="evenodd" d="M12 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-1 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" />
    <path fill="currentColor" d="M16.91 8.8C15.31 4.99 12.18 3 9 3 5.82 3 2.7 4.98 1.08 8.8L1 9l.08.2C2.7 13.02 5.82 15 9 15c3.18 0 6.3-1.97 7.91-5.8L17 9l-.09-.2ZM9 14c-2.69 0-5.42-1.63-6.91-5 1.49-3.37 4.22-5 6.9-5 2.7 0 5.43 1.63 6.92 5-1.5 3.37-4.23 5-6.91 5Z" />
  </svg>
);

const TV_EYE_OFF_18 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18">
    <path fill="currentColor" d="M3.7 15 15 3.7l-.7-.7L3 14.3l.7.7ZM9 3c1.09 0 2.17.23 3.19.7l-.77.76C10.64 4.16 9.82 4 9 4 6.31 4 3.58 5.63 2.08 9a9.35 9.35 0 0 0 1.93 2.87l-.7.7A10.44 10.44 0 0 1 1.08 9.2L1 9l.08-.2C2.69 4.99 5.82 3 9 3Z" />
    <path fill="currentColor" d="M9 6a3 3 0 0 1 .78.1l-.9.9A2 2 0 0 0 7 8.87l-.9.9A3 3 0 0 1 9 6ZM11.9 8.22l-.9.9A2 2 0 0 1 9.13 11l-.9.9a3 3 0 0 0 3.67-3.68Z" />
    <path fill="currentColor" d="M9 14c-.82 0-1.64-.15-2.43-.45l-.76.76c1.02.46 2.1.7 3.19.7 3.18 0 6.31-1.98 7.92-5.81L17 9l-.08-.2a10.44 10.44 0 0 0-2.23-3.37l-.7.7c.75.76 1.41 1.71 1.93 2.87-1.5 3.37-4.23 5-6.92 5Z" />
  </svg>
);

const TV_GEAR_18 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18">
    <path fill="currentColor" fillRule="evenodd" d="m3.1 9 2.28-5h7.24l2.28 5-2.28 5H5.38L3.1 9Zm1.63-6h8.54L16 9l-2.73 6H4.73L2 9l2.73-6Zm5.77 6a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm1 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z" />
  </svg>
);

const TV_REMOVE_18 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18">
    <path fill="currentColor" d="M7.5 4a.5.5 0 0 0-.5.5V5h4v-.5a.5.5 0 0 0-.5-.5h-3ZM12 5h3v1h-1.05l-.85 7.67A1.5 1.5 0 0 1 11.6 15H6.4a1.5 1.5 0 0 1-1.5-1.33L4.05 6H3V5h3v-.5C6 3.67 6.67 3 7.5 3h3c.83 0 1.5.67 1.5 1.5V5ZM5.06 6l.84 7.56a.5.5 0 0 0 .5.44h5.2a.5.5 0 0 0 .5-.44L12.94 6H5.06Z" />
  </svg>
);

const TV_MORE_18 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18">
    <path fill="currentColor" fillRule="evenodd" d="M3 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm0 1a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm6-1a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm0 1a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm7-2a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm1 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" />
  </svg>
);

const TV_ARROWS_18 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18">
    <path fill="currentColor" d="M15 12h-2.76v3h-1.5v-3H8l3.5-3zM7.24 6H10L6.5 9 3 6h2.74V3h1.5z" />
  </svg>
);

const TV_CHEVRON_18 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18">
    <path fill="currentColor" d="M9.84 9 6.62 5.33l.76-.66L11.16 9l-3.78 4.33-.76-.66L9.84 9Z" />
  </svg>
);

// Menu 28x28 verbatim SVGs from TradingView
const MENU_ALERT_28 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" className="shrink-0">
    <path fill="currentColor" d="m19.54 4.5 3.96 4.32-.74.68-3.96-4.32.74-.68ZM7.46 4.5 3.5 8.82l.74.68L8.2 5.18l-.74-.68ZM19.74 10.33A7.5 7.5 0 0 1 21 14.5v.5h1v-.5a8.5 8.5 0 1 0-8.5 8.5h.5v-1h-.5a7.5 7.5 0 1 1 6.24-11.67Z" />
    <path fill="currentColor" d="M13 9v5h-3v1h4V9h-1ZM19 20v-4h1v4h4v1h-4v4h-1v-4h-4v-1h4Z" />
  </svg>
);

const MENU_STAR_28 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none" className="shrink-0">
    <path fill="currentColor" fillRule="evenodd" d="m17.13 9.74 7.37.9-5.44 5.06L20.4 23 14 19.38 7.6 23l1.34-7.3-5.44-5.06 7.37-.9L14 3l3.13 6.74Zm5.11 1.63-4.26 3.97 1.04 5.74L14 18.24l-5.02 2.84 1.04-5.74-4.26-3.97 5.79-.7L14 5.37l2.45 5.3 5.8.7Z" />
  </svg>
);

const MENU_VISUAL_ORDER_28 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none" className="shrink-0">
    <path fill="currentColor" d="M25 17.225 14 24 3 17.357l.508-.867L14 22.873l10.498-6.51zM13.999 5c.172 0 .345.04.499.128l9.984 5.753a1 1 0 0 1-.015 1.741l-9.983 5.522a1 1 0 0 1-.968-.001l-9.984-5.545a1 1 0 0 1-.012-1.742l9.98-5.728A1 1 0 0 1 13.999 5m-9.981 6.724L14 17.269l9.982-5.522L14 5.994z" />
  </svg>
);

const MENU_MOVE_TO_28 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" className="shrink-0">
    <path fill="none" fillRule="evenodd" stroke="currentColor" strokeLinecap="square" d="M6.145 11.968L14 5.5l7.855 6.468a.3.3 0 0 1-.191.532H6.336a.3.3 0 0 1-.19.532zm0 4.064L14 22.5l7.855-6.468a.3.3 0 0 0-.191-.532H6.336a.3.3 0 0 0-.19.532z" />
  </svg>
);

const MENU_PIN_28 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" className="shrink-0">
    <g fill="none" fillRule="evenodd" transform="translate(4 5)">
      <path fill="currentColor" d="M3 1h1v13.5H3z" />
      <circle stroke="currentColor" cx="3.5" cy="16.5" r="2" />
      <path fill="currentColor" d="M5.5 16H18v1H5.5z" />
      <path stroke="currentColor" d="M0 4L3.5.5 7 4m8 9l3.5 3.5L15 20" />
    </g>
  </svg>
);

const MENU_HIDE_28 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" className="shrink-0">
    <path fill="currentColor" d="M18.15 7.02A9.05 9.05 0 0014 6c-3.45 0-6.08 2-7.8 3.92a18.18 18.18 0 00-2.64 3.84v.02h-.01L4 14l-.45-.21-.1.21.1.21L4 14l-.45.21.01.03a5.85 5.85 0 00.16.32c.11.2.28.51.5.87a18.18 18.18 0 002.4 3.12l.71-.71A17.18 17.18 0 014.56 14a10.05 10.05 0 01.52-.91c.41-.69 1.04-1.6 1.85-2.5C8.58 8.75 10.95 7 14 7a8 8 0 013.4.77l.75-.75zm-3.11 3.12a4 4 0 00-4.9 4.9l.86-.87V14a3 3 0 013.17-3l.87-.86zm1.96 3.7l.86-.88a4 4 0 01-4.9 4.9l.87-.86A3 3 0 0017 13.83zm-6.4 6.4A8 8 0 0014 21c3.05 0 5.42-1.76 7.07-3.58A17.18 17.18 0 0023.44 14a9.47 9.47 0 00-.52-.91 17.18 17.18 0 00-2.25-2.93l.7-.7a18.18 18.18 0 013.06 4.3l.02.02L24 14l.45.21-.01.03a7.03 7.03 0 01-.16.32c-.11.2-.28.51-.5.87-.44.72-1.1 1.69-1.97 2.65C20.08 20.01 17.45 22 14 22c-1.55 0-2.94-.4-4.15-1.02l.75-.75zM24 14l.45-.21.1.21-.1.21L24 14zM22.2 6.5L6.5 22.2l-.7-.7L21.5 5.8l.7.7z" />
  </svg>
);

const MENU_REMOVE_28 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" className="shrink-0">
    <path fill="currentColor" d="M18 7h5v1h-2.01l-1.33 14.64a1.5 1.5 0 0 1-1.5 1.36H9.84a1.5 1.5 0 0 1-1.49-1.36L7.01 8H5V7h5V6c0-1.1.9-2 2-2h4a2 2 0 0 1 2 2v1Zm-6-2a1 1 0 0 0-1 1v1h6V6a1 1 0 0 0-1-1h-4ZM8.02 8l1.32 14.54a.5.5 0 0 0 .5.46h8.33a.5.5 0 0 0 .5-.46L19.99 8H8.02Z" />
  </svg>
);

const MENU_SETTINGS_28 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="currentColor" className="shrink-0">
    <path fillRule="evenodd" d="M18 14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
    <path fillRule="evenodd" d="M8.5 5h11l5 9-5 9h-11l-5-9 5-9Zm-3.86 9L9.1 6h9.82l4.45 8-4.45 8H9.1l-4.45-8Z" />
  </svg>
);

// Pane controls 15x15 verbatim SVGs
const PANE_UP_15 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 15 15" width="15" height="15">
    <path fill="currentColor" d="M11.83 6.12l-.66.76L8 4.1V12H7V4.1L3.83 6.88l-.66-.76L7.5 2.34l4.33 3.78z" />
  </svg>
);

const PANE_DELETE_15 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 15 15" width="15" height="15">
    <path fill="currentColor" d="M6.5 2a.5.5 0 0 0-.5.5V3h3v-.5a.5.5 0 0 0-.5-.5h-2ZM10 3h3v1h-1.05l-.86 8.65A1.5 1.5 0 0 1 9.59 14H5.4a1.5 1.5 0 0 1-1.49-1.35L3.05 4H2V3h3v-.5C5 1.67 5.67 1 6.5 1h2c.83 0 1.5.67 1.5 1.5V3ZM4.05 4l.86 8.55a.5.5 0 0 0 .5.45H9.6a.5.5 0 0 0 .5-.45L10.94 4h-6.9Z" />
  </svg>
);

const PANE_COLLAPSE_15 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 15 15" width="15" height="15" fill="none">
    <path stroke="currentColor" d="M11 2 7.5 5 4 2" />
    <path stroke="currentColor" d="M4 13l3.5-3 3.5 3" />
  </svg>
);

const PANE_EXPAND_15 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 15 15" width="15" height="15" fill="none">
    <path stroke="currentColor" d="m4 5 3.5-3L11 5" />
    <path stroke="currentColor" d="M11 10l-3.5 3L4 10" />
  </svg>
);

const PANE_MAXIMIZE_15 = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 15 15" width="15" height="15" fill="none">
    <path fill="currentColor" d="M4.5 12A1.5 1.5 0 0 1 3 10.5V9H2v1.5A2.5 2.5 0 0 0 4.5 13h6a2.5 2.5 0 0 0 2.5-2.5V9h-1v1.5c0 .83-.67 1.5-1.5 1.5h-6z" />
    <path fill="currentColor" d="M4.5 3C3.67 3 3 3.67 3 4.5V6H2V4.5A2.5 2.5 0 0 1 4.5 2h6A2.5 2.5 0 0 1 13 4.5V6h-1V4.5c0-.83-.67-1.5-1.5-1.5h-6z" />
  </svg>
);

export interface ExposureSubpanePayload {
  label: string;
  paramsText: string;
  points: Array<{ time: number; value: number }>;
  color: string;
  opacity: number;
  thickness: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  visible: boolean;
}

const DEFAULT_PAYLOAD: ExposureSubpanePayload = {
  label: 'BTC Donchian Ensemble',
  paramsText: '0.25 2 0.2',
  points: [],
  color: '#00897b',
  opacity: 100,
  thickness: 1.5,
  lineStyle: 'solid',
  visible: true,
};

export interface TvExposureSubpaneProps {
  getChart?: () => {
    getVisibleRange?: () => { from: number; to: number } | null;
    setVisibleRange?: (r: { from: number; to: number }) => void;
  } | null;
}

interface NativeMenuState {
  x: number;
  bottom: number;
  label: string;
  params: string;
  rowEl: HTMLElement | null;
}

export default function TvExposureSubpane({ getChart }: TvExposureSubpaneProps = {}) {
  const [data, setData] = useState<ExposureSubpanePayload>(DEFAULT_PAYLOAD);
  const [removed, setRemoved] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [nativeMenu, setNativeMenu] = useState<NativeMenuState | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [visRange, setVisRange] = useState<{ from: number; to: number } | null>(null);
  const dragPanRef = useRef<{ startX: number; from: number; to: number; width: number } | null>(null);

  // Intercept @luxalgo/vela's built-in subpane legend "..." button ([data-vela-ctl="move"])
  // so it opens the full TradingView context menu upward instead of Vela's "Move to main chart" popup.
  useEffect(() => {
    const onCaptureClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest?.('[data-vela-ctl="move"]') as HTMLElement | null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const r = btn.getBoundingClientRect();
      const rowEl = btn.closest('div[style*="pointer-events"]') as HTMLElement | null;
      const rawTitle = rowEl?.querySelector('span')?.textContent?.trim() || data.label;
      setNativeMenu((prev) =>
        prev
          ? null
          : {
              x: Math.max(8, Math.min(window.innerWidth - 368, r.left)),
              bottom: Math.max(8, window.innerHeight - r.top + 4),
              label: rawTitle,
              params: data.paramsText,
              rowEl,
            },
      );
    };
    window.addEventListener('click', onCaptureClick, true);
    return () => window.removeEventListener('click', onCaptureClick, true);
  }, [data.label, data.paramsText]);

  useEffect(() => {
    if (!moreOpen && !nativeMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setNativeMenu(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen, nativeMenu]);

  // Sync exposure sub-pane window with main Vela chart visible range
  useEffect(() => {
    if (!getChart) return;
    let lastFrom = NaN;
    let lastTo = NaN;
    const id = window.setInterval(() => {
      try {
        const vr = getChart()?.getVisibleRange?.();
        if (vr && Number.isFinite(vr.from) && Number.isFinite(vr.to) && vr.to > vr.from) {
          if (Math.abs(vr.from - lastFrom) > 100 || Math.abs(vr.to - lastTo) > 100) {
            lastFrom = vr.from;
            lastTo = vr.to;
            setVisRange({ from: vr.from, to: vr.to });
          }
        }
      } catch {
        /* ignore */
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [getChart]);

  useEffect(() => {
    const onExposure = (e: Event) => {
      const detail = (e as CustomEvent<ExposureSubpanePayload>).detail;
      if (detail && Array.isArray(detail.points)) {
        setData(detail);
        setHidden(!detail.visible);
      }
    };
    const onScripts = () => {
      try {
        const raw = window.localStorage.getItem('tv_my_scripts_v1');
        const list = raw ? (JSON.parse(raw) as Array<{ active?: boolean; code?: string }>) : [];
        const hasActive = Array.isArray(list) && list.some((s) => s.active !== false && s.code?.trim());
        if (!hasActive) setData((d) => ({ ...d, points: [] }));
      } catch {
        setData((d) => ({ ...d, points: [] }));
      }
    };
    window.addEventListener('tv-strategy-exposure', onExposure);
    window.addEventListener('tv-scripts-updated', onScripts);
    return () => {
      window.removeEventListener('tv-strategy-exposure', onExposure);
      window.removeEventListener('tv-scripts-updated', onScripts);
    };
  }, []);

  const pts = data.points;
  const visiblePts = useMemo(() => {
    if (!visRange || pts.length < 2) return pts;
    const sliced = pts.filter((p) => p.time >= visRange.from && p.time <= visRange.to);
    return sliced.length >= 2 ? sliced : pts;
  }, [pts, visRange]);

  const maxVal = useMemo(() => {
    const peak = visiblePts.reduce((m, p) => Math.max(m, p.value), 0);
    return Math.max(75, Math.ceil(peak / 25) * 25);
  }, [visiblePts]);

  const activeIdx = hoverIdx != null && hoverIdx >= 0 && hoverIdx < visiblePts.length ? hoverIdx : visiblePts.length - 1;
  const activeVal = visiblePts[activeIdx]?.value ?? 0;

  const polyline = useMemo(() => {
    if (visiblePts.length < 2) return '';
    const w = 1000;
    const h = 100;
    return visiblePts
      .map((p, i) => {
        const x = (i / Math.max(1, visiblePts.length - 1)) * w;
        const y = h - Math.max(0, Math.min(1, p.value / maxVal)) * h;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [visiblePts, maxVal]);

  const closeMenu = () => {
    setMoreOpen(false);
    setNativeMenu(null);
  };

  const clickNativeCtl = (selector: string) => {
    const el = nativeMenu?.rowEl?.querySelector(selector) as HTMLElement | null;
    if (el) el.click();
  };

  const menuTitle = nativeMenu?.label || data.label;
  const menuParams = (nativeMenu?.params || data.paramsText).trim().split(/\s+/).join(', ');

  // Shared TradingView More ("...") menu (rendered even when pts.length < 2 so Vela's native "..." always works!)
  const renderMoreMenu = (isFixed: boolean) => (
    <>
      <div className="fixed inset-0 z-[490]" onMouseDown={closeMenu} />
      <div
        style={{
          ...TV_FONT,
          ...(isFixed && nativeMenu
            ? {
                position: 'fixed' as const,
                left: nativeMenu.x,
                bottom: Math.min(nativeMenu.bottom, Math.max(8, window.innerHeight - 460)),
                zIndex: 500,
              }
            : undefined),
        }}
        className={cn(
          'min-w-[360px] max-w-[445px] rounded-[10px] border border-[#e0e3eb] bg-white py-[6px] shadow-[0_2px_12px_rgba(19,23,34,0.16)] text-[14px] font-normal text-[#000000]',
          !isFixed && 'absolute left-0 bottom-[26px] z-[500]',
        )}
      >
        <button
          type="button"
          onClick={() => {
            window.dispatchEvent(new CustomEvent('tv-open-alert-modal'));
            closeMenu();
          }}
          className="flex h-[32px] w-full items-center justify-between gap-4 px-3 hover:bg-[#f0f3fa] cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            {MENU_ALERT_28}
            <span className="truncate">Add alert on {menuTitle}{menuParams ? ` (${menuParams})` : ''}…</span>
          </span>
          <span className="shrink-0 text-[12px] text-[#787b86]">Alt + A</span>
        </button>

        <button
          type="button"
          onClick={closeMenu}
          className="flex h-[32px] w-full items-center gap-2 px-3 hover:bg-[#f0f3fa] cursor-pointer"
        >
          {MENU_STAR_28}
          <span>Add this indicator to favorites</span>
        </button>

        <div className="my-[6px] h-px bg-[#ebebeb]" />

        {([
          { label: 'Visual order', icon: MENU_VISUAL_ORDER_28 },
          { label: 'Visibility on intervals', icon: null },
          { label: 'Move to', icon: MENU_MOVE_TO_28 },
          { label: 'Pin to scale (now right)', icon: MENU_PIN_28 },
        ] as const).map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              if (item.label === 'Move to' && !nativeMenu) setCollapsed((v) => !v);
              closeMenu();
            }}
            className="flex h-[32px] w-full items-center justify-between px-3 hover:bg-[#f0f3fa] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {item.icon ?? <span className="inline-block w-[28px] shrink-0" />}
              <span>{item.label}</span>
            </span>
            <span className="text-[#787b86]">{TV_CHEVRON_18}</span>
          </button>
        ))}

        <div className="my-[6px] h-px bg-[#ebebeb]" />

        <button
          type="button"
          onClick={() => {
            if (nativeMenu?.rowEl) clickNativeCtl('[data-vela-ctl="source"]');
            else window.dispatchEvent(new CustomEvent('tv-open-pine-editor'));
            closeMenu();
          }}
          className="flex h-[32px] w-full items-center gap-2 px-3 hover:bg-[#f0f3fa] cursor-pointer"
        >
          <span className="inline-block w-[28px] shrink-0" />
          <span>Source code…</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMaximized(false);
            setCollapsed(false);
            setHidden(false);
            closeMenu();
          }}
          className="flex h-[32px] w-full items-center gap-2 px-3 hover:bg-[#f0f3fa] cursor-pointer"
        >
          <span className="inline-block w-[28px] shrink-0" />
          <span>Reset points…</span>
        </button>

        <div className="my-[6px] h-px bg-[#ebebeb]" />

        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(activeVal.toFixed(5));
            closeMenu();
          }}
          className="flex h-[32px] w-full items-center justify-between px-3 hover:bg-[#f0f3fa] cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <span className="inline-block w-[28px] shrink-0" />
            <span>Copy</span>
          </span>
          <span className="text-[12px] text-[#787b86]">Ctrl + C</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (nativeMenu?.rowEl) clickNativeCtl('[aria-label="Hide"], [aria-label="Show"]');
            else setHidden((v) => !v);
            closeMenu();
          }}
          className="flex h-[32px] w-full items-center gap-2 px-3 hover:bg-[#f0f3fa] cursor-pointer"
        >
          {MENU_HIDE_28}
          <span>{hidden ? 'Show' : 'Hide'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (nativeMenu?.rowEl) clickNativeCtl('[data-vela-ctl="remove"]');
            else setRemoved(true);
            closeMenu();
          }}
          className="flex h-[32px] w-full items-center justify-between px-3 hover:bg-[#f0f3fa] hover:text-[#f23645] cursor-pointer"
        >
          <span className="flex items-center gap-2">
            {MENU_REMOVE_28}
            <span>Remove</span>
          </span>
          <span className="text-[12px] text-[#787b86]">Del</span>
        </button>

        <div className="my-[6px] h-px bg-[#ebebeb]" />

        <button
          type="button"
          onClick={() => {
            window.dispatchEvent(new CustomEvent('tv-open-object-tree'));
            closeMenu();
          }}
          className="flex h-[32px] w-full items-center gap-2 px-3 hover:bg-[#f0f3fa] cursor-pointer"
        >
          <span className="inline-block w-[28px] shrink-0" />
          <span>Object tree</span>
        </button>

        <div className="my-[6px] h-px bg-[#ebebeb]" />

        <button
          type="button"
          onClick={() => {
            if (nativeMenu?.rowEl) clickNativeCtl('[data-vela-ctl="settings"]');
            else window.dispatchEvent(new CustomEvent('tv-open-strategy-settings'));
            closeMenu();
          }}
          className="flex h-[32px] w-full items-center gap-2 px-3 hover:bg-[#f0f3fa] cursor-pointer"
        >
          {MENU_SETTINGS_28}
          <span>Settings…</span>
        </button>
      </div>
    </>
  );

  // Even when custom exposure pane isn't active, keep the intercepted native Vela "..." menu mounted!
  if (removed || pts.length < 2) {
    return nativeMenu ? renderMoreMenu(true) : null;
  }

  const ticks = [maxVal, maxVal * 0.75, maxVal * 0.5, maxVal * 0.25, 0];
  const paneH = collapsed ? 32 : maximized ? 220 : 128;
  const dash = data.lineStyle === 'dashed' ? '6 4' : data.lineStyle === 'dotted' ? '2 3' : undefined;
  const safeOp = Number.isFinite(data.opacity) ? Math.max(0.05, Math.min(1, data.opacity / 100)) : 1;

  return (
    <div
      data-tv-exposure-subpane="1"
      style={{ ...TV_FONT, height: paneH }}
      className="group relative flex w-full shrink-0 flex-col border-t border-[#e0e3eb] bg-white select-none transition-[height] duration-150"
    >
      {/* Legend Row (exact TradingView JSON: 24px height, 13px/400, 28x24 action buttons) */}
      <div className="pointer-events-auto absolute left-[8px] top-[4px] z-20 flex h-[24px] items-center bg-white/50 pl-[1px] pr-[4px] text-[13px] font-normal text-[#000000]">
        <span className={cn('whitespace-nowrap', hidden ? 'text-[#b2b5be]' : 'text-[#000000]')}>{data.label}</span>
        <span className={cn('whitespace-nowrap border-l-[4px] border-transparent tabular-nums', hidden ? 'text-[#c7cad1]' : 'text-[#000000]')}>
          {data.paramsText}
        </span>

        {/* Active strategy arrows pill (40x18, rounded-[9px]) */}
        <span className="ml-[6px] inline-flex h-[18px] w-[40px] shrink-0 items-center justify-center rounded-[9px] bg-[#e3effd] text-[#2962ff]">
          {TV_ARROWS_18}
        </span>

        {!hidden && (
          <span className="ml-[8px] whitespace-nowrap tabular-nums" style={{ color: data.color }}>
            {activeVal.toFixed(5)}
          </span>
        )}

        {/* Action buttons: 28x24px, border-radius 0 (0 4px 4px 0 on More) */}
        <div className="ml-[4px] flex h-[24px] items-center">
          <button
            type="button"
            title={hidden ? 'Show' : 'Hide'}
            onClick={() => setHidden((v) => !v)}
            className={cn(
              'flex h-[24px] w-[28px] items-center justify-center text-[#000000] hover:bg-[#f0f3fa] cursor-pointer',
              hidden && 'bg-[#f0f0f0]',
            )}
          >
            {hidden ? TV_EYE_OFF_18 : TV_EYE_SVG}
          </button>

          <button
            type="button"
            title="Settings"
            onClick={() => window.dispatchEvent(new CustomEvent('tv-open-strategy-settings'))}
            className="flex h-[24px] w-[28px] items-center justify-center text-[#000000] hover:bg-[#f0f3fa] cursor-pointer"
          >
            {TV_GEAR_18}
          </button>

          <button
            type="button"
            title="Source code"
            onClick={() => window.dispatchEvent(new CustomEvent('tv-open-pine-editor'))}
            className="flex h-[24px] w-[28px] items-center justify-center text-[#000000] hover:bg-[#f0f3fa] cursor-pointer"
          >
            <svg width="15" height="15" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 4H5.5a1.5 1.5 0 0 0-1.5 1.5V7A1.5 1.5 0 0 1 2.5 8.5v1A1.5 1.5 0 0 1 4 11v1.5A1.5 1.5 0 0 0 5.5 14H7M11 4h1.5A1.5 1.5 0 0 1 14 5.5V7a1.5 1.5 0 0 0 1.5 1.5v1A1.5 1.5 0 0 0 14 11v1.5a1.5 1.5 0 0 1-1.5 1.5H11" />
            </svg>
          </button>

          <button
            type="button"
            title="Remove"
            onClick={() => setRemoved(true)}
            className="flex h-[24px] w-[28px] items-center justify-center text-[#000000] hover:bg-[#f0f3fa] hover:text-[#f23645] cursor-pointer"
          >
            {TV_REMOVE_18}
          </button>

          <div className="relative">
            <button
              type="button"
              title="More"
              onClick={() => setMoreOpen((v) => !v)}
              className="flex h-[24px] w-[28px] items-center justify-center rounded-r-[4px] text-[#000000] hover:bg-[#f0f3fa] cursor-pointer"
            >
              {TV_MORE_18}
            </button>
            {moreOpen && renderMoreMenu(false)}
          </div>
        </div>
      </div>

      {/* Right-side pane controls (exact TV 15x15 SVGs combined into one compact pill) */}
      <div className="pointer-events-auto absolute right-[76px] top-[4px] z-20 flex h-[24px] items-center overflow-hidden rounded-[6px] border border-[#e0e3eb] bg-white shadow-[0_1px_2px_rgba(19,23,34,0.04)] opacity-0 transition-opacity group-hover:opacity-100">
        <button
          type="button"
          title="Move pane up"
          onClick={() => {
            setMaximized((v) => !v);
            setCollapsed(false);
          }}
          className="flex h-[24px] w-[26px] items-center justify-center text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          {PANE_UP_15}
        </button>
        <button
          type="button"
          title="Remove pane"
          onClick={() => setRemoved(true)}
          className="flex h-[24px] w-[26px] items-center justify-center border-l border-[#f0f3fa] text-[#131722] hover:bg-[#f0f3fa] hover:text-[#f23645] cursor-pointer"
        >
          {PANE_DELETE_15}
        </button>
        <button
          type="button"
          title={collapsed ? 'Expand pane' : 'Collapse pane'}
          onClick={() => {
            setCollapsed((v) => !v);
            setMaximized(false);
          }}
          className="flex h-[24px] w-[26px] items-center justify-center border-l border-[#f0f3fa] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          {collapsed ? PANE_EXPAND_15 : PANE_COLLAPSE_15}
        </button>
        <button
          type="button"
          title={maximized ? 'Restore pane' : 'Maximize pane'}
          onClick={() => {
            setMaximized((v) => !v);
            setCollapsed(false);
          }}
          className="flex h-[24px] w-[26px] items-center justify-center border-l border-[#f0f3fa] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          {PANE_MAXIMIZE_15}
        </button>
      </div>

      {/* Chart + Right Price Scale */}
      {!collapsed && (
        <div className="flex min-h-0 flex-1">
          <div
            className="relative flex-1 min-w-0 cursor-crosshair"
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
              setHoverIdx(Math.round(ratio * Math.max(0, visiblePts.length - 1)));
              if (dragPanRef.current && getChart) {
                const { startX, from, to, width } = dragPanRef.current;
                const span = to - from;
                const shift = -((e.clientX - startX) / Math.max(1, width)) * span;
                const nextRange = { from: from + shift, to: to + shift };
                setVisRange(nextRange);
                getChart()?.setVisibleRange?.(nextRange);
              }
            }}
            onMouseDown={(e) => {
              if (!getChart) return;
              const vr = getChart()?.getVisibleRange?.();
              if (!vr) return;
              dragPanRef.current = { startX: e.clientX, from: vr.from, to: vr.to, width: e.currentTarget.getBoundingClientRect().width };
            }}
            onMouseUp={() => {
              dragPanRef.current = null;
            }}
            onMouseLeave={() => {
              setHoverIdx(null);
              dragPanRef.current = null;
            }}
            onWheel={(e) => {
              if (!getChart) return;
              const ch = getChart();
              const vr = ch?.getVisibleRange?.();
              if (!vr || !ch?.setVisibleRange) return;
              e.preventDefault();
              const span = vr.to - vr.from;
              if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
                const shift = (e.deltaX / 600) * span;
                const next = { from: vr.from + shift, to: vr.to + shift };
                setVisRange(next);
                ch.setVisibleRange(next);
              } else {
                const factor = e.deltaY > 0 ? 1.15 : 0.87;
                const nextSpan = Math.max(1000 * 60 * 30, span * factor);
                const next = { from: vr.to - nextSpan, to: vr.to };
                setVisRange(next);
                ch.setVisibleRange(next);
              }
            }}
          >
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between py-2">
              {ticks.map((tk) => (
                <div key={tk} className="w-full border-t border-dotted border-[#e0e3eb]" />
              ))}
            </div>
            {!hidden && (
              <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full py-2">
                <polyline
                  points={polyline}
                  fill="none"
                  stroke={data.color}
                  strokeWidth={data.thickness || 1.5}
                  strokeDasharray={dash}
                  strokeOpacity={safeOp}
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            )}
            {hoverIdx != null && (
              <div
                style={{ left: `${(hoverIdx / Math.max(1, visiblePts.length - 1)) * 100}%` }}
                className="pointer-events-none absolute inset-y-0 w-px border-l border-dashed border-[#9598a1]"
              />
            )}
          </div>

          <div className="relative flex w-[72px] shrink-0 flex-col justify-between border-l border-[#e0e3eb] py-1.5 pl-2 pr-1.5 text-[11px] text-[#131722] tabular-nums">
            {ticks.map((tk) => (
              <span key={tk}>{tk.toFixed(5)}</span>
            ))}
            {!hidden && (
              <span
                style={{
                  backgroundColor: data.color,
                  top: `${Math.max(8, Math.min(82, (1 - activeVal / maxVal) * 84 + 6))}%`,
                }}
                className="absolute left-1 right-1 -translate-y-1/2 rounded-[3px] px-1 py-0.5 text-center text-[11px] font-medium text-white tabular-nums"
              >
                {activeVal.toFixed(5)}
              </span>
            )}
          </div>
        </div>
      )}

      {nativeMenu && renderMoreMenu(true)}
    </div>
  );
}
