'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { Vela } from '@luxalgo/vela';
import { TV_TOPBAR_ICONS } from './tvTopbarIcons';
import { TV_STYLE_ICONS } from './tvStyleIcons';
import TvIndicatorsModal from './TvIndicatorsModal';
import TvCreateAlertModal from './TvCreateAlertModal';
import TvReplayBar from './TvReplayBar';
import TvBrokersModal from './TvBrokersModal';
import { TV_LAYOUT_ROWS } from './tvLayoutIcons';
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
  fontFamily: '"Trebuchet MS", Arial, sans-serif',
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
  getWorkspace?: () => unknown;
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
  getWorkspace,
  getContainer,
  onSymbolSelect,
  onTimeframeSelect,
  onToggleFullscreen,
  onToggleChat,
  onClearAi,
  onOpenSettings,
  onOpenSymbolSearch,
}: TvTopbarProps) {
  const [openMenu, setOpenMenu] = useState<'symbol' | 'tf' | 'style' | 'layout' | 'grid' | 'alert' | 'replayScope' | 'trade' | null>(null);
  const [brokersOpen, setBrokersOpen] = useState(false);
  const [kronosOpen, setKronosOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [kronosHorizon, setKronosHorizon] = useState(12);
  const [syncOpts, setSyncOpts] = useState({ Symbol: false, Interval: false, Crosshair: true, Time: false, 'Date range': false });
  const [selectedGrid, setSelectedGrid] = useState('1-0');
  const [replayScope, setReplayScope] = useState<'single' | 'all'>('single');
  const [tfEditMode, setTfEditMode] = useState(false);
  const [enabledTfs, setEnabledTfs] = useState<string[]>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('tv_enabled_timeframes_v1') : null;
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const toggleTfEnabled = (id: string) => {
    setEnabledTfs((prev) => {
      const allIds = TF_GROUPS.flatMap((g) => g.items.map((x) => x.id));
      const base = prev.length > 0 ? prev : allIds;
      const next = base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
      try {
        window.localStorage.setItem('tv_enabled_timeframes_v1', JSON.stringify(next));
      } catch { /* ignore */ }
      return next;
    });
  };
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [alertPrompt, setAlertPrompt] = useState('');
  const [dhanConnected, setDhanConnected] = useState(false);
  const [dhanClientId, setDhanClientId] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const syncDhan = () => {
      fetch('/api/dhan/auth/status', { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => {
          if (!active) return;
          setDhanConnected(Boolean(d?.connected));
          setDhanClientId(d?.clientId || null);
        })
        .catch(() => {});
    };
    syncDhan();
    window.addEventListener('dhan-token-updated', syncDhan);
    return () => {
      active = false;
      window.removeEventListener('dhan-token-updated', syncDhan);
    };
  }, []);
  useEffect(() => {
    const open = () => {
      setOpenMenu(null);
      setAlertModalOpen(true);
    };
    const openBrokers = () => {
      setOpenMenu(null);
      setBrokersOpen(true);
    };
    window.addEventListener('tv-open-alert-modal', open);
    window.addEventListener('tv-open-brokers-modal', openBrokers);
    return () => {
      window.removeEventListener('tv-open-alert-modal', open);
      window.removeEventListener('tv-open-brokers-modal', openBrokers);
    };
  }, []);
  const [autosave, setAutosave] = useState(true);
  const [shareLayout, setShareLayout] = useState(false);
  const [layoutName, setLayoutName] = useState('Unnamed');
  const [activeLayoutId, setActiveLayoutId] = useState('default');
  const [savedLayouts, setSavedLayouts] = useState<Array<{
    id: string;
    name: string;
    symbol: string;
    timeframe: string;
    style: string;
    grid: string;
    updatedAt: number;
  }>>([]);
  const [openLayoutModal, setOpenLayoutModal] = useState(false);
  const [layoutToast, setLayoutToast] = useState<string | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameDraft, setRenameDraft] = useState('Unnamed');

  const showLayoutToast = (msg: string) => {
    setLayoutToast(msg);
    window.setTimeout(() => setLayoutToast((cur) => (cur === msg ? null : cur)), 2000);
  };

  useEffect(() => {
    try {
      const rawLayouts = window.localStorage.getItem('vela-tv-saved-layouts-v1');
      if (rawLayouts) {
        const parsed = JSON.parse(rawLayouts);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSavedLayouts(parsed);
          setActiveLayoutId(parsed[0].id);
          setLayoutName(parsed[0].name);
        }
      }
      const rawAuto = window.localStorage.getItem('vela-tv-autosave');
      if (rawAuto != null) setAutosave(rawAuto === '1');
      const rawShare = window.localStorage.getItem('vela-tv-share-layout');
      if (rawShare != null) setShareLayout(rawShare === '1');
    } catch { /* ignore */ }
    void fetch('/api/charts/state?kind=layouts&key=trading')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.ok && Array.isArray(j.items) && j.items.length > 0) {
          setSavedLayouts(j.items);
          setActiveLayoutId(j.items[0].id);
          setLayoutName(j.items[0].name);
          try { window.localStorage.setItem('vela-tv-saved-layouts-v1', JSON.stringify(j.items)); } catch { /* ignore */ }
        }
      })
      .catch(() => {});
  }, []);

  const persistLayouts = (next: typeof savedLayouts) => {
    setSavedLayouts(next);
    try {
      window.localStorage.setItem('vela-tv-saved-layouts-v1', JSON.stringify(next));
    } catch { /* ignore */ }
    void fetch('/api/charts/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'layouts', key: 'trading', items: next }),
    }).catch(() => {});
  };

  const saveCurrentLayout = (overrideName?: string, overrideId?: string, silent = false) => {
    const id = overrideId ?? activeLayoutId;
    const name = (overrideName ?? layoutName).trim() || 'Unnamed';
    const entry = {
      id,
      name,
      symbol,
      timeframe,
      style: activeStyle,
      grid: selectedGrid,
      updatedAt: Date.now(),
    };
    setSavedLayouts((prev) => {
      const rest = prev.filter((x) => x.id !== id);
      const next = [entry, ...rest].slice(0, 20);
      try {
        window.localStorage.setItem('vela-tv-saved-layouts-v1', JSON.stringify(next));
      } catch { /* ignore */ }
      void fetch('/api/charts/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'layouts', key: 'trading', items: next }),
      }).catch(() => {});
      return next;
    });
    if (!silent) showLayoutToast(`Saved "${name}"`);
  };

  const loadSavedLayout = (entry: (typeof savedLayouts)[number]) => {
    setActiveLayoutId(entry.id);
    setLayoutName(entry.name);
    setSelectedGrid(entry.grid || '1-0');
    setActiveStyle(entry.style || 'candles');
    handleSymbolPick(entry.symbol);
    handleTfPick(entry.timeframe);
    setOpenMenu(null);
    setOpenLayoutModal(false);
    showLayoutToast(`Loaded "${entry.name}"`);
  };

  const downloadChartCsv = () => {
    try {
      const ch = getChart() as unknown as {
        bars?: () => Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>;
        visibleBars?: () => Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>;
      } | null;
      const rows = ch?.bars?.() ?? ch?.visibleBars?.() ?? [];
      if (!rows.length) {
        showLayoutToast('No chart bars to export');
        return;
      }
      const csv = [
        'time,open,high,low,close,volume',
        ...rows.map((b) => `${new Date(b.time).toISOString()},${b.open},${b.high},${b.low},${b.close},${b.volume ?? 0}`),
      ].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${symbol.replace(/[^a-zA-Z0-9_-]/g, '_')}_${timeframe}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showLayoutToast(`Exported ${rows.length} bars`);
    } catch {
      showLayoutToast('Export failed');
    }
  };

  const [activeStyle, setActiveStyle] = useState('candles');

  useEffect(() => {
    if (!autosave) return;
    const t = window.setTimeout(() => {
      saveCurrentLayout(layoutName, activeLayoutId, true);
    }, 600);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autosave, symbol, timeframe, activeStyle, selectedGrid, layoutName, activeLayoutId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const editing = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement | null)?.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (editing) return;
        e.preventDefault();
        saveCurrentLayout();
      } else if (!editing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === '.') {
        setOpenLayoutModal(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutName, activeLayoutId, symbol, timeframe, activeStyle, selectedGrid]);
  const [searchText, setSearchText] = useState('');
  const [replayOn, setReplayOn] = useState(false);
  const [indicatorsOpen, setIndicatorsOpen] = useState(false);
  const [tfSearch, setTfSearch] = useState('');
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
    if (!ch) return;
    try {
      if (ch.drawings.canUndo()) ch.drawings.undo();
      setCanUndo(ch.drawings.canUndo());
      setCanRedo(ch.drawings.canRedo());
    } catch { /* ignore */ }
  };

  const handleRedo = () => {
    const ch = getChart();
    if (!ch) return;
    try {
      if (ch.drawings.canRedo()) ch.drawings.redo();
      setCanUndo(ch.drawings.canUndo());
      setCanRedo(ch.drawings.canRedo());
    } catch { /* ignore */ }
  };

  const handleReplay = () => {
    const ch = getChart() as (ReturnType<typeof getChart> & {
      getVisibleRange?: () => { from: number; to: number } | null;
      setVisibleRange?: (r: { from: number; to: number }) => void;
    }) | null;
    if (!ch) return;
    const savedRange = (() => {
      try {
        return ch.getVisibleRange?.() ?? null;
      } catch {
        return null;
      }
    })();
    const restoreRange = () => {
      if (!savedRange || !ch.setVisibleRange) return;
      requestAnimationFrame(() => {
        try {
          ch.setVisibleRange?.(savedRange);
        } catch { /* ignore */ }
      });
    };
    try {
      if (replayOn || ch.replay.state.active) {
        ch.replay.stop();
        setReplayOn(false);
        restoreRange();
      } else {
        const bounds = ch.replay.bounds;
        if (!bounds) return;
        // Start right at the current visible candle (never jump 30% back in history!)
        const target = savedRange && Number.isFinite(savedRange.to) ? savedRange.to : bounds.last;
        const from = Math.max(bounds.first, Math.min(bounds.last, Math.round(target)));
        const res = ch.replay.start({ from });
        setReplayOn(true);
        if (res && typeof (res as Promise<void>).then === 'function') {
          void (res as Promise<void>).then(restoreRange, () => setReplayOn(false));
        } else {
          restoreRange();
        }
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
          <div style={TV_TEXT_STYLE} className="absolute left-0 top-[42px] z-50 w-[332px] max-h-[calc(100vh-80px)] overflow-y-auto rounded-[16px] border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#1e222d] p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[15px] font-semibold text-[#131722] dark:text-white">
                {tfEditMode ? 'Edit list' : 'Chart interval'}
              </span>
              {tfEditMode ? (
                <button
                  type="button"
                  onClick={() => setTfEditMode(false)}
                  className="rounded-[8px] border border-[#2962ff] px-3 py-1 text-[13px] font-medium text-[#2962ff] hover:bg-[#2962ff]/5 cursor-pointer"
                >
                  Done
                </button>
              ) : (
                <button
                  type="button"
                  title="Edit list"
                  onClick={() => setTfEditMode(true)}
                  className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#787b86] hover:bg-[#f0f3fa] hover:text-[#131722] cursor-pointer"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                    <path d="M12 20h9M16.5 3.5a2.1 2.1 0 113 3L7 19l-4 1 1-4 12.5-12.5z" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              )}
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
              className="mb-3.5 h-9 w-full rounded-[8px] border border-[#e0e3eb] dark:border-[#363a45] bg-[#f8f9fd] dark:bg-[#131722] px-3 text-[13px] outline-none placeholder:text-[#9c9c9c] focus:border-[#b2b5be]"
            />
            <div className="space-y-3.5">
              {TF_GROUPS.map((group) => {
                const list = group.items.filter(
                  (t) =>
                    (!tfSearch.trim() || t.label.toLowerCase().includes(tfSearch.trim().toLowerCase())) &&
                    (tfEditMode || enabledTfs.length === 0 || enabledTfs.includes(t.id)),
                );
                if (list.length === 0) return null;
                return (
                  <div key={group.label}>
                    <div className="mb-2 text-[11px] font-normal uppercase tracking-[0.04em] text-[#787b86]">
                      {group.label}
                    </div>
                    {tfEditMode ? (
                      <div className="flex flex-col gap-1">
                        {list.map((tf) => {
                          const checked = enabledTfs.length === 0 || enabledTfs.includes(tf.id);
                          return (
                            <button
                              key={tf.id}
                              type="button"
                              onClick={() => toggleTfEnabled(tf.id)}
                              className="flex w-full items-center gap-3 rounded-[6px] px-1 py-1.5 text-left text-[14px] font-normal text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                            >
                              <span
                                className={cn(
                                  'flex h-[18px] w-[18px] items-center justify-center rounded-[4px] border transition-colors',
                                  checked
                                    ? 'border-[#1f1f1f] bg-[#1f1f1f] text-white'
                                    : 'border-[#b2b5be] bg-white',
                                )}
                              >
                                {checked && (
                                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M2.5 6.2 5 8.5l4.5-5" />
                                  </svg>
                                )}
                              </span>
                              <span>{tf.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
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
                              'flex h-[34px] items-center justify-center rounded-[8px] border text-[13.5px] font-normal transition-colors cursor-pointer',
                              timeframe === tf.id
                                ? 'border-[#131722] bg-[#131722] text-white dark:border-white dark:bg-white dark:text-[#131722]'
                                : 'border-[#e0e3eb] dark:border-[#363a45] bg-white dark:bg-[#131722] text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
                            )}
                          >
                            {tf.label}
                          </button>
                        ))}
                      </div>
                    )}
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
      <div className="relative flex items-center gap-1.5">
        <button
          type="button"
          title="Create Alert"
          style={TV_TEXT_STYLE}
          onClick={() => setOpenMenu((m) => (m === 'alert' ? null : 'alert'))}
          className={cn(
            'flex h-[38px] items-center gap-1 rounded-[4px] px-2 text-[14px] font-medium hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer whitespace-nowrap',
            openMenu === 'alert' && 'bg-[#f0f3fa]',
          )}
        >
          <span
            className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
            dangerouslySetInnerHTML={{ __html: TV_TOPBAR_ICONS.alert || '' }}
          />
          <span style={TV_TEXT_STYLE}>Alert</span>
        </button>

        {openMenu === 'alert' && (
          <div
            style={TV_TEXT_STYLE}
            className="absolute left-0 top-[44px] z-50 w-[360px] rounded-[14px] border border-[#e0e3eb] bg-white p-4 shadow-[0_8px_28px_rgba(19,23,34,0.14)]"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#ebebeb]">
              <div className="flex items-center gap-2 text-[15px] font-semibold text-[#131722]">
                <span>AI alerts</span>
                <span className="rounded bg-[#f0f3fa] px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#787b86]">BETA</span>
              </div>
              <button
                type="button"
                onClick={() => { setOpenMenu(null); setAlertModalOpen(true); }}
                className="flex items-center gap-1 text-[14px] font-medium text-[#131722] hover:text-[#2962ff] cursor-pointer"
              >
                <span>Create manually</span>
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m6 3.5 4.5 4.5L6 12.5" />
                </svg>
              </button>
            </div>
            <div className="py-2.5 flex flex-col gap-1">
              {['Alert on Trendline', 'Alert on Fib retracement', 'RSI crosses 30'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => { setOpenMenu(null); setAlertModalOpen(true); }}
                  className="flex w-full items-center gap-3 rounded-[8px] px-2.5 py-2.5 text-[14.5px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer text-left"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" className="shrink-0 text-[#131722]">
                    <path d="M12 3l1.6 5.2L19 10l-5.4 1.8L12 17l-1.6-5.2L5 10l5.4-1.8L12 3z" />
                    <path d="M19 15l.7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15z" />
                  </svg>
                  <span>{preset}</span>
                </button>
              ))}
            </div>
            <div className="mt-1 flex items-center gap-2 rounded-[10px] border border-[#d1d4dc] px-3.5 py-2.5 focus-within:border-[#b2b5be]">
              <input
                type="text"
                value={alertPrompt}
                onChange={(e) => setAlertPrompt(e.target.value)}
                placeholder="Alert me when..."
                className="flex-1 bg-transparent text-[14px] text-[#131722] placeholder:text-[#9ea2ae] outline-none"
                onKeyDown={(e) => { if (e.key === 'Enter') { setOpenMenu(null); setAlertModalOpen(true); } }}
              />
              <button
                type="button"
                onClick={() => { setOpenMenu(null); setAlertModalOpen(true); }}
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-[6px] transition-colors cursor-pointer',
                  alertPrompt.trim()
                    ? 'bg-[#1f1f1f] text-white hover:bg-[#000000]'
                    : 'bg-[#f0f3fa] text-[#787b86] hover:bg-[#e0e3eb]',
                )}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 8h10M9 4l4 4-4 4" />
                </svg>
              </button>
            </div>
          </div>
        )}

        <div className="relative flex items-center">
          <button
            type="button"
            title="Bar Replay"
            style={TV_TEXT_STYLE}
            onClick={handleReplay}
            className={cn(
              'my-auto flex items-center gap-1 font-medium transition-colors cursor-pointer whitespace-nowrap',
              replayOn
                ? 'h-[32px] rounded-l-[6px] bg-[#1f1f1f] px-2.5 text-[14px] text-white dark:bg-white dark:text-[#131722]'
                : 'h-[38px] rounded-[4px] px-2 text-[14px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
            )}
          >
            <span
              className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
              dangerouslySetInnerHTML={{ __html: TV_TOPBAR_ICONS.replay || '' }}
            />
            <span style={TV_TEXT_STYLE}>Replay</span>
          </button>
          {replayOn && (
            <button
              type="button"
              title="Replay scope"
              onClick={() => setOpenMenu((m) => (m === 'replayScope' ? null : 'replayScope'))}
              className="my-auto flex h-[32px] w-[24px] items-center justify-center rounded-r-[6px] bg-[#f0f0f0] text-[#131722] hover:bg-[#e5e5e5] cursor-pointer"
            >
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" className={openMenu === 'replayScope' ? 'rotate-180 transition-transform' : 'transition-transform'}>
                <path d="M2.5 4.5L6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
          {openMenu === 'replayScope' && (
            <div style={TV_TEXT_STYLE} className="absolute right-0 top-[42px] z-50 min-w-[160px] overflow-hidden rounded-[10px] border border-[#e0e3eb] bg-white py-1.5 shadow-[0_6px_24px_rgba(19,23,34,0.14)]">
              <button
                type="button"
                onClick={() => { setReplayScope('single'); setOpenMenu(null); }}
                className={cn(
                  'flex w-full px-4 py-2 text-[14px] cursor-pointer',
                  replayScope === 'single' ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                )}
              >
                Single chart
              </button>
              <button
                type="button"
                onClick={() => { setReplayScope('all'); setOpenMenu(null); }}
                className={cn(
                  'flex w-full px-4 py-2 text-[14px] cursor-pointer',
                  replayScope === 'all' ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                )}
              >
                All charts
              </button>
            </div>
          )}
        </div>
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
          title="Select layout"
          onClick={() => setOpenMenu((m) => (m === 'grid' ? null : 'grid'))}
          className={cn(
            'flex h-[38px] w-[34px] items-center justify-center rounded-[4px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer',
            openMenu === 'grid' && 'bg-[#f0f0f0]',
          )}
        >
          <span
            className="flex items-center justify-center [&_svg]:w-[20px] [&_svg]:h-[20px]"
            dangerouslySetInnerHTML={{ __html: TV_TOPBAR_ICONS.layout || '' }}
          />
        </button>
        <button
          type="button"
          title="Layout"
          style={TV_TEXT_STYLE}
          onClick={() => setOpenMenu((m) => (m === 'layout' ? null : 'layout'))}
          className="flex h-[38px] items-center gap-1 rounded-[4px] px-1.5 text-[14px] font-medium hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer"
        >
          <span style={TV_TEXT_STYLE}>{layoutName}</span>
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-85">
            <path d="M3 4.5l3 3 3-3" />
          </svg>
        </button>

        {openMenu === 'grid' && (
          <div
            style={TV_TEXT_STYLE}
            className="fixed right-2 top-[48px] z-[120] w-[392px] max-h-[calc(100vh-56px)] overflow-y-auto rounded-[12px] border border-[#e0e3eb] bg-white px-3.5 py-2.5 shadow-[0_8px_28px_rgba(19,23,34,0.14)]"
          >
            <div className="divide-y divide-[#f0f0f0] border-b border-[#ebebeb]">
              {TV_LAYOUT_ROWS.map((row) => (
                <div key={row.n} className="flex items-center gap-2 py-1.5">
                  <span className="w-5 shrink-0 text-[12px] text-[#787b86] tabular-nums">{row.n}</span>
                  <div className="flex items-center gap-1">
                    {row.svgs.map((svg, idx) => {
                      const id = `${row.n}-${idx}`;
                      const active = selectedGrid === id;
                      const applyLayout = () => {
                        setSelectedGrid(id);
                        setOpenMenu(null);
                        const ws = getWorkspace?.() as {
                          setLayout?: (def: Record<string, unknown>) => void;
                        } | null;
                        if (!ws?.setLayout) return;
                        const n = row.n;
                        const makeCells = (count: number) =>
                          Array.from({ length: count }, (_, i) => ({ id: `c${i + 1}` }));
                        const makeGrid = (r: number, c: number) => ({
                          id: `${r}x${c}`,
                          label: `${n} charts`,
                          cols: Array(c).fill(1),
                          rows: Array(r).fill(1),
                          cells: makeCells(r * c),
                        });
                        const presets: Record<string, Record<string, unknown>> = {
                          '1-0': { id: '1', label: '1 chart', cols: [1], rows: [1], cells: makeCells(1) },
                          '2-0': makeGrid(1, 2),
                          '2-1': makeGrid(2, 1),
                          '3-0': makeGrid(1, 3),
                          '3-1': makeGrid(3, 1),
                          '3-2': { id: '3-l', label: '3 charts', cols: [1, 1], rows: [1, 1], areas: ['c1 c2', 'c1 c3'], cells: [{ id: 'c1', area: 'c1' }, { id: 'c2', area: 'c2' }, { id: 'c3', area: 'c3' }] },
                          '3-3': { id: '3-r', label: '3 charts', cols: [1, 1], rows: [1, 1], areas: ['c1 c3', 'c2 c3'], cells: [{ id: 'c1', area: 'c1' }, { id: 'c2', area: 'c2' }, { id: 'c3', area: 'c3' }] },
                          '3-4': { id: '3-t', label: '3 charts', cols: [1, 1], rows: [1, 1], areas: ['c1 c1', 'c2 c3'], cells: [{ id: 'c1', area: 'c1' }, { id: 'c2', area: 'c2' }, { id: 'c3', area: 'c3' }] },
                          '3-5': { id: '3-b', label: '3 charts', cols: [1, 1], rows: [1, 1], areas: ['c1 c2', 'c3 c3'], cells: [{ id: 'c1', area: 'c1' }, { id: 'c2', area: 'c2' }, { id: 'c3', area: 'c3' }] },
                          '4-0': makeGrid(2, 2),
                          '4-1': makeGrid(4, 1),
                          '4-2': makeGrid(1, 4),
                          '5-1': makeGrid(1, 5),
                          '5-2': makeGrid(5, 1),
                          '6-0': makeGrid(2, 3),
                          '6-1': makeGrid(1, 6),
                          '6-2': makeGrid(6, 1),
                          '6-3': makeGrid(3, 2),
                          '8-0': makeGrid(2, 4),
                          '8-1': makeGrid(4, 2),
                          '8-2': makeGrid(1, 8),
                          '8-3': makeGrid(8, 1),
                          '9-0': makeGrid(3, 3),
                          '10-0': makeGrid(2, 5),
                          '12-0': makeGrid(2, 6),
                          '12-1': makeGrid(3, 4),
                          '14-0': makeGrid(2, 7),
                          '16-0': makeGrid(2, 8),
                          '16-1': makeGrid(4, 4),
                        };
                        const cols = Math.ceil(Math.sqrt(n));
                        const rows = Math.ceil(n / cols);
                        try {
                          ws.setLayout(presets[id] ?? makeGrid(rows, cols));
                        } catch { /* ignore */ }
                      };
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={applyLayout}
                          className={cn(
                            'flex h-[26px] w-[28px] shrink-0 items-center justify-center rounded-[5px] transition-colors cursor-pointer [&_svg]:h-[19px] [&_svg]:w-[21px]',
                            active ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                          )}
                          dangerouslySetInnerHTML={{ __html: svg }}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="pt-2.5">
              <div className="px-1 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#787b86]">
                Sync in layout
              </div>
              <div className="space-y-1.5">
                {(['Symbol', 'Interval', 'Crosshair', 'Time', 'Date range'] as const).map((lbl) => {
                  const on = syncOpts[lbl];
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setSyncOpts((prev) => {
                        const next = { ...prev, [lbl]: !prev[lbl] };
                        window.dispatchEvent(new CustomEvent('tv-sync-opts', { detail: next }));
                        return next;
                      })}
                      className="flex w-full items-center justify-between px-1 py-1 text-[13.5px] text-[#131722] cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <span>{lbl}</span>
                        <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#b2b5be]/60 text-[10px] font-bold text-white">i</span>
                      </span>
                      <span className={cn('inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors', on ? 'bg-[#1f1f1f]' : 'bg-[#b2b5be]')}>
                        <span className={cn('h-4 w-4 rounded-full bg-white transition-transform', on ? 'translate-x-4' : '')} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Trade ⌄ split pill button */}
        <div className="relative mx-1 flex items-center">
          <div className="flex h-[32px] items-center overflow-hidden rounded-full border border-[#e0e3eb] bg-white">
            <button
              type="button"
              onClick={() => document.querySelector<HTMLElement>('[data-tv-quick-trade="buy"]')?.click()}
              className="flex h-full items-center gap-1.5 px-2.5 text-[13.5px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
            >
              <img
                src={dhanConnected ? '/logos/dhan.svg' : '/favicon.svg'}
                alt={dhanConnected ? 'Dhan' : 'Zed'}
                title={dhanConnected ? (dhanClientId ? `Dhan connected (${dhanClientId})` : 'Dhan connected') : 'Trade'}
                className="h-5 w-5 rounded-full object-contain shrink-0"
              />
              <span>Trade</span>
            </button>
            <button
              type="button"
              title="Trading options"
              onClick={() => setOpenMenu((m) => (m === 'trade' ? null : 'trade'))}
              className={cn(
                'flex h-full w-[26px] items-center justify-center border-l border-[#ebebeb] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer',
                openMenu === 'trade' && 'bg-[#f0f0f0]',
              )}
            >
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.7" className={openMenu === 'trade' ? 'rotate-180 transition-transform' : 'transition-transform'}>
                <path d="M2.5 4.5L6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>

          {openMenu === 'trade' && (
            <div
              style={TV_TEXT_STYLE}
              className="fixed right-2 top-[48px] z-[120] min-w-[290px] overflow-hidden rounded-[12px] border border-[#e0e3eb] bg-white py-2 shadow-[0_8px_28px_rgba(19,23,34,0.14)]"
            >
              <button
                type="button"
                onClick={() => { setOpenMenu(null); onOpenSettings?.(); }}
                className="flex w-full items-center gap-3 whitespace-nowrap px-4 py-2 text-[14px] font-normal leading-[18px] text-[#000000] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="currentColor" className="shrink-0">
                  <path fillRule="evenodd" d="M18 14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                  <path fillRule="evenodd" d="M8.5 5h11l5 9-5 9h-11l-5-9 5-9Zm-3.86 9L9.1 6h9.82l4.45 8-4.45 8H9.1l-4.45-8Z" />
                </svg>
                <span>Trading settings…</span>
              </button>
              <button
                type="button"
                onClick={() => { setOpenMenu(null); setBrokersOpen(true); }}
                className="flex w-full items-center gap-3 whitespace-nowrap px-4 py-2 text-[14px] font-normal leading-[18px] text-[#000000] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="currentColor" className="shrink-0">
                  <path d="M5 7.5C5 6.67 5.67 6 6.5 6h4.2l2 2h8.8c.83 0 1.5.67 1.5 1.5v10c0 .83-.67 1.5-1.5 1.5h-15A1.5 1.5 0 0 1 5 19.5v-12ZM6.5 7a.5.5 0 0 0-.5.5V11h16V9.5a.5.5 0 0 0-.5-.5h-9.2l-2-2H6.5ZM22 12H6v7.5c0 .28.22.5.5.5h15a.5.5 0 0 0 .5-.5V12Z" />
                </svg>
                <span>Connect another broker…</span>
              </button>
              <div className="my-1 h-px bg-[#f0f0f0]" />
              <Link
                href="/projects/trading/admin/connectors"
                onClick={() => setOpenMenu(null)}
                className="flex w-full items-center gap-3 whitespace-nowrap px-4 py-2 text-[14px] font-normal leading-[18px] text-[#000000] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg viewBox="0 0 28 28" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" className="shrink-0">
                  <path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L10.9 5.03" strokeLinecap="round" />
                  <path d="M14 11a5 5 0 0 0-7.07 0L4.81 13.1a5 5 0 1 0 7.07 7.07l1.22-1.22" strokeLinecap="round" />
                </svg>
                <span>Dhan</span>
                <span
                  className={cn(
                    'ml-auto rounded-full px-2 py-0.5 text-[11px] font-medium',
                    dhanConnected ? 'bg-[#089981]/12 text-[#089981]' : 'bg-[#f0f3fa] text-[#787b86]',
                  )}
                >
                  {dhanConnected ? 'Connected' : 'Connect'}
                </span>
              </Link>
              <Link
                href="/projects/trading/admin/connectors"
                onClick={() => setOpenMenu(null)}
                className="flex w-full items-center gap-3 whitespace-nowrap px-4 py-2 text-[14px] font-normal leading-[18px] text-[#000000] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" className="shrink-0 ml-1">
                  <path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L10.9 5.03" strokeLinecap="round" />
                  <path d="M14 11a5 5 0 0 0-7.07 0L4.81 13.1a5 5 0 1 0 7.07 7.07l1.22-1.22" strokeLinecap="round" />
                </svg>
                <span>Manage connectors…</span>
              </Link>
            </div>
          )}
        </div>

        {openMenu === 'layout' && (
          <div
            style={TV_TEXT_STYLE}
            className="absolute right-[44px] top-[42px] z-50 w-[264px] rounded-[12px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.12)]"
          >
            <button
              type="button"
              onClick={() => { saveCurrentLayout(); setOpenMenu(null); }}
              className="flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
            >
              <span>Save layout</span>
              <span className="text-[12px] text-[#787b86]">Ctrl + S</span>
            </button>
            <div className="flex items-center justify-between px-3 py-2 text-[14px] text-[#131722]">
              <span>Autosave</span>
              <button
                type="button"
                onClick={() => setAutosave((v) => {
                  const next = !v;
                  try { window.localStorage.setItem('vela-tv-autosave', next ? '1' : '0'); } catch { /* ignore */ }
                  return next;
                })}
                className={cn('relative h-5 w-9 rounded-full transition-colors cursor-pointer', autosave ? 'bg-[#1f1f1f]' : 'bg-[#b2b5be]')}
              >
                <span className={cn('absolute top-0.5 size-4 rounded-full bg-white transition-all', autosave ? 'left-4.5' : 'left-0.5')} />
              </button>
            </div>
            <div className="flex items-center justify-between px-3 py-2 text-[14px] text-[#131722]">
              <span>Share layout</span>
              <button
                type="button"
                onClick={() => setShareLayout((v) => {
                  const next = !v;
                  try { window.localStorage.setItem('vela-tv-share-layout', next ? '1' : '0'); } catch { /* ignore */ }
                  if (next && navigator.clipboard) {
                    void navigator.clipboard.writeText(window.location.href).catch(() => {});
                    showLayoutToast('Share link copied');
                  }
                  return next;
                })}
                className={cn('relative h-5 w-9 rounded-full transition-colors cursor-pointer', shareLayout ? 'bg-[#1f1f1f]' : 'bg-[#b2b5be]')}
              >
                <span className={cn('absolute top-0.5 size-4 rounded-full bg-white transition-all', shareLayout ? 'left-4.5' : 'left-0.5')} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                const newId = `layout_${Date.now()}`;
                const copyName = `${layoutName} copy`;
                setActiveLayoutId(newId);
                setLayoutName(copyName);
                saveCurrentLayout(copyName, newId, true);
                setRenameDraft(copyName);
                setRenameOpen(true);
                setOpenMenu(null);
              }}
              className="flex w-full items-center gap-2.5 rounded-[6px] px-3 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
            >
              <span>Make a copy...</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRenameDraft(layoutName);
                setRenameOpen(true);
                setOpenMenu(null);
              }}
              className="flex w-full items-center gap-2.5 rounded-[6px] px-3 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
            >
              <span>Rename...</span>
            </button>
            <button
              type="button"
              onClick={() => { downloadChartCsv(); setOpenMenu(null); }}
              className="flex w-full items-center gap-2.5 rounded-[6px] px-3 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
            >
              <span>Download chart data...</span>
            </button>
            <div className="my-1 h-px bg-[#ebebeb]" />
            <button
              type="button"
              onClick={() => {
                const newId = `layout_${Date.now()}`;
                const newName = `Layout ${savedLayouts.length + 1}`;
                setActiveLayoutId(newId);
                setLayoutName(newName);
                setSelectedGrid('1-0');
                saveCurrentLayout(newName, newId, true);
                setRenameDraft(newName);
                setRenameOpen(true);
                setOpenMenu(null);
              }}
              className="flex w-full items-center gap-2.5 rounded-[6px] px-3 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
            >
              <span>+ Create new layout...</span>
            </button>
            <div className="my-1 h-px bg-[#ebebeb]" />
            <div className="px-3 pt-1.5 pb-1 text-[11px] font-medium tracking-wide text-[#787b86]">RECENTLY USED</div>
            <div className="max-h-[180px] space-y-1 overflow-y-auto">
              {(savedLayouts.length > 0 ? savedLayouts.slice(0, 5) : [{ id: activeLayoutId, name: layoutName, symbol, timeframe, style: activeStyle, grid: selectedGrid, updatedAt: Date.now() }]).map((item) => {
                const active = item.id === activeLayoutId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => loadSavedLayout(item)}
                    className={cn(
                      'flex w-full flex-col rounded-[8px] px-3 py-2 text-left cursor-pointer transition-colors',
                      active ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                    )}
                  >
                    <span className="text-[14px] font-semibold truncate">{item.name}</span>
                    <span className={cn('text-[12px]', active ? 'text-white/75' : 'text-[#787b86]')}>{item.symbol}, {item.timeframe}</span>
                  </button>
                );
              })}
            </div>
            <div className="my-1 h-px bg-[#ebebeb]" />
            <button
              type="button"
              onClick={() => { setOpenLayoutModal(true); setOpenMenu(null); }}
              className="flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
            >
              <span>Open layout...</span>
              <span className="text-[12px] text-[#787b86]">Dot</span>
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
            title="Full screen mode (Shift+F)"
            aria-label="Full screen mode"
            onClick={onToggleFullscreen}
            className="flex h-[38px] w-[38px] items-center justify-center rounded-[4px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28">
              <path fill="currentColor" d="M4 4h6v1H5v5H4V4zm10 0h6v6h-1V5h-5V4zM4 14h1v5h5v1H4v-6zm16 0h1v6h-6v-1h5v-5z" />
            </svg>
          </button>
        )}

        {/* Compare / SMT Divergence Overlay */}
        <div className="relative ml-1">
          <button
            type="button"
            title="Compare / Overlay Symbol (SMT Divergence)"
            onClick={() => setCompareOpen((v) => !v)}
            className={cn(
              'flex h-[28px] items-center gap-1 rounded-[14px] px-2.5 text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap border',
              compareOpen
                ? 'border-[#2962ff] bg-[#2962ff]/10 text-[#2962ff]'
                : 'border-[#e0e3eb] bg-white text-[#131722] hover:bg-[#f0f3fa]',
            )}
          >
            <span>+ Compare</span>
          </button>
          {compareOpen && (
            <div
              style={{ ...TV_TEXT_STYLE, boxShadow: '0 6px 24px rgba(0, 0, 0, 0.14)' }}
              className="fixed right-24 top-[46px] z-[999] w-[190px] rounded-[12px] border border-[#e0e3eb] bg-white p-1.5 text-[#131722]"
            >
              {['ETHUSDT', 'BTCUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'PAXGUSDT'].map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('tv-compare-symbol', { detail: { symbol: sym } }));
                    setCompareOpen(false);
                  }}
                  className="flex w-full items-center rounded-[6px] px-3 py-1.5 text-[13px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  {sym}
                </button>
              ))}
              <div className="my-1 h-px bg-[#ebebeb]" />
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('tv-compare-symbol', { detail: { clear: true } }));
                  setCompareOpen(false);
                }}
                className="flex w-full items-center rounded-[6px] px-3 py-1.5 text-[12.5px] text-[#f23645] hover:bg-[#fee2e2]/60 cursor-pointer"
              >
                Clear overlay
              </button>
            </div>
          )}
        </div>

        {/* Kronos + Laya AI Candle Beam Predictor */}
        <div className="relative ml-1">
          <button
            type="button"
            title="Kronos + Laya Predict Candles"
            onClick={() => setKronosOpen((v) => !v)}
            className={cn(
              'flex h-[28px] items-center gap-1 rounded-[14px] px-2.5 text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap border',
              kronosOpen
                ? 'border-[#2962ff] bg-[#2962ff]/10 text-[#2962ff]'
                : 'border-[#e0e3eb] bg-white text-[#131722] hover:bg-[#f0f3fa]',
            )}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2l2.1 6.2L20.3 10l-6.2 2.1L12 18.3l-2.1-6.2L3.7 10l6.2-1.8L12 2z" />
            </svg>
            <span>Predict</span>
          </button>
          {kronosOpen && (
            <div
              style={{ ...TV_TEXT_STYLE, boxShadow: '0 6px 24px rgba(0, 0, 0, 0.14)' }}
              className="fixed right-4 top-[46px] z-[999] w-[240px] rounded-[12px] border border-[#e0e3eb] bg-white p-3 text-[#131722]"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[12.5px] font-semibold">Kronos + Laya</span>
                <span className="rounded bg-[#f0f3fa] px-1.5 py-0.5 text-[10px] font-medium text-[#2962ff]">Full History</span>
              </div>
              <div className="mb-1.5 text-[11.5px] text-[#787b86]">Predicted candles ahead</div>
              <div className="mb-2.5 grid grid-cols-3 gap-1.5">
                {[6, 12, 18, 24, 36, 48].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setKronosHorizon(n)}
                    className={cn(
                      'h-[28px] rounded-[6px] border text-[12px] font-medium cursor-pointer transition-colors',
                      kronosHorizon === n
                        ? 'border-[#1f1f1f] bg-[#1f1f1f] text-white'
                        : 'border-[#e0e3eb] bg-white text-[#131722] hover:bg-[#f0f3fa]',
                    )}
                  >
                    +{n}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(
                      new CustomEvent('tv-kronos-predict', { detail: { horizon: kronosHorizon } }),
                    );
                    setKronosOpen(false);
                  }}
                  className="h-[32px] flex-1 rounded-[8px] bg-[#2962ff] text-[12.5px] font-semibold text-white hover:bg-[#1e53e5] cursor-pointer"
                >
                  Predict +{kronosHorizon}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('tv-kronos-predict', { detail: { clear: true } }));
                    setKronosOpen(false);
                  }}
                  className="h-[32px] rounded-[8px] border border-[#e0e3eb] px-2.5 text-[12px] text-[#787b86] hover:bg-[#f0f3fa] hover:text-[#131722] cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>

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
      <TvCreateAlertModal
        open={alertModalOpen}
        symbol={symbol}
        onClose={() => setAlertModalOpen(false)}
      />
      <TvReplayBar
        open={replayOn}
        timeframeLabel={tfLabel(timeframe)}
        getChart={getChart}
        onClose={() => setReplayOn(false)}
      />
      <TvBrokersModal
        open={brokersOpen}
        onClose={() => setBrokersOpen(false)}
        onSelectPaper={() => document.querySelector<HTMLElement>('[data-tv-quick-trade="buy"]')?.click()}
        onSelectReplay={() => handleReplay()}
        onConnectBroker={() => {
          window.location.href = '/projects/trading/admin/connectors';
        }}
      />

      {renameOpen && (
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRenameOpen(false);
          }}
          className="fixed inset-0 z-[280] flex items-center justify-center bg-transparent p-4"
        >
          <div
            style={{
              ...TV_TEXT_STYLE,
              boxShadow: '0 12px 40px rgba(19, 23, 34, 0.18), 0 0 0 1px rgba(0,0,0,0.04)',
            }}
            className="relative w-[460px] max-w-full rounded-[20px] bg-white p-6 text-[#131722]"
          >
            <button
              type="button"
              aria-label="Close"
              onClick={() => setRenameOpen(false)}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
            >
              <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M4 4l10 10M14 4L4 14" strokeLinecap="round" />
              </svg>
            </button>
            <h3 className="text-[20px] font-semibold text-[#000000]">Rename chart layout</h3>
            <label className="mt-4 block text-[13px] text-[#787b86]">New layout name</label>
            <div className="mt-1.5 flex h-[40px] items-center gap-2 rounded-[8px] border border-[#2962ff] px-3 ring-1 ring-[#2962ff]">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="shrink-0 text-[#434651]">
                <circle cx="12" cy="12" r="9" />
                <path d="M8.5 14.5c1 1.5 2.2 2 3.5 2s2.5-.5 3.5-2" strokeLinecap="round" />
                <circle cx="9" cy="10" r="1" fill="currentColor" stroke="none" />
                <circle cx="15" cy="10" r="1" fill="currentColor" stroke="none" />
              </svg>
              <input
                autoFocus
                type="text"
                value={renameDraft}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setRenameOpen(false);
                  if (e.key === 'Enter' && renameDraft.trim()) {
                    const nextName = renameDraft.trim();
                    setLayoutName(nextName);
                    saveCurrentLayout(nextName, activeLayoutId, true);
                    setRenameOpen(false);
                  }
                }}
                className="flex-1 bg-transparent text-[14.5px] text-[#000000] outline-none"
              />
            </div>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRenameOpen(false)}
                className="h-[36px] rounded-[8px] border border-[#e0e3eb] px-4 text-[14px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (renameDraft.trim()) {
                    const nextName = renameDraft.trim();
                    setLayoutName(nextName);
                    saveCurrentLayout(nextName, activeLayoutId, true);
                  }
                  setRenameOpen(false);
                }}
                className="h-[36px] rounded-[8px] bg-[#1f1f1f] px-5 text-[14px] font-medium text-white hover:bg-[#000000] cursor-pointer"
              >
                Rename
              </button>
            </div>
          </div>
        </div>
      )}

      {openLayoutModal && (
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpenLayoutModal(false);
          }}
          className="fixed inset-0 z-[280] flex items-center justify-center bg-black/15 p-4"
        >
          <div
            style={{
              ...TV_TEXT_STYLE,
              boxShadow: '0 12px 40px rgba(19, 23, 34, 0.18), 0 0 0 1px rgba(0,0,0,0.04)',
            }}
            className="relative w-[480px] max-w-full rounded-[16px] bg-white p-5 text-[#131722]"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[18px] font-semibold text-[#000000]">Load layout</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setOpenLayoutModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M4 4l10 10M14 4L4 14" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <div className="max-h-[320px] divide-y divide-[#f0f0f0] overflow-y-auto">
              {(savedLayouts.length > 0 ? savedLayouts : [{ id: activeLayoutId, name: layoutName, symbol, timeframe, style: activeStyle, grid: selectedGrid, updatedAt: Date.now() }]).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 py-2.5 px-2 hover:bg-[#f0f3fa] rounded-[8px]">
                  <button type="button" onClick={() => loadSavedLayout(item)} className="flex flex-1 flex-col text-left cursor-pointer">
                    <span className="text-[14px] font-semibold text-[#131722]">{item.name}</span>
                    <span className="text-[12px] text-[#787b86]">
                      {item.symbol}, {item.timeframe} · {new Date(item.updatedAt).toLocaleString()}
                    </span>
                  </button>
                  {savedLayouts.length > 1 && (
                    <button
                      type="button"
                      title="Delete layout"
                      onClick={() => persistLayouts(savedLayouts.filter((x) => x.id !== item.id))}
                      className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#787b86] hover:bg-[#fee2e2] hover:text-[#dc2626] cursor-pointer"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                        <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {layoutToast && (
        <div
          style={TV_TEXT_STYLE}
          className="fixed bottom-12 left-1/2 z-[300] -translate-x-1/2 rounded-[8px] bg-[#1f1f1f] px-3.5 py-2 text-[12.5px] font-medium text-white shadow-lg"
        >
          {layoutToast}
        </div>
      )}
    </header>
  );
}
