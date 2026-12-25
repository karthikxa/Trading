'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Vela } from '@luxalgo/vela';
import { TV_TOPBAR_ICONS } from './tvTopbarIcons';
import { TV_STYLE_ICONS } from './tvStyleIcons';
import TvIndicatorsModal from './TvIndicatorsModal';
import { cn } from '@/lib/utils';

const TIMEFRAMES = [
  { id: '1', label: '1m' },
  { id: '3', label: '3m' },
  { id: '5', label: '5m' },
  { id: '15', label: '15m' },
  { id: '30', label: '30m' },
  { id: '60', label: '1h' },
  { id: '120', label: '2h' },
  { id: '240', label: '4h' },
  { id: 'D', label: '1D' },
  { id: 'W', label: '1W' },
  { id: 'M', label: '1M' },
];

const TF_GROUPS = [
  { label: 'MINUTES', items: [{ id: '1', label: '1m' }, { id: '3', label: '3m' }, { id: '5', label: '5m' }, { id: '15', label: '15m' }, { id: '30', label: '30m' }] },
  { label: 'HOURS', items: [{ id: '60', label: '1h' }, { id: '120', label: '2h' }, { id: '240', label: '4h' }] },
  { label: 'DAYS', items: [{ id: 'D', label: '1D' }, { id: 'W', label: '1W' }, { id: 'M', label: '1M' }] },
];

const QUICK_SYMBOLS = [
  { symbol: 'PAXGUSDT', desc: 'Gold / USD (Binance)' },
  { symbol: 'BTCUSDT', desc: 'Bitcoin / TetherUS' },
  { symbol: 'ETHUSDT', desc: 'Ethereum / TetherUS' },
  { symbol: 'SOLUSDT', desc: 'Solana / TetherUS' },
  { symbol: 'BNBUSDT', desc: 'BNB / TetherUS' },
  { symbol: 'XRPUSDT', desc: 'XRP / TetherUS' },
];

const STYLES: { id: string; label: string; group: number }[] = [
  { id: 'bars', label: 'Bars', group: 0 },
  { id: 'candles', label: 'Candles', group: 0 },
  { id: 'line', label: 'Line', group: 1 },
  { id: 'linemarkers', label: 'Line with markers', group: 1 },
  { id: 'stepline', label: 'Step line', group: 1 },
  { id: 'area', label: 'Area', group: 2 },
  { id: 'baseline', label: 'Baseline', group: 2 },
  { id: 'columns', label: 'Columns', group: 3 },
  { id: 'heikinashi', label: 'Heikin Ashi', group: 4 },
];

function StyleGlyph({ id }: { id: string }) {
  return (
    <span
      className="flex h-[24px] w-[24px] shrink-0 items-center justify-center [&_svg]:h-[22px] [&_svg]:w-[22px]"
      dangerouslySetInnerHTML={{ __html: TV_STYLE_ICONS[id] || TV_STYLE_ICONS.candles }}
    />
  );
}

const TV_TEXT_STYLE: React.CSSProperties = {
  fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
  letterSpacing: '0px',
  fontWeight: 400,
  WebkitFontSmoothing: 'antialiased',
};

function tfLabel(tf: string): string {
  return TIMEFRAMES.find((t) => t.id === tf)?.label ?? tf;
}

export interface TvTopbarProps {
  symbol: string;
  timeframe: string;
  chatOpen?: boolean;
  aiDrawCount?: number;
  getChart: () => Vela | null;
  getContainer?: () => HTMLElement | null;
  onSymbolSelect: (sym: string) => void;
  onTimeframeSelect: (tf: string) => void;
  onToggleFullscreen?: () => void;
  onToggleChat?: () => void;
  onClearAi?: () => void;
  onOpenSettings?: () => void;
  onOpenSymbolSearch?: () => void;
}

