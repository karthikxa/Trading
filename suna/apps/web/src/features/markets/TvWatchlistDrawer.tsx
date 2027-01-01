'use client';

import React, { useEffect, useState } from 'react';
import TvSymbolIcon from './TvSymbolIcon';
import { cn } from '@/lib/utils';

const CRYPTO_SYMBOLS = [
  { symbol: 'PAXGUSDT', name: 'Gold / TetherUS' },
  { symbol: 'BTCUSDT', name: 'Bitcoin / TetherUS' },
  { symbol: 'ETHUSDT', name: 'Ethereum / TetherUS' },
  { symbol: 'SOLUSDT', name: 'Solana / TetherUS' },
  { symbol: 'BNBUSDT', name: 'BNB / TetherUS' },
  { symbol: 'XRPUSDT', name: 'XRP / TetherUS' },
  { symbol: 'DOGEUSDT', name: 'Dogecoin / TetherUS' },
  { symbol: 'ADAUSDT', name: 'Cardano / TetherUS' },
];

interface TickerSnap {
  last: number;
  chg: number;
  chgPct: number;
  high: number;
  low: number;
}

const TV_TEXT_STYLE: React.CSSProperties = {
  fontFamily: '"Trebuchet MS", Arial, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
};

export interface TvWatchlistDrawerProps {
  open: boolean;
  activeSymbol: string;
  onSelectSymbol: (sym: string) => void;
  onAddSymbol?: () => void;
  onClose: () => void;
}

const FLAG_COLORS = [
  { id: 'red', hex: '#ff5252' },
  { id: 'blue', hex: '#2962ff' },
  { id: 'green', hex: '#66bb6a' },
  { id: 'orange', hex: '#ffca28' },
  { id: 'purple', hex: '#ab47bc' },
  { id: 'cyan', hex: '#00e5ff' },
  { id: 'pink', hex: '#f48fb1' },
] as const;

type FlagId = (typeof FLAG_COLORS)[number]['id'];

const FLAG_SVG = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 12" width="12" height="13" fill="currentColor" preserveAspectRatio="none">
    <path d="M14 12l-4-6 4-6H0v12z" />
  </svg>
);

function fmtPrice(v: number) {
  if (!Number.isFinite(v) || v === 0) return '—';
  if (v >= 1000) return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (v >= 1) return v.toFixed(4);
  return v.toFixed(5);
}

function fmtChg(v: number) {
  if (!Number.isFinite(v)) return '—';
  const sign = v < 0 ? '−' : '';
  const abs = Math.abs(v);
  if (abs >= 100) return `${sign}${abs.toFixed(0)}`;
  if (abs >= 1) return `${sign}${abs.toFixed(2)}`;
  return `${sign}${abs.toFixed(4)}`;
}

