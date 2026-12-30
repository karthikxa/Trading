'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';

const TV_FONT: React.CSSProperties = {
  fontFamily: '"Trebuchet MS", Arial, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
};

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
  color: '#009688',
  opacity: 100,
  thickness: 1.5,
  lineStyle: 'solid',
  visible: true,
};

export default function TvExposureSubpane() {
  const [data, setData] = useState<ExposureSubpanePayload>(DEFAULT_PAYLOAD);
  const [removed, setRemoved] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const onExposure = (e: Event) => {
      const detail = (e as CustomEvent<ExposureSubpanePayload>).detail;
      if (detail && Array.isArray(detail.points)) {
        setData(detail);
        setHidden(!detail.visible);
      }
    };
    window.addEventListener('tv-strategy-exposure', onExposure);
    return () => window.removeEventListener('tv-strategy-exposure', onExposure);
  }, []);

  const pts = data.points;
  const maxVal = useMemo(() => {
    const peak = pts.reduce((m, p) => Math.max(m, p.value), 0);
    return Math.max(75, Math.ceil(peak / 25) * 25);
  }, [pts]);

  const activeIdx = hoverIdx != null && hoverIdx >= 0 && hoverIdx < pts.length ? hoverIdx : pts.length - 1;
  const activeVal = pts[activeIdx]?.value ?? 0;

  const polyline = useMemo(() => {
    if (pts.length < 2) return '';
    const w = 1000;
    const h = 100;
    return pts
      .map((p, i) => {
        const x = (i / Math.max(1, pts.length - 1)) * w;
        const y = h - Math.max(0, Math.min(1, p.value / maxVal)) * h;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [pts, maxVal]);

  if (removed || pts.length < 2) return null;

  const ticks = [maxVal, maxVal * 0.75, maxVal * 0.5, maxVal * 0.25, 0];
  const paneH = collapsed ? 32 : maximized ? 220 : 128;
  const dash = data.lineStyle === 'dashed' ? '6 4' : data.lineStyle === 'dotted' ? '2 3' : undefined;
  const safeOp = Number.isFinite(data.opacity) ? Math.max(0.05, Math.min(1, data.opacity / 100)) : 1;

  return (
    <div
      style={{ ...TV_FONT, height: paneH }}
      className="group relative flex w-full shrink-0 flex-col border-t border-[#e0e3eb] bg-white select-none transition-[height] duration-150"
    >
      {/* Legend Pill (exact TradingView styling + verbatim 18x18 SVGs) */}
      <div className="pointer-events-auto absolute left-2 top-1.5 z-20 flex items-center gap-0.5 rounded-[6px] border border-[#e0e3eb]/90 bg-white/95 px-2 py-0.5 text-[13px] text-[#131722] shadow-[0_1px_4px_rgba(19,23,34,0.06)]">
        <span className={cn('font-medium', hidden ? 'text-[#b2b5be]' : 'text-[#131722]')}>{data.label}</span>
        <span className={cn('ml-1 tabular-nums', hidden ? 'text-[#c7cad1]' : 'text-[#787b86]')}>{data.paramsText}</span>
        {!hidden && (
          <span className="ml-1.5 tabular-nums font-medium" style={{ color: data.color }}>
            {activeVal.toFixed(5)}
          </span>
        )}

        {/* Hide (eye / crossed-eye) */}
        <button
          type="button"
          title={hidden ? 'Show' : 'Hide'}
          onClick={() => setHidden((v) => !v)}
          className={cn(
            'ml-1 flex h-[22px] w-[24px] items-center justify-center rounded-[4px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer',
            hidden && 'bg-[#f0f0f0]',
          )}
        >
          {hidden ? (
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="16" height="16">
              <path fill="currentColor" d="M3.7 15 15 3.7l-.7-.7L3 14.3l.7.7ZM9 3c1.09 0 2.17.23 3.19.7l-.77.76C10.64 4.16 9.82 4 9 4 6.31 4 3.58 5.63 2.08 9a9.35 9.35 0 0 0 1.93 2.87l-.7.7A10.44 10.44 0 0 1 1.08 9.2L1 9l.08-.2C2.69 4.99 5.82 3 9 3Z" />
              <path fill="currentColor" d="M9 6a3 3 0 0 1 .78.1l-.9.9A2 2 0 0 0 7 8.87l-.9.9A3 3 0 0 1 9 6ZM11.9 8.22l-.9.9A2 2 0 0 1 9.13 11l-.9.9a3 3 0 0 0 3.67-3.68Z" />
              <path fill="currentColor" d="M9 14c-.82 0-1.64-.15-2.43-.45l-.76.76c1.02.46 2.1.7 3.19.7 3.18 0 6.31-1.98 7.92-5.81L17 9l-.08-.2a10.44 10.44 0 0 0-2.23-3.37l-.7.7c.75.76 1.41 1.71 1.93 2.87-1.5 3.37-4.23 5-6.92 5Z" />
            </svg>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="16" height="16">
              <path fill="currentColor" fillRule="evenodd" d="M12 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-1 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" />
              <path fill="currentColor" d="M16.91 8.8C15.31 4.99 12.18 3 9 3 5.82 3 2.7 4.98 1.08 8.8L1 9l.08.2C2.7 13.02 5.82 15 9 15c3.18 0 6.3-1.97 7.91-5.8L17 9l-.09-.2ZM9 14c-2.69 0-5.42-1.63-6.91-5 1.49-3.37 4.22-5 6.9-5 2.7 0 5.43 1.63 6.92 5-1.5 3.37-4.23 5-6.91 5Z" />
            </svg>
          )}
        </button>

        {/* Settings */}
        <button
          type="button"
          title="Settings"
          onClick={() => window.dispatchEvent(new CustomEvent('tv-open-strategy-settings'))}
          className="flex h-[22px] w-[24px] items-center justify-center rounded-[4px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="16" height="16">
            <path fill="currentColor" fillRule="evenodd" d="m3.1 9 2.28-5h7.24l2.28 5-2.28 5H5.38L3.1 9Zm1.63-6h8.54L16 9l-2.73 6H4.73L2 9l2.73-6Zm5.77 6a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm1 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z" />
          </svg>
        </button>

        {/* Source code {} */}
        <button
          type="button"
          title="Source code"
          onClick={() => window.dispatchEvent(new CustomEvent('tv-open-pine-editor'))}
          className="flex h-[22px] w-[24px] items-center justify-center rounded-[4px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          <svg width="15" height="15" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 4H5.5a1.5 1.5 0 0 0-1.5 1.5V7A1.5 1.5 0 0 1 2.5 8.5v1A1.5 1.5 0 0 1 4 11v1.5A1.5 1.5 0 0 0 5.5 14H7M11 4h1.5A1.5 1.5 0 0 1 14 5.5V7a1.5 1.5 0 0 0 1.5 1.5v1A1.5 1.5 0 0 0 14 11v1.5a1.5 1.5 0 0 1-1.5 1.5H11" />
          </svg>
        </button>

        {/* Remove */}
        <button
          type="button"
          title="Remove"
          onClick={() => setRemoved(true)}
          className="flex h-[22px] w-[24px] items-center justify-center rounded-[4px] text-[#131722] hover:bg-[#f0f3fa] hover:text-[#f23645] cursor-pointer"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="16" height="16">
            <path fill="currentColor" d="M7.5 4a.5.5 0 0 0-.5.5V5h4v-.5a.5.5 0 0 0-.5-.5h-3ZM12 5h3v1h-1.05l-.85 7.67A1.5 1.5 0 0 1 11.6 15H6.4a1.5 1.5 0 0 1-1.5-1.33L4.05 6H3V5h3v-.5C6 3.67 6.67 3 7.5 3h3c.83 0 1.5.67 1.5 1.5V5ZM5.06 6l.84 7.56a.5.5 0 0 0 .5.44h5.2a.5.5 0 0 0 .5-.44L12.94 6H5.06Z" />
          </svg>
        </button>

        {/* More */}
        <div className="relative">
          <button
            type="button"
            title="More"
            onClick={() => setMoreOpen((v) => !v)}
            className="flex h-[22px] w-[24px] items-center justify-center rounded-[4px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="16" height="16">
              <path fill="currentColor" fillRule="evenodd" d="M3 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm0 1a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm6-1a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm0 1a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm7-2a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm1 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" />
            </svg>
          </button>
          {moreOpen && (
            <>
              <div className="fixed inset-0 z-10" onMouseDown={() => setMoreOpen(false)} />
              <div className="absolute left-0 top-[26px] z-30 w-[300px] rounded-[12px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_12px_32px_rgba(19,23,34,0.18)] text-[14px] text-[#131722]">
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('tv-open-alert-modal'));
                    setMoreOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-[6px] px-2.5 py-2 hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="18" height="18" fill="currentColor" className="shrink-0"><path d="m19.54 4.5 3.96 4.32-.74.68-3.96-4.32.74-.68ZM7.46 4.5 3.5 8.82l.74.68L8.2 5.18l-.74-.68ZM19.74 10.33A7.5 7.5 0 0 1 21 14.5v.5h1v-.5a8.5 8.5 0 1 0-8.5 8.5h.5v-1h-.5a7.5 7.5 0 1 1 6.24-11.67Z"/><path d="M13 9v5h-3v1h4V9h-1ZM19 20v-4h1v4h4v1h-4v4h-1v-4h-4v-1h4Z"/></svg>
                    <span className="truncate">Add alert on {data.label}...</span>
                  </span>
                  <span className="shrink-0 text-[12px] text-[#787b86]">Alt + A</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M12 3.5l2.6 5.3 5.9.8-4.25 4.1 1 5.8L12 16.7l-5.25 2.8 1-5.8L3.5 9.6l5.9-.8L12 3.5z"/></svg>
                  <span>Add this indicator to favorites</span>
                </button>
                <div className="my-1 h-px bg-[#ebebeb]" />
                {([
                  ['Visual order', 'M12 4 4 8l8 4 8-4-8-4ZM4 12l8 4 8-4'],
                  ['Visibility on intervals', ''],
                  ['Move to', 'M12 4l4 4H8l4-4ZM12 20l-4-4h8l-4 4Z'],
                  ['Pin to scale (now right)', 'M6 6v12h12'],
                ] as const).map(([label, d]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      if (label === 'Move to') setCollapsed((v) => !v);
                      setMoreOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-2 hover:bg-[#f0f3fa] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      {d ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d={d}/></svg>
                      ) : (
                        <span className="w-[18px] shrink-0" />
                      )}
                      <span>{label}</span>
                    </span>
                    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3.5 10.5 8 6 12.5"/></svg>
                  </button>
                ))}
                <div className="my-1 h-px bg-[#ebebeb]" />
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('tv-open-pine-editor'));
                    setMoreOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <span className="w-[18px] shrink-0" />
                  <span>Source code...</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setMaximized(false); setCollapsed(false); setHidden(false); setMoreOpen(false); }}
                  className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <span className="w-[18px] shrink-0" />
                  <span>Reset points...</span>
                </button>
                <div className="my-1 h-px bg-[#ebebeb]" />
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(activeVal.toFixed(5));
                    setMoreOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-2 hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="w-[18px] shrink-0" />
                    <span>Copy</span>
                  </span>
                  <span className="text-[12px] text-[#787b86]">Ctrl + C</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setHidden((v) => !v); setMoreOpen(false); }}
                  className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18" className="shrink-0">
                    <path fill="currentColor" d="M3.7 15 15 3.7l-.7-.7L3 14.3l.7.7ZM9 3c1.09 0 2.17.23 3.19.7l-.77.76C10.64 4.16 9.82 4 9 4 6.31 4 3.58 5.63 2.08 9a9.35 9.35 0 0 0 1.93 2.87l-.7.7A10.44 10.44 0 0 1 1.08 9.2L1 9l.08-.2C2.69 4.99 5.82 3 9 3Z" />
                    <path fill="currentColor" d="M9 6a3 3 0 0 1 .78.1l-.9.9A2 2 0 0 0 7 8.87l-.9.9A3 3 0 0 1 9 6ZM11.9 8.22l-.9.9A2 2 0 0 1 9.13 11l-.9.9a3 3 0 0 0 3.67-3.68Z" />
                    <path fill="currentColor" d="M9 14c-.82 0-1.64-.15-2.43-.45l-.76.76c1.02.46 2.1.7 3.19.7 3.18 0 6.31-1.98 7.92-5.81L17 9l-.08-.2a10.44 10.44 0 0 0-2.23-3.37l-.7.7c.75.76 1.41 1.71 1.93 2.87-1.5 3.37-4.23 5-6.92 5Z" />
                  </svg>
                  <span>{hidden ? 'Show' : 'Hide'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setRemoved(true); setMoreOpen(false); }}
                  className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-2 hover:bg-[#f0f3fa] hover:text-[#f23645] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18" className="shrink-0">
                      <path fill="currentColor" d="M7.5 4a.5.5 0 0 0-.5.5V5h4v-.5a.5.5 0 0 0-.5-.5h-3ZM12 5h3v1h-1.05l-.85 7.67A1.5 1.5 0 0 1 11.6 15H6.4a1.5 1.5 0 0 1-1.5-1.33L4.05 6H3V5h3v-.5C6 3.67 6.67 3 7.5 3h3c.83 0 1.5.67 1.5 1.5V5ZM5.06 6l.84 7.56a.5.5 0 0 0 .5.44h5.2a.5.5 0 0 0 .5-.44L12.94 6H5.06Z" />
                    </svg>
                    <span>Remove</span>
                  </span>
                  <span className="text-[12px] text-[#787b86]">Del</span>
                </button>
                <div className="my-1 h-px bg-[#ebebeb]" />
                <button
                  type="button"
                  onClick={() => { window.dispatchEvent(new CustomEvent('tv-open-object-tree')); setMoreOpen(false); }}
                  className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <span className="w-[18px] shrink-0" />
                  <span>Object tree</span>
                </button>
                <div className="my-1 h-px bg-[#ebebeb]" />
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('tv-open-strategy-settings'));
                    setMoreOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18" className="shrink-0">
                    <path fill="currentColor" fillRule="evenodd" d="m3.1 9 2.28-5h7.24l2.28 5-2.28 5H5.38L3.1 9Zm1.63-6h8.54L16 9l-2.73 6H4.73L2 9l2.73-6Zm5.77 6a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm1 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z" />
                  </svg>
                  <span>Settings...</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Right-side pane controls (Move up, Delete, Collapse, Maximize) */}
      <div className="pointer-events-auto absolute right-[76px] top-1.5 z-20 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
        <button
          type="button"
          title="Move pane up"
          onClick={() => { setMaximized((v) => !v); setCollapsed(false); }}
          className="flex h-[26px] w-[26px] items-center justify-center rounded-[6px] border border-[#e0e3eb] bg-white text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          <svg width="15" height="15" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 14V4M5 8l4-4 4 4" />
          </svg>
        </button>
        <button
          type="button"
          title="Remove pane"
          onClick={() => setRemoved(true)}
          className="flex h-[26px] w-[26px] items-center justify-center rounded-[6px] border border-[#e0e3eb] bg-white text-[#131722] hover:bg-[#f0f3fa] hover:text-[#f23645] cursor-pointer"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="16" height="16">
            <path fill="currentColor" d="M7.5 4a.5.5 0 0 0-.5.5V5h4v-.5a.5.5 0 0 0-.5-.5h-3ZM12 5h3v1h-1.05l-.85 7.67A1.5 1.5 0 0 1 11.6 15H6.4a1.5 1.5 0 0 1-1.5-1.33L4.05 6H3V5h3v-.5C6 3.67 6.67 3 7.5 3h3c.83 0 1.5.67 1.5 1.5V5ZM5.06 6l.84 7.56a.5.5 0 0 0 .5.44h5.2a.5.5 0 0 0 .5-.44L12.94 6H5.06Z" />
          </svg>
        </button>
        <button
          type="button"
          title={collapsed ? 'Expand pane' : 'Collapse pane'}
          onClick={() => { setCollapsed((v) => !v); setMaximized(false); }}
          className="flex h-[26px] w-[26px] items-center justify-center rounded-[6px] border border-[#e0e3eb] bg-white text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          <svg width="15" height="15" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5.5 4.5 9 8l3.5-3.5M5.5 13.5 9 10l3.5 3.5" />
          </svg>
        </button>
        <button
          type="button"
          title={maximized ? 'Restore pane' : 'Maximize pane'}
          onClick={() => { setMaximized((v) => !v); setCollapsed(false); }}
          className="flex h-[26px] w-[26px] items-center justify-center rounded-[6px] border border-[#e0e3eb] bg-white text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          <svg width="15" height="15" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2M11 3.5h2A1.5 1.5 0 0 1 14.5 5v2M14.5 11v2a1.5 1.5 0 0 1-1.5 1.5h-2M7 14.5H5A1.5 1.5 0 0 1 3.5 13v-2" />
          </svg>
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
              setHoverIdx(Math.round(ratio * Math.max(0, pts.length - 1)));
            }}
            onMouseLeave={() => setHoverIdx(null)}
          >
            {/* Subtle horizontal grid */}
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
                style={{ left: `${(hoverIdx / Math.max(1, pts.length - 1)) * 100}%` }}
                className="pointer-events-none absolute inset-y-0 w-px border-l border-dashed border-[#9598a1]"
              />
            )}
          </div>

          {/* Right Axis */}
          <div className="relative flex w-[72px] shrink-0 flex-col justify-between border-l border-[#e0e3eb] py-1.5 pl-2 pr-1.5 text-[11px] text-[#131722] tabular-nums">
            {ticks.map((tk) => (
              <span key={tk}>{tk.toFixed(5)}</span>
            ))}
            {!hidden && (
              <span
                style={{ backgroundColor: data.color }}
                className="absolute bottom-1 left-1 right-1 rounded-[3px] px-1 py-0.5 text-center text-[11px] font-medium text-white tabular-nums"
              >
                {activeVal.toFixed(5)}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