export default function TvTopbar({
  symbol,
  timeframe,
  chatOpen = true,
  aiDrawCount = 0,
  getChart,
  getContainer,
  onSymbolSelect,
  onTimeframeSelect,
  onToggleFullscreen,
  onToggleChat,
  onClearAi,
  onOpenSettings,
  onOpenSymbolSearch,
}: TvTopbarProps) {
  const [openMenu, setOpenMenu] = useState<'symbol' | 'tf' | 'style' | 'layout' | null>(null);
  const [searchText, setSearchText] = useState('');
  const [replayOn, setReplayOn] = useState(false);
  const [indicatorsOpen, setIndicatorsOpen] = useState(false);
  const [tfSearch, setTfSearch] = useState('');
  const [activeStyle, setActiveStyle] = useState('candles');
  const [favStyles, setFavStyles] = useState<string[]>(['candles']);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('vela-tv-fav-styles');
      if (saved) setFavStyles(JSON.parse(saved));
    } catch {
      // Ignore
    }
  }, []);

  const toggleFavStyle = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavStyles((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem('vela-tv-fav-styles', JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      const ch = getChart();
      if (!ch) return;
      try {
        setCanUndo(ch.drawings.canUndo());
        setCanRedo(ch.drawings.canRedo());
      } catch {
        // Ignore
      }
    }, 600);
    return () => window.clearInterval(id);
  }, [getChart]);

  const handleSymbolPick = (sym: string) => {
    const clean = sym.trim().toUpperCase();
    if (!clean) return;
    const ch = getChart();
    if (ch) void ch.setMarket({ symbol: clean });
    onSymbolSelect(clean);
    setSearchText('');
    setOpenMenu(null);
  };

  const handleTfPick = (tf: string) => {
    const ch = getChart();
    if (ch) void ch.setMarket({ timeframe: tf });
    onTimeframeSelect(tf);
    setOpenMenu(null);
  };

  const handleStylePick = (styleId: string) => {
    setActiveStyle(styleId);
    const ch = getChart();
    if (ch) {
      try {
        ch.renderer.set('priceStyle', styleId);
      } catch {
        // Ignore unsupported style
      }
    }
    setOpenMenu(null);
  };

  const handleUndo = () => {
    const ch = getChart();
    if (ch?.drawings.canUndo()) ch.drawings.undo();
  };

  const handleRedo = () => {
    const ch = getChart();
    if (ch?.drawings.canRedo()) ch.drawings.redo();
  };

  const handleReplay = () => {
    const ch = getChart();
    if (!ch) return;
    try {
      if (replayOn || ch.replay.state.active) {
        ch.replay.stop();
        setReplayOn(false);
      } else {
        const bounds = ch.replay.bounds;
        if (!bounds) return;
        const from = bounds.first + Math.floor((bounds.last - bounds.first) * 0.7);
        void ch.replay.start({ from });
        setReplayOn(true);
      }
    } catch {
      setReplayOn(false);
    }
  };

  const clickVelaTopbarBtn = (selector: string): boolean => {
    const el = getContainer?.()?.querySelector(selector) as HTMLElement | null;
    if (el) {
      el.click();
      return true;
    }
    return false;
  };

  const handleIndicators = () => {
    setOpenMenu(null);
    setIndicatorsOpen(true);
  };

  const handleScreenshot = () => {
    if (clickVelaTopbarBtn('.vela-widget-screenshot')) return;
    const ch = getChart();
    if (!ch) return;
    try {
      const canvas = getContainer?.()?.querySelector('canvas') || document.querySelector('canvas');
      if (canvas) {
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `${symbol}-${timeframe}.png`;
        a.click();
      }
    } catch {
      // Ignore tainted canvas
    }
  };

  const filteredSymbols = QUICK_SYMBOLS.filter(
    (s) =>
      s.symbol.includes(searchText.trim().toUpperCase()) ||
      s.desc.toLowerCase().includes(searchText.trim().toLowerCase()),
  );

  return (
    <header
      ref={rootRef}
      style={TV_TEXT_STYLE}
      className="relative z-40 flex h-[42px] w-full shrink-0 items-center bg-white dark:bg-[#131722] border-b-[4px] border-[#f0f3fa] dark:border-[#1e222d] pl-[52px] pr-2 text-[14px] text-[#000000] dark:text-[#e5e7eb] select-none"
    >
      {/* Group 1: Wider TradingView Symbol Pill + Compare */}
      <div className="relative flex items-center gap-1.5 pr-1">
        <button
          type="button"
          style={TV_TEXT_STYLE}
          onClick={() => (onOpenSymbolSearch ? onOpenSymbolSearch() : setOpenMenu((m) => (m === 'symbol' ? null : 'symbol')))}
          className="flex h-[28px] min-w-[128px] items-center justify-between gap-2 rounded-[14px] bg-[#ebebeb] hover:bg-[#e0e0e0] dark:bg-[#2a2e39] dark:hover:bg-[#363a45] pl-3 pr-[2px] text-[14px] font-semibold leading-[18px] text-[#000000] dark:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          <span style={{ ...TV_TEXT_STYLE, fontWeight: 600 }}>{symbol}</span>
          <span className="flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full bg-white dark:bg-[#131722] shadow-2xs">
            <svg width="14" height="14" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6">
              <rect x="3" y="5" width="4" height="8" rx="0.5" />
              <path d="M5 2v3m0 8v3" />
              <rect x="11" y="7" width="4" height="6" rx="0.5" />
              <path d="M13 4v3m0 6v3" />
            </svg>
          </span>
        </button>

        {openMenu === 'symbol' && (
          <div className="absolute left-0 top-[40px] z-50 w-[264px] rounded-lg border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#1e222d] p-2 shadow-xl">
            <input
              autoFocus
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchText.trim()) handleSymbolPick(searchText);
              }}
              placeholder="Search Binance symbol (e.g. BTCUSDT)"
              style={TV_TEXT_STYLE}
              className="w-full rounded-md border border-[#e0e3eb] dark:border-[#363a45] bg-[#f8f9fd] dark:bg-[#131722] px-2.5 py-1.5 text-[13px] outline-none focus:border-[#2962ff]"
            />
            <div className="mt-1.5 max-h-[220px] overflow-y-auto">
              {filteredSymbols.map((item) => (
                <button
                  key={item.symbol}
                  type="button"
                  style={TV_TEXT_STYLE}
                  onClick={() => handleSymbolPick(item.symbol)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[13px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer',
                    symbol === item.symbol && 'bg-[#f0f3fa] dark:bg-[#2a2e39] font-semibold',
                  )}
                >
                  <span style={TV_TEXT_STYLE}>{item.symbol}</span>
                  <span style={TV_TEXT_STYLE} className="text-[11px] text-[#787b86] truncate ml-2">
                    {item.desc}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          title="Compare or Add Symbol"
          onClick={() => (onOpenSymbolSearch ? onOpenSymbolSearch() : setOpenMenu('symbol'))}
          className="flex h-[38px] w-[38px] items-center justify-center rounded-[4px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer"
        >
          <span
            className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
            dangerouslySetInnerHTML={{ __html: TV_TOPBAR_ICONS.compare || '' }}
          />
        </button>
      </div>

      <div className="mx-1 shrink-0" />

      {/* Group 2: Timeframe */}
      <div className="relative flex items-center">
        <button
          type="button"
          style={TV_TEXT_STYLE}
          onClick={() => setOpenMenu((m) => (m === 'tf' ? null : 'tf'))}
          className="flex h-[38px] min-w-[44px] items-center justify-center rounded-[4px] px-2 text-[14px] font-medium hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer"
        >
          <span style={TV_TEXT_STYLE}>{tfLabel(timeframe)}</span>
        </button>
        {openMenu === 'tf' && (
          <div className="absolute left-0 top-[42px] z-50 w-[332px] rounded-[16px] border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#1e222d] p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[15px] font-semibold text-[#131722] dark:text-white">
                Chart interval
              </span>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="text-[#787b86]">
                <path d="M12 20h9M16.5 3.5a2.1 2.1 0 113 3L7 19l-4 1 1-4 12.5-12.5z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <input
              autoFocus
              type="text"
              value={tfSearch}
              onChange={(e) => setTfSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const match = TIMEFRAMES.find(
                    (t) =>
                      t.label.toLowerCase() === tfSearch.trim().toLowerCase() ||
                      t.id.toLowerCase() === tfSearch.trim().toLowerCase(),
                  );
                  if (match) {
                    handleTfPick(match.id);
                    setTfSearch('');
                  }
                }
              }}
              placeholder="Search or add: 5m, 2h, 1D"
              style={TV_TEXT_STYLE}
              className="mb-3.5 h-9 w-full rounded-[8px] border border-[#e0e3eb] dark:border-[#363a45] bg-[#f8f9fd] dark:bg-[#131722] px-3 text-[13px] outline-none placeholder:text-[#9c9c9c] focus:border-[#131722]"
            />
            <div className="space-y-3.5">
              {TF_GROUPS.map((group) => {
                const list = group.items.filter(
                  (t) => !tfSearch.trim() || t.label.toLowerCase().includes(tfSearch.trim().toLowerCase()),
                );
                if (list.length === 0) return null;
                return (
                  <div key={group.label}>
                    <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[#787b86]">
                      {group.label}
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {list.map((tf) => (
                        <button
                          key={tf.id}
                          type="button"
                          style={TV_TEXT_STYLE}
                          onClick={() => {
                            handleTfPick(tf.id);
                            setTfSearch('');
                          }}
                          className={cn(
                            'flex h-[32px] items-center justify-center rounded-[8px] border text-[13px] font-medium transition-colors cursor-pointer',
                            timeframe === tf.id
                              ? 'border-[#131722] bg-[#131722] text-white dark:border-white dark:bg-white dark:text-[#131722]'
                              : 'border-[#e0e3eb] dark:border-[#363a45] bg-white dark:bg-[#131722] text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
                          )}
                        >
                          {tf.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="mx-1 shrink-0" />

      {/* Group 3: Chart Style */}
      <div className="relative flex items-center">
        <button
          type="button"
          title="Chart Style"
          onClick={() => setOpenMenu((m) => (m === 'style' ? null : 'style'))}
          className="flex h-[38px] w-[38px] items-center justify-center rounded-[4px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer"
        >
          <span
            className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
            dangerouslySetInnerHTML={{ __html: TV_TOPBAR_ICONS.candles || '' }}
          />
        </button>
        {openMenu === 'style' && (
          <div className="absolute left-0 top-[42px] z-50 w-[264px] rounded-[14px] border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#1e222d] p-2 shadow-2xl">
            {STYLES.map((st, idx) => {
              const prevGroup = idx > 0 ? STYLES[idx - 1].group : st.group;
              const active = activeStyle === st.id;
              const isFav = favStyles.includes(st.id);
              return (
                <React.Fragment key={st.id}>
                  {st.group !== prevGroup && (
                    <div className="my-1.5 border-t border-[#f0f3fa] dark:border-[#2a2e39]" />
                  )}
                  <button
                    type="button"
                    style={TV_TEXT_STYLE}
                    onClick={() => handleStylePick(st.id)}
                    className={cn(
                      'group flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-[14px] font-medium transition-colors cursor-pointer',
                      active
                        ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                        : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <StyleGlyph id={st.id} />
                      <span className="truncate">{st.label}</span>
                    </span>
                    <span
                      className={cn(
                        'flex items-center gap-1.5 shrink-0 transition-opacity',
                        active ? 'opacity-0 group-hover:opacity-100' : 'opacity-0 group-hover:opacity-100',
                      )}
                    >
                      <span
                        title={`About ${st.label}`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#b2b5be] text-[11px] font-bold text-white"
                      >
                        ?
                      </span>
                      <span
                        role="button"
                        tabIndex={0}
                        title={isFav ? 'Remove favorite' : 'Add to favorites'}
                        onClick={(e) => toggleFavStyle(st.id, e)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') toggleFavStyle(st.id, e as unknown as React.MouseEvent);
                        }}
                        className={cn(
                          'flex h-[24px] w-[24px] items-center justify-center rounded-[6px]',
                          active && 'border border-white/60 text-white',
                          !active && isFav && 'text-[#131722] dark:text-white',
                          !active && !isFav && 'text-[#787b86] hover:text-[#131722]',
                        )}
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill={isFav ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7">
                          <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3 6.2 20.4l1.1-6.5-4.7-4.6 6.5-.9L12 2.5z" strokeLinejoin="round" />
                        </svg>
                      </span>
                    </span>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>

      <div className="mx-1 shrink-0" />

      {/* Group 4: Indicators */}
      <button
        type="button"
        title="Indicators, Metrics & Strategies"
        style={TV_TEXT_STYLE}
        onClick={handleIndicators}
        className="flex h-[38px] items-center gap-1 rounded-[4px] px-2 text-[14px] font-medium hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer whitespace-nowrap"
      >
        <span
          className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
          dangerouslySetInnerHTML={{ __html: TV_TOPBAR_ICONS.indicators || '' }}
        />
        <span style={TV_TEXT_STYLE}>Indicators</span>
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-85 ml-0.5">
          <path d="M3 4.5l3 3 3-3" />
        </svg>
      </button>

      <div className="mx-1 shrink-0" />

      {/* Group 5: Alert & Replay */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          title="Create Alert"
          style={TV_TEXT_STYLE}
          onClick={onToggleChat}
          className="flex h-[38px] items-center gap-1 rounded-[4px] px-2 text-[14px] font-medium hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer whitespace-nowrap"
        >
          <span
            className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
            dangerouslySetInnerHTML={{ __html: TV_TOPBAR_ICONS.alert || '' }}
          />
          <span style={TV_TEXT_STYLE}>Alert</span>
        </button>

        <button
          type="button"
          title="Bar Replay"
          style={TV_TEXT_STYLE}
          onClick={handleReplay}
          className={cn(
            'my-auto flex h-[30px] items-center gap-1 rounded-[6px] px-2.5 text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap',
            replayOn
              ? 'bg-[#1f1f1f] text-white dark:bg-white dark:text-[#131722]'
              : 'h-[38px] rounded-[4px] px-2 hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
          )}
        >
          <span
            className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
            dangerouslySetInnerHTML={{ __html: TV_TOPBAR_ICONS.replay || '' }}
          />
          <span style={TV_TEXT_STYLE}>Replay</span>
        </button>
      </div>

      <div className="mx-1 shrink-0" />

      {/* Group 6: Undo & Redo */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          title="Undo"
          disabled={!canUndo}
          onClick={handleUndo}
          className="flex h-[38px] w-[38px] items-center justify-center rounded-[4px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <span
            className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
            dangerouslySetInnerHTML={{ __html: TV_TOPBAR_ICONS.undo || '' }}
          />
        </button>

        <button
          type="button"
          title="Redo"
          disabled={!canRedo}
          onClick={handleRedo}
          className="flex h-[38px] w-[38px] items-center justify-center rounded-[4px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <span
            className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
            dangerouslySetInnerHTML={{ __html: TV_TOPBAR_ICONS.redo || '' }}
          />
        </button>
      </div>

      {/* Right Spacer */}
      <div className="flex-1" />

      {/* Right Cluster: Layout + Unnamed, Snapshot, Fullscreen, Chart Agent Pill */}
      <div className="relative flex items-center gap-1">
        <button
          type="button"
          title="Layout"
          style={TV_TEXT_STYLE}
          onClick={() => setOpenMenu((m) => (m === 'layout' ? null : 'layout'))}
          className="flex h-[38px] items-center gap-1.5 rounded-[4px] px-2 text-[14px] font-medium hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer"
        >
          <span
            className="flex items-center justify-center [&_svg]:w-[20px] [&_svg]:h-[20px]"
            dangerouslySetInnerHTML={{ __html: TV_TOPBAR_ICONS.layout || '' }}
          />
          <span style={TV_TEXT_STYLE}>Unnamed</span>
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-85">
            <path d="M3 4.5l3 3 3-3" />
          </svg>
        </button>

        {openMenu === 'layout' && (
          <div className="absolute right-[120px] top-[40px] z-50 min-w-[170px] rounded-lg border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#1e222d] py-1 shadow-xl">
            <button
              type="button"
              style={TV_TEXT_STYLE}
              onClick={() => {
                onClearAi?.();
                setOpenMenu(null);
              }}
              className="flex w-full items-center justify-between px-3 py-1.5 text-[13px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer"
            >
              <span style={TV_TEXT_STYLE}>Clear AI Drawings</span>
              {aiDrawCount > 0 && <span className="text-[11px] text-[#787b86]">{aiDrawCount}</span>}
            </button>
            <button
              type="button"
              style={TV_TEXT_STYLE}
              onClick={() => {
                const ch = getChart();
                ch?.drawings.clear();
                onClearAi?.();
                setOpenMenu(null);
              }}
              className="flex w-full items-center px-3 py-1.5 text-[13px] text-rose-600 hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer"
            >
              <span style={TV_TEXT_STYLE}>Remove All Drawings</span>
            </button>
          </div>
        )}

        <button
          type="button"
          title="Take a Snapshot"
          onClick={handleScreenshot}
          className="flex h-[38px] w-[38px] items-center justify-center rounded-[4px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer"
        >
          <span
            className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
            dangerouslySetInnerHTML={{ __html: TV_TOPBAR_ICONS.camera || '' }}
          />
        </button>

        {onToggleFullscreen && (
          <button
            type="button"
            title="Fullscreen"
            onClick={onToggleFullscreen}
            className="flex h-[38px] w-[38px] items-center justify-center rounded-[4px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3" />
            </svg>
          </button>
        )}

        {onToggleChat && (
          <button
            type="button"
            style={TV_TEXT_STYLE}
            onClick={onToggleChat}
            className={cn(
              'ml-1 flex h-[28px] items-center gap-1.5 rounded-[14px] px-3 text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap',
              chatOpen
                ? 'bg-[#f0f3fa] text-[#131722] dark:bg-[#2a2e39] dark:text-white'
                : 'bg-[#131722] text-white dark:bg-white dark:text-[#131722] hover:opacity-90',
            )}
          >
            <span style={TV_TEXT_STYLE}>Chart Agent</span>
          </button>
        )}
      </div>

      <TvIndicatorsModal
        open={indicatorsOpen}
        getChart={getChart}
        onClose={() => setIndicatorsOpen(false)}
      />
    </header>
  );
}
