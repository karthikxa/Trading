'use client';

import React, { useEffect, useMemo, useState } from 'react';
import TvSymbolIcon from './TvSymbolIcon';
import { cn } from '@/lib/utils';

interface SymbolEntry {
  symbol: string;
  base: string;
  quote: string;
  kind: 'Crypto' | 'Gold' | 'Futures';
  desc?: string;
}

const SEED_SYMBOLS: SymbolEntry[] = [
  { symbol: 'PAXGUSDT', base: 'PAXG', quote: 'USDT', kind: 'Gold' },
  { symbol: 'BTCUSDT', base: 'BTC', quote: 'USDT', kind: 'Crypto' },
  { symbol: 'ETHUSDT', base: 'ETH', quote: 'USDT', kind: 'Crypto' },
  { symbol: 'SOLUSDT', base: 'SOL', quote: 'USDT', kind: 'Crypto' },
  { symbol: 'BNBUSDT', base: 'BNB', quote: 'USDT', kind: 'Crypto' },
  { symbol: 'XRPUSDT', base: 'XRP', quote: 'USDT', kind: 'Crypto' },
  { symbol: 'DOGEUSDT', base: 'DOGE', quote: 'USDT', kind: 'Crypto' },
  { symbol: 'ADAUSDT', base: 'ADA', quote: 'USDT', kind: 'Crypto' },
  { symbol: 'AVAXUSDT', base: 'AVAX', quote: 'USDT', kind: 'Crypto' },
  { symbol: 'LINKUSDT', base: 'LINK', quote: 'USDT', kind: 'Crypto' },
];

export interface TvSymbolSearchModalProps {
  open: boolean;
  initialQuery?: string;
  onClose: () => void;
  onSelect: (symbol: string) => void;
}

