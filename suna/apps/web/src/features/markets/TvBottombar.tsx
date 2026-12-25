'use client';

import React, { useEffect, useState } from 'react';
import type { Vela } from '@luxalgo/vela';
import { cn } from '@/lib/utils';

const RANGE_PRESETS = [
  { id: '1D', label: '1D', tf: '5', ms: 86_400_000 },
  { id: '5D', label: '5D', tf: '15', ms: 5 * 86_400_000 },
  { id: '1M', label: '1M', tf: '60', ms: 30 * 86_400_000 },
  { id: '3M', label: '3M', tf: '240', ms: 90 * 86_400_000 },
  { id: '6M', label: '6M', tf: 'D', ms: 180 * 86_400_000 },
  { id: 'YTD', label: 'YTD', tf: 'D', ms: 0 },
  { id: '1Y', label: '1Y', tf: 'D', ms: 365 * 86_400_000 },
  { id: '5Y', label: '5Y', tf: 'W', ms: 5 * 365 * 86_400_000 },
  { id: 'ALL', label: 'ALL', tf: 'W', ms: 0 },
];

const TV_TEXT_STYLE: React.CSSProperties = {
  fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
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

  useEffect(() => {
    const id = window.setInterval(() => setClock(formatKolkataClock()), 1000);
    return () => window.clearInterval(id);
  }, []);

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
    const ch = getChart();
    if (!ch) return;
    try {
      ch.renderer.set('logScale', next);
    } catch {
      // Ignore
    }
  };

  return (
    <footer
      style={TV_TEXT_STYLE}
      className="relative z-30 flex h-[38px] w-full shrink-0 items-center justify-between border-t border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] px-2 text-[14px] text-[#131722] dark:text-[#d1d4dc] select-none"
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
      </div>

      {/* Right: Kolkata Clock + Scale Controls + Settings Gear */}
      <div className="flex items-center gap-1 shrink-0">
        <span
          style={TV_TEXT_STYLE}
          className="px-[6px] text-[14px] font-normal leading-[18px] tabular-nums text-[#000000] dark:text-[#d1d4dc]"
        >
          {clock}
        </span>

        <div className="h-[16px] w-px bg-[#e0e3eb] dark:bg-[#2a2e39]" />

        <button
          type="button"
          style={TV_TEXT_STYLE}
          title="Toggle logarithmic scale"
          onClick={toggleLog}
          className={cn(
            'h-[24px] rounded-[4px] px-1.5 text-[11px] font-medium transition-colors cursor-pointer',
            logOn
              ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
              : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
          )}
        >
          log
        </button>

        <button
          type="button"
          style={TV_TEXT_STYLE}
          title="Toggle auto-fit price scale"
          onClick={() => {
            const next = !autoOn;
            setAutoOn(next);
            const ch = getChart();
            try {
              ch?.renderer.set('autoScale', next);
            } catch {
              // Ignore
            }
          }}
          className={cn(
            'h-[24px] rounded-[4px] px-1.5 text-[11px] font-medium transition-colors cursor-pointer',
            autoOn
              ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
              : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
          )}
        >
          auto
        </button>

        <button
          type="button"
          title="Chart Settings"
          onClick={onOpenSettings}
          className="flex h-[24px] w-[26px] items-center justify-center rounded-[4px] text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" />
          </svg>
        </button>
      </div>
    </footer>
  );
}
