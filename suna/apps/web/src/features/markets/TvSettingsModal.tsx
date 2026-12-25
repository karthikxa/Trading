'use client';

import React, { useState } from 'react';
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

const TIMEZONES = [
  { id: 'Asia/Kolkata', label: '(UTC+5:30) Kolkata' },
  { id: 'Etc/UTC', label: '(UTC) Coordinated Universal Time' },
  { id: 'America/New_York', label: '(UTC-5) New York' },
  { id: 'Europe/London', label: '(UTC+0) London' },
  { id: 'Asia/Tokyo', label: '(UTC+9) Tokyo' },
  { id: 'Asia/Singapore', label: '(UTC+8) Singapore' },
];

const TV_TEXT_STYLE: React.CSSProperties = {
  fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
  letterSpacing: '0px',
};

function ColorSwatch({
  value,
  onChange,
  title,
}: {
  value: string;
  onChange: (val: string) => void;
  title: string;
}) {
  return (
    <label
      title={title}
      className="relative flex h-[32px] w-[32px] items-center justify-center rounded-[6px] border border-[#e0e3eb] dark:border-[#363a45] p-[3px] bg-white dark:bg-[#131722] cursor-pointer hover:border-[#b2b5be] transition-colors"
    >
      <span
        className="block h-full w-full rounded-[4px]"
        style={{ backgroundColor: value }}
      />
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
      />
    </label>
  );
}

export interface TvSettingsModalProps {
  open: boolean;
  onClose: () => void;
  getWorkspace: () => VelaWorkspace | null;
  getChart: () => Vela | null;
}