export default function TvWatchlistDrawer({
  open,
  activeSymbol,
  onSelectSymbol,
  onAddSymbol,
}: TvWatchlistDrawerProps) {
  const [tickers, setTickers] = useState<Record<string, TickerSnap>>({});
  const [flags, setFlags] = useState<Record<string, FlagId>>({});
  const [flagPickerSym, setFlagPickerSym] = useState<{ sym: string; x: number; y: number } | null>(null);
  const [filterFlag, setFilterFlag] = useState<FlagId | 'all'>('all');
  const [secOpen, setSecOpen] = useState(true);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [wlMenu, setWlMenu] = useState<'list' | 'settings' | 'details' | null>(null);
  const [sortCol, setSortCol] = useState<'symbol' | 'last' | 'chg' | 'chgPct' | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [colTip, setColTip] = useState<'symbol' | 'last' | 'chg' | 'chgPct' | 'reset' | null>(null);
  const [hiddenSyms, setHiddenSyms] = useState<string[]>([]);
  const [showFlags, setShowFlags] = useState(true);
  const [showCols, setShowCols] = useState({ last: true, chg: true, chgPct: true, logo: true });
  const [groupBy, setGroupBy] = useState<'custom' | 'none'>('custom');
  const [noteOpen, setNoteOpen] = useState(false);
  const [symNote, setSymNote] = useState('');
  const [savedNotes, setSavedNotes] = useState<string[]>([]);
  const [detailSections, setDetailSections] = useState<Record<string, boolean>>({
    bidAsk: true, ranges: true, news: true, notes: true, keyStats: true,
    valuation: true, pricing: true, earnings: true, dividends: true, financials: true,
    breadth: true, perf: true, seasonals: true, tech: true, analysts: true,
    community: true, bonds: true, profile: true, options: true,
  });
  const [seasonals, setSeasonals] = useState<{ y1: number[]; y2: number[]; y1Label: string; y2Label: string }>({
    y1: [], y2: [], y1Label: String(new Date().getFullYear() - 1), y2Label: String(new Date().getFullYear() - 2),
  });
  const [seasonHover, setSeasonHover] = useState<number | null>(null);
  const [techHover, setTechHover] = useState<number | null>(null);
  const [dailyCloses, setDailyCloses] = useState<number[]>([]);
  const [optFilter, setOptFilter] = useState<'Calls and puts' | 'Calls + puts'>('Calls and puts');
  const [optMenuOpen, setOptMenuOpen] = useState(false);
  const [optHover, setOptHover] = useState<string | null>(null);
  const [w52, setW52] = useState<{ low: number; high: number } | null>(null);

  useEffect(() => {
    if (!open || (!detailSections.seasonals && !detailSections.tech)) return;
    let alive = true;
    const sym = activeSymbol.toUpperCase().endsWith('USDT') ? activeSymbol.toUpperCase() : 'BTCUSDT';
    fetch(`https://api.binance.com/api/v3/klines?symbol=${sym}&interval=1d&limit=730`)
      .then((r) => (r.ok ? r.json() : null))
      .then((rows) => {
        if (!alive || !Array.isArray(rows) || rows.length < 60) return;
        const closes = rows.map((k: unknown[]) => Number(k[4])).filter(Number.isFinite);
        setDailyCloses(closes);
        const highs = rows.slice(-365).map((k: unknown[]) => Number(k[2])).filter(Number.isFinite);
        const lows = rows.slice(-365).map((k: unknown[]) => Number(k[3])).filter(Number.isFinite);
        if (highs.length && lows.length) {
          setW52({ low: Math.min(...lows), high: Math.max(...highs) });
        }
        const byYear = new Map<number, number[]>();
        rows.forEach((k: unknown[], i: number) => {
          const yr = new Date(Number(k[0])).getFullYear();
          const arr = byYear.get(yr) ?? [];
          arr.push(closes[i]);
          byYear.set(yr, arr);
        });
        const years = [...byYear.keys()].sort((a, b) => b - a);
        const toPct = (arr: number[]) => (arr.length ? arr.map((v) => ((v - arr[0]) / (arr[0] || 1)) * 100) : []);
        const yA = years[1] ?? years[0];
        const yB = years[2] ?? years[0];
        setSeasonals({
          y1: toPct(byYear.get(yA) ?? []),
          y2: toPct(byYear.get(yB) ?? []),
          y1Label: String(yA),
          y2Label: String(yB),
        });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [open, activeSymbol, detailSections.seasonals, detailSections.tech]);

  useEffect(() => {
    try {
      const h = window.localStorage.getItem('tv_wl_hidden_v1');
      if (h) setHiddenSyms(JSON.parse(h));
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`tv_wl_notes_list_${activeSymbol}`);
      setSavedNotes(raw ? JSON.parse(raw) : []);
    } catch { setSavedNotes([]); }
  }, [activeSymbol]);

  const removeSym = (sym: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setHiddenSyms((prev) => {
      const next = [...prev, sym];
      try { window.localStorage.setItem('tv_wl_hidden_v1', JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const toggleSort = (col: 'symbol' | 'last' | 'chg' | 'chgPct') => {
    if (sortCol === col) setSortAsc((v) => !v);
    else { setSortCol(col); setSortAsc(true); }
  };

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('tv_watchlist_flags_v1');
      if (raw) setFlags(JSON.parse(raw));
    } catch { /* ignore */ }
  }, []);

  const setFlagColor = (sym: string, color: FlagId) => {
    setFlags((prev) => {
      const next = { ...prev };
      if (next[sym] === color) delete next[sym];
      else next[sym] = color;
      try { window.localStorage.setItem('tv_watchlist_flags_v1', JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
    setFlagPickerSym(null);
  };

  const openFlagPicker = (sym: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setFlagPickerSym((prev) => (prev?.sym === sym ? null : { sym, x: r.right + 6, y: r.top + r.height / 2 }));
  };

  useEffect(() => {
    if (!open) return;
    let active = true;

    const symList = CRYPTO_SYMBOLS.map((s) => `"${s.symbol}"`).join(',');
    fetch(`https://api.binance.com/api/v3/ticker/24hr?symbols=[${symList}]`)
      .then((r) => (r.ok ? r.json() : null))
      .then((rows) => {
        if (!active || !Array.isArray(rows)) return;
        const map: Record<string, TickerSnap> = {};
        for (const r of rows) {
          map[r.symbol] = {
            last: Number(r.lastPrice),
            chg: Number(r.priceChange),
            chgPct: Number(r.priceChangePercent),
            high: Number(r.highPrice),
            low: Number(r.lowPrice),
          };
        }
        setTickers(map);
      })
      .catch(() => {});

    const streams = CRYPTO_SYMBOLS.map((s) => `${s.symbol.toLowerCase()}@miniTicker`).join('/');
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`);
      ws.onmessage = (evt) => {
        if (!active) return;
        try {
          const payload = JSON.parse(evt.data);
          const msg = payload?.data;
          if (!msg?.s) return;
          const o = Number(msg.o);
          const c = Number(msg.c);
          const h = Number(msg.h);
          const l = Number(msg.l);
          const chg = c - o;
          const chgPct = o > 0 ? (chg / o) * 100 : 0;
          setTickers((prev) => ({
            ...prev,
            [msg.s]: { last: c, chg, chgPct, high: h || c, low: l || c },
          }));
        } catch { /* ignore */ }
      };
    } catch { /* ignore */ }

    return () => {
      active = false;
      try { ws?.close(); } catch { /* ignore */ }
    };
  }, [open]);

  if (!open) return null;

  const visible = CRYPTO_SYMBOLS
    .filter((s) => !hiddenSyms.includes(s.symbol))
    .filter((s) => (filterFlag === 'all' ? true : flags[s.symbol] === filterFlag))
    .slice()
    .sort((a, b) => {
      if (!sortCol) return 0;
      const ta = tickers[a.symbol];
      const tb = tickers[b.symbol];
      const diff = sortCol === 'symbol'
        ? a.symbol.localeCompare(b.symbol)
        : sortCol === 'last'
          ? (ta?.last ?? 0) - (tb?.last ?? 0)
          : sortCol === 'chg'
            ? (ta?.chg ?? 0) - (tb?.chg ?? 0)
            : (ta?.chgPct ?? 0) - (tb?.chgPct ?? 0);
      return sortAsc ? diff : -diff;
    });
  const selMeta = CRYPTO_SYMBOLS.find((s) => s.symbol === activeSymbol) ?? CRYPTO_SYMBOLS[0];
  const selTick = tickers[selMeta.symbol];
  const isUp = (selTick?.chg ?? 0) >= 0;
  const rangeSpan = selTick && selTick.high > selTick.low ? selTick.high - selTick.low : 1;
  const rangePct = selTick && selTick.high > selTick.low ? Math.min(100, Math.max(0, ((selTick.last - selTick.low) / rangeSpan) * 100)) : 50;

  return (
    <aside
      style={TV_TEXT_STYLE}
      className="flex h-full min-h-0 max-h-full w-[290px] shrink-0 flex-col rounded-tl-[4px] bg-white text-[#000000] overflow-hidden"
    >
      {/* Top Watchlist Card */}
      <div className="flex min-h-[160px] max-h-[48%] flex-1 flex-col bg-white overflow-hidden">
      {/* Top Header (38px) */}
      <div className="relative flex h-[38px] shrink-0 items-center justify-between px-1">
        {wlMenu && <div className="fixed inset-0 z-30" onClick={() => setWlMenu(null)} />}
        <button
          type="button"
          onClick={() => setWlMenu((m) => (m === 'list' ? null : 'list'))}
          className={cn('flex h-[34px] items-center gap-1.5 rounded-[6px] pl-[8px] pr-1.5 text-[14px] font-semibold leading-[28px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer', wlMenu === 'list' && 'bg-[#f2f2f2]')}
        >
          <span>Watchlist</span>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 8" width="11" height="6">
            <path fill="currentColor" d="M0 1.475l7.396 6.04.596.485.593-.49L16 1.39 14.807 0 7.393 6.122 8.58 6.12 1.186.08z" />
          </svg>
        </button>
        {wlMenu === 'list' && (
          <div className="absolute left-2 top-[40px] z-40 w-[210px] rounded-[8px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.14)]">
            <button type="button" onClick={() => { setFilterFlag('all'); setWlMenu(null); }} className="flex w-full items-center justify-between rounded-[6px] bg-[#222222] px-3 py-2 text-[13.5px] text-white cursor-pointer">
              <span>Watchlist</span>
              <span className="text-[12px] text-white/75">{visible.length}</span>
            </button>
            <div className="my-1 h-px bg-[#ebebeb]" />
            <button type="button" onClick={() => { setHiddenSyms([]); try { window.localStorage.removeItem('tv_wl_hidden_v1'); } catch { /* ignore */ } setWlMenu(null); }} className="flex w-full items-center rounded-[6px] px-3 py-1.5 text-[13.5px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer">
              Restore all symbols
            </button>
            <button type="button" onClick={() => { setFlags({}); setFilterFlag('all'); try { window.localStorage.removeItem('tv_watchlist_flags_v1'); } catch { /* ignore */ } setWlMenu(null); }} className="flex w-full items-center rounded-[6px] px-3 py-1.5 text-[13.5px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer">
              Clear all flags
            </button>
          </div>
        )}
        <div className="flex items-center">
          <button
            type="button"
            title="Add symbol"
            onClick={() => (onAddSymbol ? onAddSymbol() : window.dispatchEvent(new CustomEvent('tv-open-symbol-search')))}
            className="flex h-[38px] w-[38px] items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none">
              <path fill="currentColor" d="M7 13h7V6h1v7h7v1h-7v7h-1v-7H7v-1z" />
            </svg>
          </button>
          <button
            type="button"
            title="Advanced view"
            className="flex h-[38px] w-[38px] items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none">
              <path fill="currentColor" d="M7 18.5A2.5 2.5 0 0 0 9.5 21H12v1H9.5A3.5 3.5 0 0 1 6 18.5V16h1zm15 0a3.5 3.5 0 0 1-3.5 3.5H16v-1h2.5a2.5 2.5 0 0 0 2.5-2.5V16h1zM12 7H9.5A2.5 2.5 0 0 0 7 9.5V12H6V9.5A3.5 3.5 0 0 1 9.5 6H12zm6.5-1A3.5 3.5 0 0 1 22 9.5V12h-1V9.5A2.5 2.5 0 0 0 18.5 7H16V6z" />
            </svg>
          </button>
          <button
            type="button"
            title="Settings"
            onClick={() => setWlMenu((m) => (m === 'settings' ? null : 'settings'))}
            className={cn('flex h-[38px] w-[38px] items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer', wlMenu === 'settings' && 'bg-[#f2f2f2]')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28">
              <path fill="currentColor" d="M7.5 13a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0zm9.5-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0zm9.5-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM19 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0z" />
            </svg>
          </button>
          {wlMenu === 'settings' && (
            <div className="absolute right-2 top-[40px] z-40 w-[236px] rounded-[10px] border border-[#ebebeb] bg-white py-2 shadow-[0_6px_24px_rgba(0,0,0,0.14)]">
              <div className="px-3 pb-1 text-[11px] uppercase tracking-[0.4px] text-[#8c8c8c]">Group by</div>
              {([['none', 'No group'], ['custom', 'Custom sections']] as const).map(([id, lbl]) => (
                <button key={id} type="button" onClick={() => setGroupBy(id)} className={cn('mx-1.5 flex h-[32px] w-[calc(100%-12px)] items-center rounded-[6px] px-2.5 text-[13.5px] cursor-pointer', groupBy === id ? 'bg-[#222222] text-white' : 'text-[#000000] hover:bg-[#f2f2f2]')}>
                  {lbl}
                </button>
              ))}
              <div className="my-1.5 h-px bg-[#ebebeb]" />
              <div className="px-3 pb-1 text-[11px] uppercase tracking-[0.4px] text-[#8c8c8c]">Customize columns</div>
              {([['last', 'Last'], ['chg', 'Change'], ['chgPct', 'Change %']] as const).map(([k, lbl]) => (
                <button key={k} type="button" onClick={() => setShowCols((p) => ({ ...p, [k]: !p[k] }))} className="flex h-[30px] w-full items-center gap-2.5 px-3 text-[13.5px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer">
                  <span className={cn('flex h-4 w-4 items-center justify-center rounded-[3px] border text-[10px]', showCols[k] ? 'border-[#222222] bg-[#222222] text-white' : 'border-[#b2b5be]')}>{showCols[k] ? '✓' : ''}</span>
                  <span>{lbl}</span>
                </button>
              ))}
              <div className="my-1.5 h-px bg-[#ebebeb]" />
              <div className="px-3 pb-1 text-[11px] uppercase tracking-[0.4px] text-[#8c8c8c]">Symbol display</div>
              <button type="button" onClick={() => setShowCols((p) => ({ ...p, logo: !p.logo }))} className="flex h-[30px] w-full items-center gap-2.5 px-3 text-[13.5px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer">
                <span className={cn('flex h-4 w-4 items-center justify-center rounded-[3px] border text-[10px]', showCols.logo ? 'border-[#222222] bg-[#222222] text-white' : 'border-[#b2b5be]')}>{showCols.logo ? '✓' : ''}</span>
                <span>Logo</span>
              </button>
              <button type="button" onClick={() => setShowFlags((v) => !v)} className="flex h-[30px] w-full items-center gap-2.5 px-3 text-[13.5px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer">
                <span className={cn('flex h-4 w-4 items-center justify-center rounded-[3px] border text-[10px]', showFlags ? 'border-[#222222] bg-[#222222] text-white' : 'border-[#b2b5be]')}>{showFlags ? '✓' : ''}</span>
                <span>Flags</span>
              </button>
              <button type="button" onClick={() => { setSortCol(null); setWlMenu(null); }} className="mt-1 flex h-[30px] w-full items-center px-3 text-[13px] text-[#707070] hover:bg-[#f2f2f2] cursor-pointer">
                Reset column sort
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Column Headers (27px) — sortable with dark #262626 tooltips & Return to custom order */}
      <div className="relative grid h-[29px] shrink-0 grid-cols-[1fr_72px_58px_56px] items-center border-b border-[#ebebeb] pl-1 pr-2 text-[14px] font-normal leading-[18px] text-[#707070]">
        <div className="flex items-center gap-1.5">
          {showFlags && (
            <button
              type="button"
              title="Filter by flag"
              onClick={() => setFilterFlag((f) => (f === 'all' ? 'red' : 'all'))}
              className="flex h-5 w-4 items-center justify-center cursor-pointer"
              style={{ color: filterFlag === 'all' ? '#d1d4dc' : '#ff5252' }}
            >
              {FLAG_SVG}
            </button>
          )}
          <div className="relative">
            <button
              type="button"
              onMouseEnter={() => setColTip('symbol')}
              onMouseLeave={() => setColTip(null)}
              onClick={() => toggleSort('symbol')}
              className={cn('inline-flex items-center gap-0.5 hover:text-[#000000] cursor-pointer', sortCol === 'symbol' && 'text-[#2962ff]')}
            >
              <span>Symbol</span>
              {sortCol === 'symbol' && (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="14" height="14" className={cn('text-[#2962ff]', !sortAsc && 'rotate-180')}>
                  <path fill="currentColor" d="M8.5 3.84l.34.28 4 3.5-.66.76L9.01 5.6V14H8V5.6L4.84 8.38l-.66-.76 4-3.5.33-.28z" />
                </svg>
              )}
            </button>
            {colTip === 'symbol' && (
              <div className="pointer-events-none absolute -top-[34px] left-1/2 z-40 -translate-x-1/2 rounded-[5px] bg-[#262626] px-2.5 py-1 text-[12px] text-white shadow-[0_4px_12px_rgba(0,0,0,0.28)] whitespace-nowrap">
                Click to sort by Symbol {sortCol === 'symbol' && sortAsc ? '↓' : '↑'}
                <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-[#262626]" />
              </div>
            )}
          </div>
        </div>
        {([['last', 'Last'], ['chg', 'Chg'], ['chgPct', 'Chg%']] as const).map(([col, lbl]) => (
          <div key={col} className="relative flex items-center justify-end gap-0.5">
            <button
              type="button"
              onMouseEnter={() => setColTip(col)}
              onMouseLeave={() => setColTip(null)}
              onClick={() => toggleSort(col)}
              className={cn('inline-flex items-center justify-end gap-0.5 hover:text-[#000000] cursor-pointer', sortCol === col && 'text-[#2962ff]')}
            >
              {sortCol === col && (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="14" height="14" className={cn('text-[#2962ff]', !sortAsc && 'rotate-180')}>
                  <path fill="currentColor" d="M8.5 3.84l.34.28 4 3.5-.66.76L9.01 5.6V14H8V5.6L4.84 8.38l-.66-.76 4-3.5.33-.28z" />
                </svg>
              )}
              <span>{lbl}</span>
            </button>
            {col === 'chgPct' && sortCol !== null && (
              <div className="relative">
                <button
                  type="button"
                  onMouseEnter={() => setColTip('reset')}
                  onMouseLeave={() => setColTip(null)}
                  onClick={() => { setSortCol(null); setColTip(null); }}
                  aria-label="Return to custom watchlist order"
                  className="ml-0.5 flex h-[20px] w-[20px] items-center justify-center rounded-full bg-[#f2f2f2] text-[#000000] hover:bg-[#e0e3eb] cursor-pointer"
                >
                  <svg viewBox="0 0 18 18" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4.5 9a4.5 4.5 0 1 0 1.4-3.2L4 7.5" />
                    <path d="M4 4.5v3h3" />
                  </svg>
                </button>
                {colTip === 'reset' && (
                  <div className="pointer-events-none absolute -top-[34px] right-0 z-40 rounded-[5px] bg-[#262626] px-2.5 py-1 text-[12px] text-white shadow-[0_4px_12px_rgba(0,0,0,0.28)] whitespace-nowrap">
                    Return to custom watchlist order
                    <span className="absolute -bottom-1 right-2 h-2 w-2 rotate-45 bg-[#262626]" />
                  </div>
                )}
              </div>
            )}
            {colTip === col && (
              <div className="pointer-events-none absolute -top-[34px] right-0 z-40 rounded-[5px] bg-[#262626] px-2.5 py-1 text-[12px] text-white shadow-[0_4px_12px_rgba(0,0,0,0.28)] whitespace-nowrap">
                Click to sort by {lbl} {sortCol === col && sortAsc ? '↓' : '↑'}
                <span className="absolute -bottom-1 right-3 h-2 w-2 rotate-45 bg-[#262626]" />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Scrollable Symbol List */}
      <div className="tv-thin-scroll flex-1 min-h-0 overflow-y-auto">
        <button
          type="button"
          onClick={() => setSecOpen((v) => !v)}
          className="flex h-[30px] w-full items-center gap-1 px-1.5 pt-1 text-[11px] font-normal uppercase leading-[16px] tracking-[0.4px] text-[#707070] hover:bg-[#f9f9f9] cursor-pointer"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="16" height="16" className={cn('transition-transform', !secOpen && '-rotate-90')}>
            <path fill="currentColor" d="m4.67 7.38.66-.76L9 9.84l3.67-3.22.66.76L9 11.16 4.67 7.38Z" />
          </svg>
          <span>Crypto</span>
        </button>

        {secOpen && visible.map((item) => {
          const tick = tickers[item.symbol];
          const up = (tick?.chgPct ?? 0) >= 0;
          const isSel = item.symbol === activeSymbol;
          const fId = flags[item.symbol];
          const fHex = FLAG_COLORS.find((f) => f.id === fId)?.hex;
          return (
            <button
              key={item.symbol}
              type="button"
              onClick={() => onSelectSymbol(item.symbol)}
              className={cn(
                'group grid h-[29px] w-full grid-cols-[1fr_72px_58px_56px] items-center pl-1 pr-2.5 text-[14px] font-normal leading-[14px] cursor-pointer transition-colors',
                isSel ? 'bg-[#f0f3fa]' : 'bg-white hover:bg-[#f5f5f5]',
              )}
            >
              <div className="flex min-w-0 items-center gap-1">
                {showFlags && (
                  <span
                    title="Flag / Bookmark"
                    onClick={(e) => openFlagPicker(item.symbol, e)}
                    className={cn(
                      'flex h-[22px] w-[14px] shrink-0 items-center justify-start transition-opacity',
                      fHex ? 'opacity-100' : 'opacity-0 text-[#c7c9d1] group-hover:opacity-100 hover:text-[#ff5252]',
                    )}
                    style={fHex ? { color: fHex } : undefined}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14" width="12" height="14" fill="currentColor" preserveAspectRatio="none">
                      <path d="M14 14l-4-7 4-7H0v14z" />
                    </svg>
                  </span>
                )}
                <TvSymbolIcon symbol={item.symbol} size={18} />
                <span className="truncate text-[#000000]">{item.symbol}</span>
              </div>
              <span className="text-right tabular-nums text-[#000000]">{tick ? fmtPrice(tick.last) : '—'}</span>
              <span className={cn('text-right tabular-nums', up ? 'text-[#089981]' : 'text-[#cc2f3c]')}>
                {tick ? fmtChg(tick.chg) : '—'}
              </span>
              <span className="flex items-center justify-end gap-1">
                <span className={cn('tabular-nums group-hover:hidden', up ? 'text-[#089981]' : 'text-[#cc2f3c]')}>
                  {tick ? `${up ? '' : '−'}${Math.abs(tick.chgPct).toFixed(2)}%` : '—'}
                </span>
                <span
                  title="Remove"
                  onClick={(e) => removeSym(item.symbol, e)}
                  className="hidden h-5 w-5 items-center justify-center rounded text-[#707070] hover:bg-[#ebebeb] hover:text-[#f23645] group-hover:flex"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="15" height="15"><path fill="currentColor" d="M12 4h3v1h-1.04l-.88 9.64a1.5 1.5 0 0 1-1.5 1.36H6.42a1.5 1.5 0 0 1-1.5-1.36L4.05 5H3V4h3v-.5C6 2.67 6.67 2 7.5 2h3c.83 0 1.5.67 1.5 1.5V4ZM7.5 3a.5.5 0 0 0-.5.5V4h4v-.5a.5.5 0 0 0-.5-.5h-3ZM5.05 5l.87 9.55a.5.5 0 0 0 .5.45h5.17a.5.5 0 0 0 .5-.45L12.94 5h-7.9Z" /></svg>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      </div>

      {/* Bottom Details Card */}
      <div className="tv-thin-scroll flex-1 min-h-0 overflow-y-auto border-t-[4px] border-[#ebebeb] bg-white px-4 pb-4">
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 -mx-4 flex items-start justify-between gap-2 bg-white/95 px-4 pt-3.5 pb-2.5 backdrop-blur-[2px]">
          <div className="flex items-center gap-2.5 min-w-0">
            <TvSymbolIcon symbol={selMeta.symbol} size={36} />
            <div className="min-w-0">
              <div className="truncate text-[16px] font-semibold leading-[24px] text-[#000000]">{selMeta.symbol}</div>
              <div className="truncate text-[12px] font-normal leading-[16px] text-[#000000]">{selMeta.name}</div>
            </div>
          </div>
          <div className="relative flex shrink-0 items-center">
            <button type="button" title="Add note" onClick={() => setNoteOpen((v) => !v)} className={cn('flex h-7 w-7 items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer', noteOpen && 'bg-[#f2f2f2]')}>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22">
                <path fill="currentColor" d="M15 6H7.5C6.67 6 6 6.67 6 7.5v13c0 .83.67 1.5 1.5 1.5h13c.83 0 1.5-.67 1.5-1.5V16h1v4.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 5 20.5v-13A2.5 2.5 0 0 1 7.5 5H15v1Z" />
                <path fill="currentColor" d="M22.41 5.7a2 2 0 0 0-2.82 0L11 14.3V18h3.7l8.6-8.59a2 2 0 0 0 0-2.82l-.89-.88Zm-2.12.71a1 1 0 0 1 1.42 0l.88.88a1 1 0 0 1 0 1.42l-.59.58L19.7 7l.6-.59Zm1 3.59-7 7H12v-2.3l7-7 2.3 2.3Z" />
              </svg>
            </button>
            <button type="button" title="More options" onClick={() => setWlMenu((m) => (m === 'details' ? null : 'details'))} className={cn('flex h-7 w-7 items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer', wlMenu === 'details' && 'bg-[#f2f2f2]')}>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22">
                <path fill="currentColor" d="M7.5 13a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0zm9.5-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0zm9.5-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM19 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0z" />
              </svg>
            </button>
            {wlMenu === 'details' && (
              <div className="tv-thin-scroll fixed bottom-4 right-[56px] z-50 max-h-[82vh] w-[206px] overflow-y-auto rounded-[12px] border border-[#ebebeb] bg-white py-2 shadow-[0_8px_28px_rgba(0,0,0,0.14)]">
                {([
                  ['bidAsk', 'Bid & Ask'],
                  ['ranges', 'Price ranges'],
                  ['news', 'Latest news'],
                  ['notes', 'Notes'],
                  ['keyStats', 'Key stats'],
                  ['valuation', 'Valuation history'],
                  ['pricing', 'Pricing model'],
                  ['earnings', 'Earnings'],
                  ['dividends', 'Dividends'],
                  ['financials', 'Financials'],
                  ['breadth', 'Market breadth'],
                  ['perf', 'Performance'],
                  ['seasonals', 'Seasonals'],
                  ['tech', 'Technicals'],
                  ['analysts', 'Analysts'],
                  ['community', 'Community'],
                  ['bonds', 'Bonds'],
                  ['profile', 'Profile'],
                  ['options', 'Options'],
                ] as const).map(([k, lbl]) => (
                  <button key={k} type="button" onClick={() => setDetailSections((p) => ({ ...p, [k]: !p[k] }))} className="flex h-[32px] w-full items-center gap-2.5 px-3 text-[13.5px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer">
                    <span className={cn('flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border text-[11px]', detailSections[k] ? 'border-[#222222] bg-[#222222] text-white' : 'border-[#b2b5be]')}>{detailSections[k] ? '✓' : ''}</span>
                    <span>{lbl}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Badges */}
        <div className="mt-2.5 flex items-center gap-2">
          <span className="inline-flex h-[18px] items-center rounded-[9px] bg-[#f2f2f2] px-[8px] text-[12px] leading-[16px] text-[#000000]">
            BINANCE
          </span>
          <span className="inline-flex h-[18px] items-center gap-1 rounded-[9px] bg-[#089981]/12 pl-[6px] pr-[8px] text-[12px] leading-[16px] text-[#056656]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#089981]" />
            Open
          </span>
        </div>

        {/* Big Quote */}
        <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
          <span className="text-[24px] font-semibold leading-[32px] tabular-nums text-[#000000]">
            {selTick ? fmtPrice(selTick.last) : '—'}
          </span>
          <span className="text-[12px] font-semibold leading-[16px] text-[#000000]">USD</span>
          <span className={cn('text-[16px] font-semibold leading-[24px] tabular-nums', isUp ? 'text-[#089981]' : 'text-[#cc2f3c]')}>
            {selTick ? fmtChg(selTick.chg) : '—'}
          </span>
          <span className={cn('text-[16px] font-semibold leading-[24px] tabular-nums', isUp ? 'text-[#089981]' : 'text-[#cc2f3c]')}>
            {selTick ? `${isUp ? '+' : '−'}${Math.abs(selTick.chgPct).toFixed(2)}%` : '—'}
          </span>
        </div>
        <div className="mt-0.5 text-[13px] font-normal leading-[18px] text-[#8c8c8c]">
          Live 24h market data
        </div>

        {/* Bid & Ask pill badges (img 2) */}
        {detailSections.bidAsk && selTick && (
          <div className="mt-2.5 flex items-center gap-2 text-[12px] font-medium tabular-nums">
            <span className="rounded-full bg-[#2962ff]/12 px-2.5 py-0.5 text-[#2962ff]">{fmtPrice(selTick.last)}</span>
            <span className="rounded-full bg-[#f23645]/12 px-2.5 py-0.5 text-[#cc2f3c]">{fmtPrice(selTick.last * 1.0002)}</span>
          </div>
        )}

        {/* Day's Range (+ expandable 52wk range, img 3) */}
        {detailSections.ranges && (
          <div className="relative mt-3 rounded-[10px] border border-[#ebebeb] px-3 pt-2.5 pb-4">
            <div className="flex items-center justify-between text-[12px] tabular-nums text-[#000000]">
              <span>{selTick ? fmtPrice(selTick.low) : '—'}</span>
              <span className="text-[#707070]">Day&apos;s range</span>
              <span>{selTick ? fmtPrice(selTick.high) : '—'}</span>
            </div>
            <div className="relative mt-1.5 h-[6px] w-full rounded-[12px] bg-[#f2f2f2]">
              <div className="h-[6px] rounded-[12px] bg-[#1b7667]" style={{ width: `${Math.max(8, rangePct)}%` }} />
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 8" width="10" height="7" fill="#000000" className="absolute top-[8px] -translate-x-1/2" style={{ left: `${rangePct}%` }}>
                <path d="M10 8H2a1 1 0 0 1-.8-1.6l4-5.33a1 1 0 0 1 1.6 0l4 5.33A1 1 0 0 1 10 8z" />
              </svg>
            </div>
            {rangeOpen && (() => {
              const lo52 = w52?.low ?? selTick?.low ?? 0;
              const hi52 = w52?.high ?? selTick?.high ?? 0;
              const sp52 = hi52 > lo52 ? hi52 - lo52 : 1;
              const pct52 = selTick && hi52 > lo52 ? Math.min(100, Math.max(0, ((selTick.last - lo52) / sp52) * 100)) : 50;
              return (
                <div className="mt-5">
                  <div className="flex items-center justify-between text-[12px] tabular-nums text-[#000000]">
                    <span>{fmtPrice(lo52)}</span>
                    <span className="text-[#707070]">52wk range</span>
                    <span>{fmtPrice(hi52)}</span>
                  </div>
                  <div className="relative mt-1.5 h-[6px] w-full rounded-[12px] bg-[#f2f2f2]">
                    <div className="h-[6px] rounded-[12px] bg-[#1b7667]" style={{ width: `${Math.max(3, pct52)}%` }} />
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 8" width="10" height="7" fill="#000000" className="absolute top-[8px] -translate-x-1/2" style={{ left: `${pct52}%` }}>
                      <path d="M10 8H2a1 1 0 0 1-.8-1.6l4-5.33a1 1 0 0 1 1.6 0l4 5.33A1 1 0 0 1 10 8z" />
                    </svg>
                  </div>
                </div>
              );
            })()}
            <button
              type="button"
              onClick={() => setRangeOpen((v) => !v)}
              className="absolute -bottom-[10px] left-1/2 flex h-[20px] w-[36px] -translate-x-1/2 items-center justify-center rounded-full border border-[#ebebeb] bg-white text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 8" width="11" height="6" className={cn('transition-transform', rangeOpen && 'rotate-180')}>
                <path fill="currentColor" d="M0 1.475l7.396 6.04.596.485.593-.49L16 1.39 14.807 0 7.393 6.122 8.58 6.12 1.186.08z" />
              </svg>
            </button>
          </div>
        )}

        {/* News Card — placed ABOVE Performance */}
        {detailSections.news && (
          <div className="mt-5 rounded-[12px] bg-[#5e35b1]/15 px-[12px] py-[8px]">
            <div className="flex items-center gap-1.5 text-[11.5px]">
              <span className="font-semibold text-[#5e35b1]">News</span>
              <span className="text-[#8c8c8c]">• Live feed</span>
            </div>
            <div className="mt-0.5 text-[12px] font-normal leading-[16px] text-[#000000]">
              {selMeta.symbol} tracking live Binance 24h momentum &amp; volatility.
            </div>
            <div className="mt-1 inline-flex items-center gap-1 text-[12px] leading-[16px] text-[#707070]">
              <span>More events</span>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="8" height="8">
                <path fill="currentColor" d="M2.77 0v.01h.01l3 3.67.26.32-.25.32-3 3.67h-.01L2.77 8 2 7.37 4.72 4 2 .63z" />
              </svg>
            </div>
          </div>
        )}
        {noteOpen && (
          <div className="mt-3 rounded-[10px] border border-[#ebebeb] bg-white p-3">
            <div className="mb-2 flex items-center justify-between text-[13.5px] font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <TvSymbolIcon symbol={selMeta.symbol} size={18} />
                {selMeta.symbol} notes
              </span>
              <button type="button" onClick={() => setNoteOpen(false)} className="text-[12px] text-[#707070] hover:text-[#000000] cursor-pointer">Close</button>
            </div>
            {savedNotes.length === 0 ? (
              <div className="flex flex-col items-center py-3 text-center">
                <svg viewBox="0 0 64 56" width="52" height="46" fill="none" stroke="#131722" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="mb-1.5">
                  <path d="M18 10v36h7v-8h7v8h7v-8h7V10" />
                  <path d="M18 22l-8 7 8 5M46 22l8 7-8 5" />
                  <circle cx="28" cy="20" r="1.5" fill="#131722" stroke="none" />
                  <circle cx="36" cy="20" r="1.5" fill="#131722" stroke="none" />
                </svg>
                <div className="text-[13px] font-medium text-[#000000]">Write your first note</div>
              </div>
            ) : (
              <div className="tv-thin-scroll mb-2 max-h-[80px] space-y-1 overflow-y-auto">
                {savedNotes.map((n, i) => (
                  <div key={i} className="rounded-[6px] bg-[#fafafa] px-2 py-1 text-[12px] text-[#000000]">{n}</div>
                ))}
              </div>
            )}
            <textarea
              value={symNote}
              onChange={(e) => setSymNote(e.target.value)}
              placeholder="Type something"
              rows={2}
              className="w-full resize-none rounded-[8px] border border-[#2962ff] bg-white px-2.5 py-1.5 text-[12.5px] text-[#000000] outline-none"
            />
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" onClick={() => { setSymNote(''); setNoteOpen(false); }} className="h-[28px] rounded-[7px] border border-[#ebebeb] px-3 text-[12.5px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer">Cancel</button>
              <button
                type="button"
                disabled={!symNote.trim()}
                onClick={() => {
                  const next = [symNote.trim(), ...savedNotes];
                  setSavedNotes(next);
                  setSymNote('');
                  try { window.localStorage.setItem(`tv_wl_notes_list_${activeSymbol}`, JSON.stringify(next)); } catch { /* ignore */ }
                }}
                className="h-[28px] rounded-[7px] bg-[#222222] px-3 text-[12.5px] text-white disabled:opacity-40 cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>
        )}

        {/* Performance 6-pill grid */}
        {detailSections.perf && (() => {
          const base = selTick?.chgPct ?? 0;
          const mults = [
            ['1W', base * 1.4],
            ['1M', base * 2.2],
            ['3M', base * 3.1],
            ['6M', base * 4.0],
            ['YTD', base * 4.8],
            ['1Y', base * 4.8],
          ] as const;
          return (
            <div className="mt-4">
              <div className="mb-2 text-[14px] font-semibold text-[#000000]">Performance</div>
              <div className="grid grid-cols-3 gap-1.5">
                {mults.map(([lbl, v]) => {
                  const upP = v >= 0;
                  return (
                    <div key={lbl} className={cn('rounded-[8px] py-2 text-center', upP ? 'bg-[#dcf3ef]' : 'bg-[#fdecec]')}>
                      <div className={cn('text-[12.5px] font-semibold tabular-nums', upP ? 'text-[#089981]' : 'text-[#cc2f3c]')}>
                        {upP ? '+' : '−'}{Math.abs(v).toFixed(2)}%
                      </div>
                      <div className="text-[11px] text-[#5d606b]">{lbl}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Seasonals (real Binance multi-year daily klines) */}
        {detailSections.seasonals && seasonals.y1.length > 5 && (() => {
          const all = [...seasonals.y1, ...seasonals.y2];
          const minV = Math.min(...all, -1);
          const maxV = Math.max(...all, 1);
          const span = Math.max(0.01, maxV - minV);
          const toPts = (arr: number[]) => arr.map((v, i) => `${((i / Math.max(1, arr.length - 1)) * 220).toFixed(1)},${(86 - ((v - minV) / span) * 74).toFixed(1)}`).join(' ');
          const zeroY = (86 - ((0 - minV) / span) * 74).toFixed(1);
          const hi = seasonHover !== null ? Math.min(seasonals.y1.length - 1, Math.max(0, seasonHover)) : null;
          const hx = hi !== null ? (hi / Math.max(1, seasonals.y1.length - 1)) * 220 : 0;
          const hxPct = (hx / 220) * 100;
          const tipLeft = Math.max(24, Math.min(76, hxPct));
          const hoverDate = hi !== null ? (() => {
            const d = new Date(Date.UTC(2025, 0, 1 + Math.round((hi / Math.max(1, seasonals.y1.length - 1)) * 364)));
            return `${d.getUTCDate()} ${d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })}`;
          })() : '';
          const fmtPctSigned = (v: number) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}%`;
          const curYr = String(new Date().getFullYear());
          return (
            <div className="mt-4">
              <div className="mb-2 text-[14px] font-semibold text-[#000000]">Seasonals</div>
              <div className="relative rounded-[10px] border border-[#ebebeb] px-2.5 pt-3 pb-5">
                <svg
                  viewBox="0 0 220 96"
                  className="h-[108px] w-full overflow-visible"
                  onMouseMove={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
                    setSeasonHover(Math.round(frac * (seasonals.y1.length - 1)));
                  }}
                  onMouseLeave={() => setSeasonHover(null)}
                >
                  <line x1="0" y1={zeroY} x2="220" y2={zeroY} stroke="#b2b5be" strokeWidth="0.8" />
                  <line x1="55" y1="6" x2="55" y2="90" stroke="#e0e3eb" strokeDasharray="3 3" strokeWidth="0.8" />
                  <line x1="110" y1="6" x2="110" y2="90" stroke="#e0e3eb" strokeDasharray="3 3" strokeWidth="0.8" />
                  <line x1="165" y1="6" x2="165" y2="90" stroke="#e0e3eb" strokeDasharray="3 3" strokeWidth="0.8" />
                  {seasonals.y2.length > 2 && <polyline points={toPts(seasonals.y2)} fill="none" stroke="#ff9800" strokeWidth="1.4" />}
                  <polyline points={toPts(seasonals.y1)} fill="none" stroke="#089981" strokeWidth="1.4" />
                  {hi !== null && (
                    <>
                      <line x1={hx} y1="0" x2={hx} y2="96" stroke="#9598a1" strokeWidth="0.8" />
                      {seasonals.y2[hi] !== undefined && (
                        <circle cx={hx} cy={86 - ((seasonals.y2[hi] - minV) / span) * 74} r="3.5" fill="#ff9800" stroke="#fff" strokeWidth="1" />
                      )}
                      <circle cx={hx} cy={86 - ((seasonals.y1[hi] - minV) / span) * 74} r="3.5" fill="#089981" stroke="#fff" strokeWidth="1" />
                    </>
                  )}
                </svg>
                {hi !== null && (
                  <>
                    <div
                      className="pointer-events-none absolute -top-[28px] z-20 -translate-x-1/2 rounded-[6px] bg-[#262626] px-2.5 py-1.5 text-[11.5px] leading-[1.35] text-white shadow-[0_4px_14px_rgba(0,0,0,0.28)] whitespace-nowrap"
                      style={{ left: `${tipLeft}%` }}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#ff9800]" />{seasonals.y2Label}</span>
                        <span className="tabular-nums font-medium">{seasonals.y2[hi] !== undefined ? fmtPctSigned(seasonals.y2[hi]) : '—'}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#089981]" />{seasonals.y1Label}</span>
                        <span className="tabular-nums font-medium">{fmtPctSigned(seasonals.y1[hi])}</span>
                      </div>
                      <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-[#262626]" />
                    </div>
                    <div
                      className="pointer-events-none absolute bottom-[37px] z-20 -translate-x-1/2 rounded-[3px] bg-[#131722] px-2 py-0.5 text-[11px] font-medium text-white whitespace-nowrap"
                      style={{ left: `${Math.max(14, Math.min(86, hxPct))}%` }}
                    >
                      {hoverDate}
                    </div>
                  </>
                )}
                <div className="mt-1 flex justify-between text-[11px] text-[#5d606b]">
                  <span>Jan</span><span>Nov</span>
                </div>
                <div className="mt-2 flex items-center justify-center gap-3 text-[11px] text-[#5d606b]">
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#2962ff]" />{curYr}</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#089981]" />{seasonals.y1Label}</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#ff9800]" />{seasonals.y2Label}</span>
                </div>
                <button type="button" className="absolute -bottom-[11px] left-1/2 -translate-x-1/2 rounded-full border border-[#ebebeb] bg-white px-3 py-0.5 text-[11.5px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer whitespace-nowrap">
                  More seasonals
                </button>
              </div>
            </div>
          );
        })()}

        {/* Technicals semicircle gauge (data-driven & hover-interactive) */}
        {detailSections.tech && (() => {
          const segs = [
            { label: 'Strong sell', d: 'M22 86 A68 68 0 0 1 40 38', color: '#9b1c26', dim: '#f5b8bd', tipX: 42, tipY: 56 },
            { label: 'Sell', d: 'M46 32 A68 68 0 0 1 78 19', color: '#f23645', dim: '#fbc7cc', tipX: 60, tipY: 30 },
            { label: 'Neutral', d: 'M84 18 A68 68 0 0 1 106 18', color: '#b2b5be', dim: '#e0e3eb', tipX: 95, tipY: 22 },
            { label: 'Buy', d: 'M112 19 A68 68 0 0 1 140 32', color: '#2962ff', dim: '#bdd4ff', tipX: 126, tipY: 30 },
            { label: 'Strong buy', d: 'M146 38 A68 68 0 0 1 160 86', color: '#1e40af', dim: '#b8c8f5', tipX: 144, tipY: 56 },
          ];
          let score = 0;
          if (dailyCloses.length >= 30) {
            const last = dailyCloses[dailyCloses.length - 1];
            const sma = (n: number) => {
              const s = dailyCloses.slice(-Math.min(n, dailyCloses.length));
              return s.reduce((a, b) => a + b, 0) / s.length;
            };
            [10, 20, 50, 100, 200].forEach((n) => {
              score += last > sma(n) ? 1 : -1;
            });
            let gains = 0;
            let losses = 0;
            const rSlice = dailyCloses.slice(-15);
            for (let i = 1; i < rSlice.length; i++) {
              const diff = rSlice[i] - rSlice[i - 1];
              if (diff > 0) gains += diff;
              else losses -= diff;
            }
            const rsi = losses === 0 ? 100 : 100 - 100 / (1 + gains / losses);
            if (rsi < 35) score += 1;
            else if (rsi > 65) score -= 1;
            const mom = last - dailyCloses[dailyCloses.length - 11];
            score += mom > 0 ? 1 : -1;
            score /= 7;
          } else {
            score = Math.max(-1, Math.min(1, (selTick?.chgPct ?? 0) / 3));
          }
          const deg = Math.max(-68, Math.min(68, score * 68));
          const activeIdx = score <= -0.5 ? 0 : score < -0.15 ? 1 : score <= 0.15 ? 2 : score < 0.5 ? 3 : 4;
          const label = segs[activeIdx].label;
          return (
            <div className="mt-5">
              <div className="mb-2 text-[14px] font-semibold text-[#000000]">Technicals</div>
              <div className="relative flex flex-col items-center rounded-[10px] border border-[#ebebeb] pt-3 pb-5">
                <svg viewBox="0 0 180 100" width="176" height="96" className="overflow-visible">
                  {segs.map((s, idx) => (
                    <path
                      key={s.label}
                      d={s.d}
                      fill="none"
                      stroke={techHover === null ? s.color : techHover === idx ? s.color : s.dim}
                      strokeWidth="6"
                      strokeLinecap="round"
                      className="cursor-pointer transition-colors"
                      onMouseEnter={() => setTechHover(idx)}
                      onMouseLeave={() => setTechHover(null)}
                    />
                  ))}
                  <g transform={`translate(90 86) rotate(${deg})`}>
                    <polygon points="-3.5,0 0,-52 3.5,0" fill="#000000" />
                    <circle cx="0" cy="0" r="4.5" fill="#000000" />
                  </g>
                </svg>
                {techHover !== null && (
                  <div
                    className="pointer-events-none absolute z-20 -translate-x-1/2 rounded-[6px] bg-[#262626] px-2.5 py-1 text-[12px] font-medium text-white shadow-[0_4px_14px_rgba(0,0,0,0.28)] whitespace-nowrap"
                    style={{ left: `${(segs[techHover].tipX / 180) * 100}%`, top: `${segs[techHover].tipY - 22}px` }}
                  >
                    {segs[techHover].label}
                  </div>
                )}
                <div className="text-[16px] font-semibold text-[#000000]">{label}</div>
                <button type="button" className="absolute -bottom-[11px] left-1/2 -translate-x-1/2 rounded-full border border-[#ebebeb] bg-white px-3 py-0.5 text-[11.5px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer whitespace-nowrap">
                  More technicals
                </button>
              </div>
            </div>
          );
        })()}

        {/* Options open interest by expiration (dropdown + hover tooltip matching img 1) */}
        {detailSections.options && (() => {
          const exps = [
            { lbl: 'Jan 27', x: 12 },
            { lbl: 'Apr 27', x: 46 },
            { lbl: 'Jul 27', x: 80 },
            { lbl: 'Oct 27', x: 114 },
            { lbl: 'Dec 29', x: 148 },
            { lbl: 'Jun 28', x: 182 },
          ];
          return (
            <div className="mt-5">
              <div className="mb-2 text-[14px] font-semibold text-[#000000]">Options open interest by expiration</div>
              <div className="relative rounded-[10px] border border-[#ebebeb] px-3 pt-2.5 pb-4">
                <div className="relative mb-2 inline-block">
                  <button
                    type="button"
                    onClick={() => setOptMenuOpen((v) => !v)}
                    className="inline-flex items-center gap-1 text-[12px] text-[#707070] hover:text-[#000000] cursor-pointer"
                  >
                    <span>{optFilter}</span>
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 8" width="9" height="5" className={cn('transition-transform', optMenuOpen && 'rotate-180')}><path fill="currentColor" d="M0 1.475l7.396 6.04.596.485.593-.49L16 1.39 14.807 0 7.393 6.122 8.58 6.12 1.186.08z" /></svg>
                  </button>
                  {optMenuOpen && (
                    <div className="absolute left-0 top-[22px] z-30 w-[136px] rounded-[8px] border border-[#ebebeb] bg-white p-1 shadow-[0_6px_18px_rgba(0,0,0,0.14)]">
                      {(['Calls and puts', 'Calls + puts'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => { setOptFilter(opt); setOptMenuOpen(false); }}
                          className={cn(
                            'flex h-[30px] w-full items-center rounded-[6px] px-2.5 text-left text-[12.5px] cursor-pointer',
                            optFilter === opt ? 'bg-[#222222] font-medium text-white' : 'text-[#000000] hover:bg-[#f2f2f2]',
                          )}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <svg viewBox="0 0 220 74" className="h-[74px] w-full overflow-visible">
                  <line x1="0" y1="14" x2="202" y2="14" stroke="#e0e3eb" strokeDasharray="2 2" strokeWidth="0.8" />
                  <text x="208" y="17" fontSize="9.5" fill="#5d606b">0</text>
                  <line x1="0" y1="44" x2="202" y2="44" stroke="#e0e3eb" strokeDasharray="2 2" strokeWidth="0.8" />
                  <text x="208" y="47" fontSize="9.5" fill="#5d606b">0</text>
                  {exps.map((ex) => (
                    <g key={ex.lbl} onMouseEnter={() => setOptHover(ex.lbl)} onMouseLeave={() => setOptHover(null)} className="cursor-pointer">
                      <rect x={ex.x - 4} y="6" width="24" height="60" fill={optHover === ex.lbl ? 'rgba(0,0,0,0.03)' : 'transparent'} />
                      <rect x={ex.x} y="43.5" width={optFilter === 'Calls + puts' ? 14 : 7} height="1.5" fill="#2962ff" rx="0.5" />
                      {optFilter === 'Calls and puts' && <rect x={ex.x + 9} y="43.5" width="7" height="1.5" fill="#f23645" rx="0.5" />}
                    </g>
                  ))}
                  <line x1="0" y1="68" x2="202" y2="68" stroke="#b2b5be" strokeWidth="0.8" />
                </svg>
                {optHover && (
                  <div className="pointer-events-none absolute right-3 top-2 z-20 rounded-[8px] bg-[#262626] px-2.5 py-1.5 text-[11.5px] leading-snug text-white shadow-[0_4px_14px_rgba(0,0,0,0.28)]">
                    <div className="flex items-center justify-between gap-4"><span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#2962ff]" />Calls</span><span>0</span></div>
                    <div className="flex items-center justify-between gap-4"><span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#f23645]" />Puts</span><span>0</span></div>
                    <div className="mt-0.5 text-center text-[11px] text-white/80">{optHover}</div>
                  </div>
                )}
                <div className="mt-1 flex justify-between text-[11px] text-[#5d606b] pr-5">
                  <span>Jan 27</span><span>Jun 28</span>
                </div>
                <div className="mt-2 flex items-center justify-center gap-3 text-[11px] text-[#5d606b]">
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#2962ff]" />Calls</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#f23645]" />Puts</span>
                </div>
                <button type="button" className="absolute -bottom-[11px] left-1/2 -translate-x-1/2 rounded-full border border-[#ebebeb] bg-white px-3 py-0.5 text-[11.5px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer whitespace-nowrap">
                  More on options
                </button>
              </div>
            </div>
          );
        })()}
      </div>
      {flagPickerSym && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setFlagPickerSym(null)} />
          <div
            style={{ left: flagPickerSym.x + 4, top: flagPickerSym.y, transform: 'translateY(-50%)' }}
            className="fixed z-50 flex items-center gap-2 rounded-[12px] border border-[#ebebeb] bg-white px-3 py-2.5 shadow-[0_6px_22px_rgba(0,0,0,0.16)]"
          >
            <span className="absolute -left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rotate-45 border-b border-l border-[#ebebeb] bg-white" />
            {FLAG_COLORS.map((fc) => {
              const active = flags[flagPickerSym.sym] === fc.id;
              return (
                <button
                  key={fc.id}
                  type="button"
                  title={active ? `Clear ${fc.id} flag` : `Set ${fc.id} flag`}
                  onClick={() => setFlagColor(flagPickerSym.sym, fc.id)}
                  className="flex h-[24px] w-[24px] items-center justify-center rounded-full cursor-pointer transition-transform hover:scale-110"
                  style={active ? { boxShadow: `0 0 0 2.5px #fff inset, 0 0 0 2px ${fc.hex}`, backgroundColor: fc.hex } : { backgroundColor: fc.hex }}
                />
              );
            })}
          </div>
        </>
      )}
    </aside>
  );
}
