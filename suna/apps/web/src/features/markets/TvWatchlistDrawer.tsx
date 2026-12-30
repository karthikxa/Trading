'use client';

import React, { useEffect, useState } from 'react';
import TvSymbolIcon from './TvSymbolIcon';
import { cn } from '@/lib/utils';

const DEFAULT_SYMBOLS = [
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
  chgPct: number;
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
  onClose: () => void;
}

const FLAG_COLORS = [
  { id: 'red', hex: '#f23645' },
  { id: 'blue', hex: '#2962ff' },
  { id: 'green', hex: '#089981' },
  { id: 'orange', hex: '#ff9800' },
] as const;

type FlagId = (typeof FLAG_COLORS)[number]['id'];

export default function TvWatchlistDrawer({
  open,
  activeSymbol,
  onSelectSymbol,
  onClose,
}: TvWatchlistDrawerProps) {
  const [tickers, setTickers] = useState<Record<string, TickerSnap>>({});
  const [flags, setFlags] = useState<Record<string, FlagId>>({});
  const [filterFlag, setFilterFlag] = useState<FlagId | 'all'>('all');

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('tv_watchlist_flags_v1');
      if (raw) setFlags(JSON.parse(raw));
    } catch { /* ignore */ }
  }, []);

  const cycleFlag = (sym: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const order: Array<FlagId | undefined> = [undefined, 'red', 'blue', 'green', 'orange'];
    setFlags((prev) => {
      const cur = prev[sym];
      const nextFlag = order[(order.indexOf(cur) + 1) % order.length];
      const next = { ...prev };
      if (nextFlag) next[sym] = nextFlag;
      else delete next[sym];
      try { window.localStorage.setItem('tv_watchlist_flags_v1', JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  useEffect(() => {
    if (!open) return;
    let active = true;

    const symList = DEFAULT_SYMBOLS.map((s) => `"${s.symbol}"`).join(',');
    fetch(`https://api.binance.com/api/v3/ticker/24hr?symbols=[${symList}]`)
      .then((r) => (r.ok ? r.json() : null))
      .then((rows) => {
        if (!active || !Array.isArray(rows)) return;
        const map: Record<string, TickerSnap> = {};
        for (const r of rows) {
          map[r.symbol] = {
            last: Number(r.lastPrice),
            chgPct: Number(r.priceChangePercent),
          };
        }
        setTickers(map);
      })
      .catch(() => {});

    const streams = DEFAULT_SYMBOLS.map((s) => `${s.symbol.toLowerCase()}@miniTicker`).join('/');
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
          const chgPct = o > 0 ? ((c - o) / o) * 100 : 0;
          setTickers((prev) => ({
            ...prev,
            [msg.s]: { last: c, chgPct },
          }));
        } catch {
          // Ignore malformed tick
        }
      };
    } catch {
      // Ignore WS errors
    }

    return () => {
      active = false;
      ws?.close();
    };
  }, [open]);

  if (!open) return null;

  return (
    <aside
      style={TV_TEXT_STYLE}
      className="relative z-30 flex w-[268px] shrink-0 flex-col border-l-[4px] border-[#f0f3fa] dark:border-[#1e222d] bg-white dark:bg-[#131722] text-[#131722] dark:text-[#d1d4dc] select-none"
    >
      {/* Header */}
      <div className="flex h-[42px] items-center justify-between border-b border-[#e0e3eb] dark:border-[#2a2e39] px-3">
        <span style={{ ...TV_TEXT_STYLE, fontWeight: 600 }} className="text-[14px]">
          Watchlist
        </span>
        <button
          type="button"
          onClick={onClose}
          title="Close Watchlist"
          className="flex h-7 w-7 items-center justify-center rounded-[4px] text-[#787b86] hover:bg-[#f0f3fa] hover:text-[#131722] dark:hover:bg-[#2a2e39] dark:hover:text-white cursor-pointer"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {/* Color Flag Filter */}
      <div className="flex items-center gap-1.5 border-b border-[#f0f3fa] dark:border-[#2a2e39] px-3 py-1.5">
        <button
          type="button"
          onClick={() => setFilterFlag('all')}
          className={cn(
            'rounded-[4px] px-1.5 py-0.5 text-[11px] font-medium cursor-pointer',
            filterFlag === 'all' ? 'bg-[#1f1f1f] text-white' : 'text-[#787b86] hover:bg-[#f0f3fa]',
          )}
        >
          All
        </button>
        {FLAG_COLORS.map((f) => (
          <button
            key={f.id}
            type="button"
            title={`Filter ${f.id}`}
            onClick={() => setFilterFlag((cur) => (cur === f.id ? 'all' : f.id))}
            className={cn(
              'flex h-5 w-5 items-center justify-center rounded-full cursor-pointer transition-transform',
              filterFlag === f.id ? 'ring-2 ring-[#1f1f1f] scale-110' : 'opacity-70 hover:opacity-100',
            )}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: f.hex }} />
          </button>
        ))}
      </div>

      {/* Column Headers */}
      <div className="grid grid-cols-[1fr_72px_58px] px-3 py-1.5 text-[11px] font-medium text-[#787b86] border-b border-[#f0f3fa] dark:border-[#2a2e39]">
        <span>Symbol</span>
        <span className="text-right">Last</span>
        <span className="text-right">Chg%</span>
      </div>

      {/* Rows */}
      <div className="flex-1 overflow-y-auto py-1">
        {DEFAULT_SYMBOLS.filter((item) => filterFlag === 'all' || flags[item.symbol] === filterFlag).map((item) => {
          const snap = tickers[item.symbol];
          const isUp = (snap?.chgPct ?? 0) >= 0;
          const active = activeSymbol.toUpperCase() === item.symbol;
          const flagHex = FLAG_COLORS.find((f) => f.id === flags[item.symbol])?.hex;
          const priceStr = snap
            ? snap.last >= 1000
              ? snap.last.toFixed(2)
              : snap.last >= 1
                ? snap.last.toFixed(3)
                : snap.last.toFixed(5)
            : '—';
          const chgStr = snap ? `${isUp ? '+' : ''}${snap.chgPct.toFixed(2)}%` : '—';

          return (
            <button
              key={item.symbol}
              type="button"
              onClick={() => onSelectSymbol(item.symbol)}
              className={cn(
                'grid w-full grid-cols-[1fr_72px_58px] items-center px-3 py-2 text-left text-[13px] transition-colors cursor-pointer',
                active
                  ? 'bg-[#f0f3fa] dark:bg-[#2a2e39] font-semibold'
                  : 'hover:bg-[#f8f9fd] dark:hover:bg-[#1e222d]',
              )}
            >
              <div className="flex items-center gap-2 min-w-0 pr-1">
                <span
                  role="button"
                  tabIndex={0}
                  title="Cycle color flag"
                  onClick={(e) => cycleFlag(item.symbol, e)}
                  className="flex h-4 w-3 shrink-0 items-center justify-center cursor-pointer"
                >
                  <span
                    className="h-2.5 w-2 rounded-[2px] border"
                    style={{
                      backgroundColor: flagHex ?? 'transparent',
                      borderColor: flagHex ?? '#d1d4dc',
                    }}
                  />
                </span>
                <TvSymbolIcon symbol={item.symbol} size={20} />
                <div className="min-w-0">
                  <div className="truncate font-semibold text-[#131722] dark:text-white leading-tight">
                    {item.symbol}
                  </div>
                  <div className="truncate text-[10px] font-normal text-[#787b86]">
                    {item.name}
                  </div>
                </div>
              </div>
              <span className="text-right text-[12px] font-medium tabular-nums">
                {priceStr}
              </span>
              <span
                className={cn(
                  'text-right text-[12px] font-medium tabular-nums',
                  snap ? (isUp ? 'text-[#089981]' : 'text-[#f23645]') : 'text-[#787b86]',
                )}
              >
                {chgStr}
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