export default function TvSettingsModal({
  open,
  onClose,
  getWorkspace,
  getChart,
}: TvSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<TabName>('Symbol');
  const [bodyVisible, setBodyVisible] = useState(true);
  const [borderVisible, setBorderVisible] = useState(true);
  const [wickVisible, setWickVisible] = useState(true);
  const [upColor, setUpColor] = useState('#089981');
  const [downColor, setDownColor] = useState('#f23645');
  const [borderUpColor, setBorderUpColor] = useState('#089981');
  const [borderDownColor, setBorderDownColor] = useState('#f23645');
  const [wickUpColor, setWickUpColor] = useState('#089981');
  const [wickDownColor, setWickDownColor] = useState('#f23645');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [priceLine, setPriceLine] = useState(true);
  const [logScale, setLogScale] = useState(false);

  if (!open) return null;

  const applySettings = () => {
    const ws = getWorkspace();
    const ch = getChart();
    if (ws) {
      try {
        ws.setTimezone(timezone);
      } catch {
        // Ignore
      }
    }
    if (ch) {
      try {
        ch.renderer.set({
          upColor,
          downColor,
          currentPriceLine: priceLine,
          logScale,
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
      } catch {
        // Ignore
      }
    }
    onClose();
  };

  const resetDefaults = () => {
    setBodyVisible(true);
    setBorderVisible(true);
    setWickVisible(true);
    setUpColor('#089981');
    setDownColor('#f23645');
    setBorderUpColor('#089981');
    setBorderDownColor('#f23645');
    setWickUpColor('#089981');
    setWickDownColor('#f23645');
    setTimezone('Asia/Kolkata');
    setPriceLine(true);
    setLogScale(false);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-transparent"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Chart settings"
        style={{
          width: '750px',
          maxWidth: '94vw',
          height: '562px',
          maxHeight: '88vh',
          borderRadius: '20px',
          boxShadow:
            'rgba(0, 0, 0, 0) 0px 0px 0px 1px inset, rgb(219, 219, 219) 0px 0px 2px 0px, rgb(235, 235, 235) 0px 3px 9px 0px',
          ...TV_TEXT_STYLE,
        }}
        className="flex flex-col bg-white dark:bg-[#1e222d] text-[#131722] dark:text-[#d1d4dc] overflow-hidden select-none normal-case"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <h2 style={{ ...TV_TEXT_STYLE, fontWeight: 600 }} className="text-[20px] font-semibold tracking-tight text-[#131722] dark:text-white">
            Settings
          </h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {/* Body: Left Tabs + Right Content */}
        <div className="flex flex-1 min-h-0 px-4 pb-2">
          {/* Left Tabs */}
          <nav className="w-[210px] shrink-0 pr-3 space-y-1 overflow-y-auto">
            {TABS.map((tab) => {
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-[14px] font-medium transition-colors cursor-pointer text-left',
                    active
                      ? 'bg-[#f0f3fa] text-[#131722] ring-1 ring-[#2962ff] dark:bg-[#2a2e39] dark:text-white'
                      : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa]/70 dark:hover:bg-[#2a2e39]/60',
                  )}
                >
                  <span
                    className="flex h-[24px] w-[24px] shrink-0 items-center justify-center [&_svg]:w-[22px] [&_svg]:h-[22px]"
                    dangerouslySetInnerHTML={{ __html: TV_SETTINGS_TAB_ICONS[tab] || '' }}
                  />
                  <span style={TV_TEXT_STYLE}>{tab}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Pane */}
          <div className="flex-1 overflow-y-auto px-6 py-2 space-y-6">
            {activeTab === 'Symbol' && (
              <>
                <div className="space-y-4">
                  <div className="text-[11px] font-semibold tracking-wider text-[#787b86] uppercase">
                    Candles
                  </div>

                  {/* Body */}
                  <div className="flex items-center gap-4">
                    <label className="flex w-[110px] items-center gap-2.5 text-[14px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bodyVisible}
                        onChange={(e) => setBodyVisible(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#131722] cursor-pointer"
                      />
                      <span>Body</span>
                    </label>
                    <ColorSwatch value={upColor} onChange={setUpColor} title="Bullish Body" />
                    <ColorSwatch value={downColor} onChange={setDownColor} title="Bearish Body" />
                  </div>

                  {/* Borders */}
                  <div className="flex items-center gap-4">
                    <label className="flex w-[110px] items-center gap-2.5 text-[14px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={borderVisible}
                        onChange={(e) => setBorderVisible(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#131722] cursor-pointer"
                      />
                      <span>Borders</span>
                    </label>
                    <ColorSwatch value={borderUpColor} onChange={setBorderUpColor} title="Bullish Border" />
                    <ColorSwatch value={borderDownColor} onChange={setBorderDownColor} title="Bearish Border" />
                  </div>

                  {/* Wick */}
                  <div className="flex items-center gap-4">
                    <label className="flex w-[110px] items-center gap-2.5 text-[14px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={wickVisible}
                        onChange={(e) => setWickVisible(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#131722] cursor-pointer"
                      />
                      <span>Wick</span>
                    </label>
                    <ColorSwatch value={wickUpColor} onChange={setWickUpColor} title="Bullish Wick" />
                    <ColorSwatch value={wickDownColor} onChange={setWickDownColor} title="Bearish Wick" />
                  </div>
                </div>

                <div className="space-y-4 pt-2 border-t border-[#f0f3fa] dark:border-[#2a2e39]">
                  <div className="text-[11px] font-semibold tracking-wider text-[#787b86] uppercase">
                    Data Modification
                  </div>
                  <div className="flex items-center justify-between max-w-[360px]">
                    <span className="text-[14px]">Timezone</span>
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="h-9 min-w-[210px] rounded-[8px] border border-[#e0e3eb] dark:border-[#363a45] bg-white dark:bg-[#131722] px-3 text-[13px] outline-none focus:border-[#2962ff] cursor-pointer"
                    >
                      {TIMEZONES.map((tz) => (
                        <option key={tz.id} value={tz.id}>
                          {tz.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            )}

            {activeTab === 'Scales and lines' && (
              <div className="space-y-4">
                <div className="text-[11px] font-semibold tracking-wider text-[#787b86] uppercase">
                  Price Scale
                </div>
                <label className="flex items-center gap-2.5 text-[14px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={priceLine}
                    onChange={(e) => setPriceLine(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#131722] cursor-pointer"
                  />
                  <span>Current price line</span>
                </label>
                <label className="flex items-center gap-2.5 text-[14px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={logScale}
                    onChange={(e) => setLogScale(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#131722] cursor-pointer"
                  />
                  <span>Logarithmic scale</span>
                </label>
              </div>
            )}

            {activeTab !== 'Symbol' && activeTab !== 'Scales and lines' && (
              <div className="py-10 text-[13px] text-[#787b86]">
                <strong className="text-[#131722] dark:text-white">{activeTab}</strong> settings
                are managed automatically by Vela. Use <strong>Symbol</strong> or{' '}
                <strong>Scales and lines</strong> to customize candles, timezone, and price scale.
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#f0f3fa] dark:border-[#2a2e39] px-6 py-4">
          <button
            type="button"
            onClick={resetDefaults}
            className="h-9 rounded-[8px] border border-[#e0e3eb] dark:border-[#363a45] px-3.5 text-[13px] font-medium hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer"
          >
            Template · Reset
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-[8px] border border-[#e0e3eb] dark:border-[#363a45] px-4 text-[14px] font-medium hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={applySettings}
              className="h-9 rounded-[8px] bg-[#131722] dark:bg-white px-5 text-[14px] font-medium text-white dark:text-[#131722] hover:opacity-90 transition-opacity cursor-pointer"
            >
              Ok
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