export default function TvSymbolSearchModal({
  open,
  initialQuery = '',
  onClose,
  onSelect,
}: TvSymbolSearchModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<'All' | 'Crypto' | 'Gold' | 'Futures'>('All');
  const [catalog, setCatalog] = useState<SymbolEntry[]>(SEED_SYMBOLS);

  useEffect(() => {
    if (open) setQuery(initialQuery);
  }, [open, initialQuery]);

  useEffect(() => {
    if (!open || catalog.length > SEED_SYMBOLS.length) return;
    let active = true;
    const spotReq = fetch('https://api.binance.com/api/v3/exchangeInfo?permissions=SPOT')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    const futReq = fetch('https://fapi.binance.com/fapi/v1/exchangeInfo')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    Promise.all([spotReq, futReq]).then(([spotData, futData]) => {
      if (!active) return;
      const rows: SymbolEntry[] = [];
      if (Array.isArray(spotData?.symbols)) {
        for (const s of spotData.symbols as { status?: string; quoteAsset?: string; symbol: string; baseAsset: string }[]) {
          if (s.status !== 'TRADING') continue;
          if (!['USDT', 'USDC', 'TRY'].includes(s.quoteAsset || '')) continue;
          rows.push({
            symbol: s.symbol,
            base: s.baseAsset,
            quote: s.quoteAsset || 'USDT',
            kind: s.baseAsset === 'PAXG' || s.baseAsset === 'XAUT' ? 'Gold' : 'Crypto',
          });
        }
      }
      if (Array.isArray(futData?.symbols)) {
        for (const s of futData.symbols as { status?: string; contractType?: string; quoteAsset?: string; symbol: string; baseAsset: string }[]) {
          if (s.status !== 'TRADING' || s.contractType !== 'PERPETUAL') continue;
          rows.push({
            symbol: `${s.symbol}.P`,
            base: s.baseAsset,
            quote: s.quoteAsset || 'USDT',
            kind: 'Futures',
            desc: `${s.baseAsset} / ${s.quoteAsset || 'USDT'} Perpetual`,
          });
        }
      }
      if (rows.length) setCatalog(rows);
    });
    return () => {
      active = false;
    };
  }, [open, catalog.length]);

  const results = useMemo(() => {
    const q = query.trim().toUpperCase();
    return catalog
      .filter((s) => (filter === 'All' ? true : s.kind === filter))
      .filter((s) => !q || s.symbol.includes(q) || s.base.includes(q))
      .slice(0, 60);
  }, [catalog, filter, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-transparent"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Symbol Search"
        style={{
          fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
          textTransform: 'none',
          fontVariant: 'normal',
          fontVariantCaps: 'normal',
          fontFeatureSettings: '"smcp" 0, "c2sc" 0',
        }}
        className="flex h-[620px] max-h-[88vh] w-[820px] max-w-[94vw] flex-col overflow-hidden rounded-[20px] bg-white dark:bg-[#1e222d] text-[#131722] dark:text-[#d1d4dc] shadow-2xl select-none"
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 border-b border-[#e0e3eb] dark:border-[#2a2e39] px-5 py-3.5">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-[#787b86] shrink-0">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
          </svg>
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && results[0]) {
                onSelect(results[0].symbol);
                onClose();
              }
            }}
            placeholder="Symbol, ISIN, or CUSIP (e.g. PAXGUSDT, BTCUSDT)"
            style={{ textTransform: 'none', fontVariant: 'normal', fontFeatureSettings: '"smcp" 0, "c2sc" 0' }}
            className="flex-1 bg-transparent text-[16px] font-medium outline-none placeholder:text-[#9c9c9c]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-[13px] text-[#787b86] hover:text-[#131722] cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-2 px-5 py-2.5 border-b border-[#f0f3fa] dark:border-[#2a2e39]">
          {(['All', 'Crypto', 'Gold', 'Futures'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={cn(
                'h-[30px] rounded-full px-4 text-[14px] font-medium transition-colors cursor-pointer',
                filter === cat
                  ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                  : 'bg-[#f0f3fa] text-[#131722] hover:bg-[#e3e7f0] dark:bg-[#2a2e39] dark:text-[#d1d4dc]',
              )}
            >
              <span style={{ textTransform: 'none', fontVariant: 'normal', fontFeatureSettings: '"smcp" 0, "c2sc" 0' }}>
                {cat}
              </span>
            </button>
          ))}
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto py-1">
          {results.map((item) => (
            <button
              key={item.symbol}
              type="button"
              onClick={() => {
                onSelect(item.symbol);
                onClose();
              }}
              className="flex w-full items-center justify-between px-5 py-2.5 hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <TvSymbolIcon symbol={item.symbol} size={32} />
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[#131722] dark:text-white leading-tight">
                    {item.symbol}
                  </div>
                  <div className="flex items-center gap-1.5 text-[12px] text-[#787b86]">
                    <span>{item.desc || `${item.base} / ${item.quote}`}</span>
                    <span className="rounded bg-[#f0f3fa] dark:bg-[#2a2e39] px-1.5 py-0 text-[9px] font-semibold uppercase tracking-wide text-[#5d606b] dark:text-[#b2b5be]">
                      {item.kind === 'Gold' ? 'SPOT GOLD' : item.kind === 'Futures' ? 'FUTURES' : 'SPOT CRYPTO'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  style={{ textTransform: 'none', fontVariant: 'normal', fontFeatureSettings: '"smcp" 0, "c2sc" 0' }}
                  className="text-[13px] font-normal text-[#131722] dark:text-[#d1d4dc]"
                >
                  Binance
                </span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#f0b90b] text-[#131722]">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 3l3.1 3.1-3.1 3.1-3.1-3.1L12 3zm0 11.8l3.1 3.1L12 21l-3.1-3.1 3.1-3.1zM3 12l3.1-3.1L9.2 12l-3.1 3.1L3 12zm11.8 0l3.1-3.1L21 12l-3.1 3.1-3.1-3.1zM12 10.2l1.8 1.8-1.8 1.8-1.8-1.8 1.8-1.8z" />
                  </svg>
                </span>
              </div>
            </button>
          ))}
          {results.length === 0 && (
            <div className="py-12 text-center text-[13px] text-[#787b86]">
              No matching Binance USDT symbols.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
