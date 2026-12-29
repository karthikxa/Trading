'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Vela } from '@luxalgo/vela';
import TvOrderTicket from './TvOrderTicket';
import TvSymbolIcon from './TvSymbolIcon';
import { cn } from '@/lib/utils';

function isMarketOpen(exchange: string): boolean {
  const ex = exchange.toUpperCase();
  if (ex === 'BINANCE' || ex === 'CRYPTO' || ex === 'COINBASE' || ex === 'BYBIT' || ex === 'OKX') {
    return true;
  }
  const now = new Date();
  const partsIn = (tz: string) => {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const get = (t: string) => fmt.find((p) => p.type === t)?.value ?? '';
    return {
      day: get('weekday'),
      mins: Number(get('hour')) * 60 + Number(get('minute')),
    };
  };
  if (ex === 'NSE' || ex === 'BSE') {
    const { day, mins } = partsIn('Asia/Kolkata');
    return !['Sat', 'Sun'].includes(day) && mins >= 9 * 60 + 15 && mins < 15 * 60 + 30;
  }
  if (ex === 'MCX') {
    const { day, mins } = partsIn('Asia/Kolkata');
    return !['Sat', 'Sun'].includes(day) && mins >= 9 * 60 && mins < 23 * 60 + 30;
  }
  if (ex === 'FX_IDC' || ex === 'FX' || ex === 'OANDA' || ex === 'FOREXCOM') {
    const { day, mins } = partsIn('America/New_York');
    if (day === 'Sat') return false;
    if (day === 'Sun') return mins >= 17 * 60;
    if (day === 'Fri') return mins < 17 * 60;
    return true;
  }
  // US / default equities & indices (regular session 09:30–16:00 ET)
  const { day, mins } = partsIn('America/New_York');
  return !['Sat', 'Sun'].includes(day) && mins >= 9 * 60 + 30 && mins < 16 * 60;
}

const TF_TO_BINANCE: Record<string, string> = {
  '1': '1m',
  '3': '3m',
  '5': '5m',
  '15': '15m',
  '30': '30m',
  '60': '1h',
  '120': '2h',
  '240': '4h',
  D: '1d',
  '1D': '1d',
  W: '1w',
  '1W': '1w',
};

const SYMBOL_TITLES: Record<string, string> = {
  PAXGUSDT: 'Gold / TetherUS',
  BTCUSDT: 'Bitcoin / TetherUS',
  ETHUSDT: 'Ethereum / TetherUS',
  SOLUSDT: 'Solana / TetherUS',
  BNBUSDT: 'BNB / TetherUS',
  XRPUSDT: 'XRP / TetherUS',
};

interface OhlcState {
  t?: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v?: number;
}

interface ActiveIndItem {
  id: string;
  title: string;
  visible: boolean;
}

export interface PriceScaleSnap {
  min: number;
  max: number;
  height: number;
  log: boolean;
}

export interface TvQuickTradeBarProps {
  symbol: string;
  timeframe?: string;
  getChart?: () => Vela | null;
  getPriceToY?: () => ((price: number) => number) | null;
  getPriceScale?: () => PriceScaleSnap | null;
  getChartBox?: () => HTMLDivElement | null;
  onOpenSymbolSearch?: () => void;
}

export default function TvQuickTradeBar({
  symbol,
  timeframe = '15',
  getChart,
  getPriceToY,
  getPriceScale,
  getChartBox,
  onOpenSymbolSearch,
}: TvQuickTradeBarProps) {
  const [bid, setBid] = useState<number | null>(null);
  const [ask, setAsk] = useState<number | null>(null);
  const [resolvedExch, setResolvedExch] = useState<string | null>(null);
  const [ohlc, setOhlc] = useState<OhlcState | null>(null);
  const [hoverOhlc, setHoverOhlc] = useState<OhlcState | null>(null);
  const barsRef = useRef<OhlcState[]>([]);
  const [expanded, setExpanded] = useState(true);
  const [indList, setIndList] = useState<ActiveIndItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [ticketSide, setTicketSide] = useState<'SELL' | 'BUY'>('SELL');
  const [indMenu, setIndMenu] = useState<{ id: string; title: string; visible: boolean; left: number; top: number } | null>(null);
  const indMenuRef = useRef<HTMLDivElement | null>(null);
  const [favInds, setFavInds] = useState<string[]>([]);

  useEffect(() => {
    if (!indMenu) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (indMenuRef.current?.contains(t)) return;
      if ((t as HTMLElement)?.closest?.('[data-ind-more-btn]')) return;
      setIndMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIndMenu(null);
    };
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [indMenu]);

  useEffect(() => {
    let active = true;
    const rawUp = symbol.trim().toUpperCase();
    const isBinance =
      !rawUp.includes('.NS') &&
      !rawUp.includes('.BO') &&
      !rawUp.includes('=X') &&
      !rawUp.startsWith('^') &&
      (rawUp.endsWith('USDT') || rawUp.endsWith('USDC') || rawUp.startsWith('BINANCE:'));
    const clean = rawUp.replace(/^.*:/, '');
    const wsSymbol = clean.toLowerCase();
    const interval = TF_TO_BINANCE[timeframe] || '15m';

    if (!isBinance) {
      // Non-Binance symbol (NSE/BSE/US stocks, Forex, Indices, Futures): pull real Yahoo Finance OHLCV!
      const loadYahoo = () => {
        fetch(
          `/api/markets/yahoo?symbol=${encodeURIComponent(rawUp)}&interval=${encodeURIComponent(timeframe)}&range=max`,
          { cache: 'no-store' },
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (!active || !data?.ok || !Array.isArray(data.bars) || data.bars.length === 0) return;
            const rs = String(data.symbol || '').toUpperCase();
            if (rs.endsWith('.NS') || rs === '^NSEI' || rs === '^NSEBANK' || rs === '^CNXIT' || rs === '^INDIAVIX') {
              setResolvedExch('NSE');
            } else if (rs.endsWith('.BO') || rs === '^BSESN') {
              setResolvedExch('BSE');
            } else if (rs.endsWith('=X')) {
              setResolvedExch('FX_IDC');
            } else if (rs.endsWith('-USD')) {
              setResolvedExch('CRYPTO');
            } else if (rs.endsWith('=F')) {
              setResolvedExch('COMEX');
            } else {
              setResolvedExch('YAHOO');
            }
            const parsed: OhlcState[] = (data.bars as Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>).map((b) => ({
              t: Number(b.time),
              o: Number(b.open),
              h: Number(b.high),
              l: Number(b.low),
              c: Number(b.close),
              v: Number(b.volume ?? 0),
            }));
            barsRef.current = parsed;
            (window as unknown as { __tvLastBars?: Array<{ t?: number }> }).__tvLastBars = parsed;
            const last = parsed[parsed.length - 1];
            setOhlc(last);
            setHoverOhlc(null);
            if (Number.isFinite(last.c) && last.c > 0) {
              setBid(last.c);
              setAsk(last.c);
              window.dispatchEvent(
                new CustomEvent('tv-paper-price', { detail: { symbol: clean, price: last.c } }),
              );
            }
          })
          .catch(() => {});
      };
      loadYahoo();
      const pollId = window.setInterval(loadYahoo, 15000);
      return () => {
        active = false;
        window.clearInterval(pollId);
      };
    }

    // Seed initial live bid/ask via Binance REST bookTicker
    fetch(`https://api.binance.com/api/v3/ticker/bookTicker?symbol=${encodeURIComponent(clean)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const b = Number(data.bidPrice);
        const a = Number(data.askPrice);
        if (Number.isFinite(b) && Number.isFinite(a)) {
          setBid(b);
          setAsk(a);
        }
      })
      .catch(() => {});

    // Seed candle history (500 bars) via Binance REST klines so hover OHLC works across the chart
    fetch(
      `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(clean)}&interval=${encodeURIComponent(interval)}&limit=500`,
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((rows) => {
        if (!active || !Array.isArray(rows) || rows.length === 0) return;
        const parsed: OhlcState[] = rows.map((k: (string | number)[]) => ({
          t: Number(k[0]),
          o: Number(k[1]),
          h: Number(k[2]),
          l: Number(k[3]),
          c: Number(k[4]),
          v: Number(k[5]),
        }));
        barsRef.current = parsed;
        (window as unknown as { __tvLastBars?: Array<{ t?: number }> }).__tvLastBars = parsed;
        setOhlc(parsed[parsed.length - 1]);
      })
      .catch(() => {});

    // Combined stream: live bookTicker + live kline OHLC
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(
        `wss://stream.binance.com:9443/stream?streams=${wsSymbol}@bookTicker/${wsSymbol}@kline_${interval}`,
      );
      ws.onmessage = (evt) => {
        if (!active) return;
        try {
          const payload = JSON.parse(evt.data);
          const stream: string = payload?.stream || '';
          const msg = payload?.data;
          if (!msg) return;
          if (stream.endsWith('@bookTicker')) {
            const b = Number(msg.b);
            const a = Number(msg.a);
            if (Number.isFinite(b) && Number.isFinite(a)) {
              setBid(b);
              setAsk(a);
              const mid = (b + a) / 2;
              if (mid > 0) {
                window.dispatchEvent(
                  new CustomEvent('tv-paper-price', { detail: { symbol: clean, price: mid } }),
                );
              }
            }
          } else if (stream.includes('@kline_') && msg.k) {
            const bar: OhlcState = {
              t: Number(msg.k.t),
              o: Number(msg.k.o),
              h: Number(msg.k.h),
              l: Number(msg.k.l),
              c: Number(msg.k.c),
              v: Number(msg.k.v),
            };
            const list = barsRef.current;
            if (list.length > 0 && list[list.length - 1].t === bar.t) {
              list[list.length - 1] = bar;
            } else {
              list.push(bar);
              if (list.length > 550) list.shift();
            }
            setOhlc(bar);
            if (Number.isFinite(bar.c) && bar.c > 0) {
              window.dispatchEvent(
                new CustomEvent('tv-paper-price', {
                  detail: { symbol: clean, price: bar.c, high: bar.h, low: bar.l, open: bar.o, time: bar.t },
                }),
              );
            }
          }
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
  }, [symbol, timeframe]);

  // Update O/H/L/C readout dynamically as the cursor hovers over bars
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const box = getChartBox?.()?.getBoundingClientRect();
      const ch = getChart?.();
      const bars = barsRef.current;
      if (!box || !ch || bars.length === 0) return;
      const plotW = Math.max(1, box.width - 64);
      const localX = e.clientX - box.left;
      const localY = e.clientY - box.top;
      if (localX < 0 || localX > plotW || localY < 0 || localY > box.height - 28) {
        setHoverOhlc(null);
        return;
      }
      const vr = ch.getVisibleRange();
      if (!vr || !(vr.to > vr.from)) return;
      const targetTime = vr.from + (localX / plotW) * (vr.to - vr.from);
      let lo = 0;
      let hi = bars.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if ((bars[mid].t ?? 0) < targetTime) lo = mid + 1;
        else hi = mid;
      }
      const picked = bars[lo];
      if (picked) setHoverOhlc(picked);
    };
    const onLeave = () => setHoverOhlc(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseleave', onLeave);
    };
  }, [getChart, getChartBox]);

  // Sync active indicators list from Vela for the TradingView-style top-left legend
  useEffect(() => {
    const syncIndicators = () => {
      const ch = getChart?.();
      if (!ch) return;
      try {
        const list = ch.indicators() as unknown as Array<{
          id: string;
          title?: string;
          visible?: boolean;
          isVisible?: () => boolean;
        }>;
        setIndList(
          list.map((h) => ({
            id: h.id,
            title: h.title || h.id,
            visible: typeof h.isVisible === 'function' ? h.isVisible() : h.visible !== false,
          })),
        );
      } catch {
        // Ignore if chart not ready
      }
    };
    const timer = window.setInterval(syncIndicators, 800);
    syncIndicators();
    return () => window.clearInterval(timer);
  }, [getChart, symbol]);

  const toggleIndicatorVisibility = (id: string) => {
    const ch = getChart?.();
    if (!ch) return;
    try {
      const h = (ch.indicators() as unknown as Array<{
        id: string;
        visible?: boolean;
        setVisible?: (v: boolean) => void;
      }>).find((x) => x.id === id);
      if (h?.setVisible) {
        const cur = indList.find((x) => x.id === id)?.visible ?? true;
        h.setVisible(!cur);
        setIndList((prev) => prev.map((x) => (x.id === id ? { ...x, visible: !cur } : x)));
      }
    } catch {
      // Ignore
    }
  };

  const removeIndicator = (id: string) => {
    const ch = getChart?.();
    if (!ch) return;
    try {
      const h = (ch.indicators() as unknown as Array<{
        id: string;
        remove?: () => void;
      }>).find((x) => x.id === id);
      h?.remove?.();
      setIndList((prev) => prev.filter((x) => x.id !== id));
    } catch {
      // Ignore
    }
  };

  const formatPrice = (val: number | null) => {
    if (val === null) return '—';
    const decimals = val >= 1000 ? 2 : val >= 10 ? 3 : 5;
    return val.toFixed(decimals);
  };

  const spread =
    bid !== null && ask !== null
      ? Math.max(0, ask - bid).toFixed(bid >= 1000 ? 2 : 4)
      : '—';

  const shownOhlc = hoverOhlc ?? ohlc;
  const isUp = shownOhlc ? shownOhlc.c >= shownOhlc.o : true;
  const priceColor = isUp ? 'text-[#089981]' : 'text-[#f23645]';
  const diff = shownOhlc ? shownOhlc.c - shownOhlc.o : 0;
  const pct = shownOhlc && shownOhlc.o > 0 ? (diff / shownOhlc.o) * 100 : 0;
  const sign = diff >= 0 ? '+' : '';
  const diffText = shownOhlc
    ? `${sign}${diff.toFixed(shownOhlc.c >= 1000 ? 2 : 4)} (${sign}${pct.toFixed(2)}%)`
    : '';

  const triggerOrder = (side: 'SELL' | 'BUY', price: number | null) => {
    if (price === null) return;
    setTicketSide(side);
    setTicketOpen(true);
  };

  const rawUpSym = symbol.trim().toUpperCase();
  const displayExchange = (() => {
    if (rawUpSym.includes(':')) return rawUpSym.split(':')[0];
    if (rawUpSym.endsWith('.NS')) return 'NSE';
    if (rawUpSym.endsWith('.BO')) return 'BSE';
    if (rawUpSym.endsWith('=X')) return 'FX_IDC';
    if (rawUpSym.endsWith('USDT') || rawUpSym.endsWith('USDC')) return 'BINANCE';
    return resolvedExch || 'NSE';
  })();
  const cleanSym = rawUpSym.replace(/^.*:/, '').replace(/\.(NS|BO|P)$/, '').replace(/=X$/, '');
  const titleName = SYMBOL_TITLES[cleanSym] || cleanSym;
  const tfDisplay = timeframe === 'D' ? '1D' : timeframe === 'W' ? '1W' : timeframe;

  return (
    <div
      style={{
        fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
        textTransform: 'none',
        fontVariant: 'normal',
        fontVariantCaps: 'normal',
        fontFeatureSettings: '"smcp" 0, "c2sc" 0',
      }}
      className="pointer-events-auto absolute left-[12px] top-[8px] z-20 flex flex-col items-start gap-1 select-none"
    >
      {/* Line 1: TradingView Symbol Title + Live Green Dot Pill (clickable → Symbol Search) */}
      <div className="flex items-center gap-2 text-[16px] font-normal leading-normal text-[#000000] dark:text-white">
        <button
          type="button"
          onClick={onOpenSymbolSearch}
          title="Search symbol"
          className="flex items-center gap-2 rounded-[6px] px-1 -ml-1 hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors cursor-pointer"
        >
          <TvSymbolIcon symbol={symbol} size={18} />
          <span className="font-normal">
            {titleName} · {tfDisplay} · {displayExchange}
          </span>
        </button>
        {(() => {
          const openNow = isMarketOpen(displayExchange);
          return (
            <span
              title={openNow ? 'Market open' : 'Market closed'}
              className={cn(
                'inline-flex h-[18px] w-[26px] items-center justify-center rounded-full',
                openNow ? 'bg-[#089981]/15' : 'bg-[#f23645]/15',
              )}
            >
              <span
                className={cn(
                  'h-[8px] w-[8px] rounded-full',
                  openNow ? 'bg-[#089981]' : 'bg-[#f23645]',
                )}
              />
            </span>
          );
        })()}
      </div>

      {/* Line 2: TradingView Black O/H/L/C Labels + Colored Values */}
      {shownOhlc && (
        <div className="flex flex-wrap items-center gap-x-2 text-[13px] font-normal leading-tight tabular-nums">
          <span>
            <span className="pr-[1px] text-[#000000] dark:text-[#d1d4dc]">O</span>
            <span className={priceColor}>{formatPrice(shownOhlc.o)}</span>
          </span>
          <span>
            <span className="pr-[1px] text-[#000000] dark:text-[#d1d4dc]">H</span>
            <span className={priceColor}>{formatPrice(shownOhlc.h)}</span>
          </span>
          <span>
            <span className="pr-[1px] text-[#000000] dark:text-[#d1d4dc]">L</span>
            <span className={priceColor}>{formatPrice(shownOhlc.l)}</span>
          </span>
          <span>
            <span className="pr-[1px] text-[#000000] dark:text-[#d1d4dc]">C</span>
            <span className={priceColor}>{formatPrice(shownOhlc.c)}</span>
          </span>
          <span className={priceColor}>{diffText}</span>
        </div>
      )}

      {/* Quick Trade Buttons: SELL / Spread / BUY */}
      <div className="mt-0.5 flex items-center gap-2">
          <button
            type="button"
            data-tv-quick-trade="sell"
            onClick={() => triggerOrder('SELL', bid)}
            className="flex h-[34px] min-w-[68px] flex-col items-center justify-center rounded-[6px] bg-[#f23645] hover:bg-[#dc2635] px-[10px] pb-[2px] text-white shadow-xs transition-colors cursor-pointer active:scale-[0.98]"
          >
            <span className="text-[12px] font-semibold leading-[16px] tabular-nums">
              {formatPrice(bid)}
            </span>
            <span className="text-[11px] font-normal leading-[12px]">SELL</span>
          </button>

          <span className="min-w-[20px] text-center text-[10px] font-normal leading-[10px] text-[#000000] dark:text-[#d1d4dc] tabular-nums">
            {spread}
          </span>

          <button
            type="button"
            data-tv-quick-trade="buy"
            onClick={() => triggerOrder('BUY', ask)}
            className="flex h-[34px] min-w-[68px] flex-col items-center justify-center rounded-[6px] bg-[#2962ff] hover:bg-[#1e53e5] px-[10px] pb-[2px] text-white shadow-xs transition-colors cursor-pointer active:scale-[0.98]"
          >
            <span className="text-[12px] font-semibold leading-[16px] tabular-nums">
              {formatPrice(ask)}
            </span>
            <span className="text-[11px] font-normal leading-[12px]">BUY</span>
          </button>
        </div>

      {/* TradingView-style Indicator Legend Rows */}
      {indList.length > 0 && expanded && (
        <div className="mt-1 flex flex-col items-start gap-1">
          {indList.map((ind) => (
            <div
              key={ind.id}
              className={cn(
                'group flex h-[26px] items-center gap-2 rounded-[6px] border border-transparent px-1.5 text-[13px] font-normal text-[#131722] dark:text-[#d1d4dc] transition-colors',
                'hover:border-[#e0e3eb] hover:bg-white hover:shadow-2xs dark:hover:border-[#2a2e39] dark:hover:bg-[#1e222d]',
                !ind.visible && 'opacity-50',
              )}
            >
              <span className="truncate max-w-[220px] flex items-center gap-1.5">
                <span>{/^vol(ume)?\b/i.test(ind.title.trim()) ? 'Vol' : ind.title}</span>
                {/^vol(ume)?\b/i.test(ind.title.trim()) && shownOhlc?.v != null && Number.isFinite(shownOhlc.v) && (
                  <span className={cn('tabular-nums font-normal', priceColor)}>
                    {shownOhlc.v >= 1_000_000
                      ? `${(shownOhlc.v / 1_000_000).toFixed(2)}M`
                      : shownOhlc.v >= 1_000
                        ? `${(shownOhlc.v / 1_000).toFixed(2)}K`
                        : shownOhlc.v.toFixed(shownOhlc.v < 10 ? 2 : 0)}
                  </span>
                )}
              </span>
              <span className={cn('items-center gap-1', indMenu?.id === ind.id ? 'flex' : 'hidden group-hover:flex')}>
                <button
                  type="button"
                  title={ind.visible ? 'Hide indicator' : 'Show indicator'}
                  onClick={() => toggleIndicatorVisibility(ind.id)}
                  className="flex h-5 w-5 items-center justify-center rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    {ind.visible ? (
                      <>
                        <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z" />
                        <circle cx="12" cy="12" r="2.8" />
                      </>
                    ) : (
                      <>
                        <path d="M3 3l18 18" strokeLinecap="round" />
                        <path d="M10.6 10.6a2 2 0 002.8 2.8" />
                        <path d="M9.9 5.2A10.7 10.7 0 0112 5c6.5 0 10 7 10 7a17.6 17.6 0 01-2.5 3.6M6.6 6.6C4 8.2 2 12 2 12s3.5 6.5 10 6.5c1.5 0 2.9-.3 4.1-.8" strokeLinecap="round" />
                      </>
                    )}
                  </svg>
                </button>
                <button
                  type="button"
                  title="Indicator settings"
                  onClick={() => {
                    const ch = getChart?.();
                    const h = (ch?.indicators() as unknown as Array<{ id: string; openSettings?: () => void }>)?.find(
                      (x) => x.id === ind.id,
                    );
                    h?.openSettings?.();
                  }}
                  className="flex h-5 w-5 items-center justify-center rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M12 3l7.5 4.3v9.4L12 21l-7.5-4.3V7.3L12 3z" strokeLinejoin="round" />
                    <circle cx="12" cy="12" r="2.6" />
                  </svg>
                </button>
                <button
                  type="button"
                  title="Remove indicator"
                  onClick={() => removeIndicator(ind.id)}
                  className="flex h-5 w-5 items-center justify-center rounded hover:bg-[#f0f3fa] hover:text-[#f23645] dark:hover:bg-[#2a2e39] cursor-pointer"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <button
                  type="button"
                  data-ind-more-btn="1"
                  title="More"
                  onClick={(e) => {
                    e.stopPropagation();
                    const r = e.currentTarget.getBoundingClientRect();
                    setIndMenu((prev) =>
                      prev?.id === ind.id
                        ? null
                        : {
                            id: ind.id,
                            title: ind.title,
                            visible: ind.visible,
                            left: Math.min(r.left, window.innerWidth - 310),
                            top: Math.min(r.bottom + 4, window.innerHeight - 440),
                          },
                    );
                  }}
                  className={cn(
                    'flex h-5 w-5 items-center justify-center rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer',
                    indMenu?.id === ind.id && 'bg-[#f0f3fa] ring-1 ring-[#2962ff]',
                  )}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <circle cx="6" cy="12" r="1.5" />
                    <circle cx="12" cy="12" r="1.5" />
                    <circle cx="18" cy="12" r="1.5" />
                  </svg>
                </button>
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Collapse / Expand Chevron (only shown when indicators are added) */}
      {(indList.length > 0 || notice) && (
        <div className="flex items-center gap-2 pt-0.5">
          {indList.length > 0 && (
            <button
              type="button"
              title={expanded ? 'Hide indicators' : 'Show indicators'}
              onClick={() => setExpanded((e) => !e)}
              className="flex h-[22px] w-[28px] items-center justify-center rounded-[5px] border border-[#e0e3eb] dark:border-[#363a45] bg-white/95 dark:bg-[#1e222d]/95 text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] shadow-2xs transition-colors cursor-pointer"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className={cn('transition-transform', !expanded && 'rotate-180')}
              >
                <path d="M2.5 4.5L6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}

          {notice && (
            <span className="rounded-[6px] bg-[#131722]/90 px-2.5 py-0.5 text-[11px] font-medium text-white shadow-sm">
              {notice}
            </span>
          )}
        </div>
      )}

      <TvOrderTicket
        open={ticketOpen}
        side={ticketSide}
        symbol={symbol}
        bid={bid}
        ask={ask}
        getChart={() => getChart?.() ?? null}
        getPriceToY={() => getPriceToY?.() ?? null}
        getPriceScale={() => getPriceScale?.() ?? null}
        getChartBox={() => getChartBox?.() ?? null}
        onSideChange={setTicketSide}
        onClose={() => setTicketOpen(false)}
        onSubmit={(msg) => {
          setNotice(msg);
          window.setTimeout(() => setNotice(null), 2800);
        }}
      />

      {indMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={indMenuRef}
            style={{
              left: indMenu.left,
              top: indMenu.top,
              fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
              textTransform: 'none',
              fontVariant: 'normal',
              fontVariantCaps: 'normal',
              fontFeatureSettings: '"smcp" 0, "c2sc" 0',
              letterSpacing: '0px',
              boxShadow: '0 4px 20px rgba(0, 0, 0, 0.14)',
            }}
            className="fixed z-[260] w-[300px] overflow-hidden rounded-[12px] border border-[#e0e3eb] bg-white py-1.5 text-[14px] text-[#131722] select-none"
          >
            {(() => {
              const isVol = /^vol(ume)?\b/i.test(indMenu.title.trim());
              const isFav = favInds.includes(indMenu.id);
              const shortName = indMenu.title.length > 26 ? `${indMenu.title.slice(0, 26)}...` : indMenu.title;
              const openSettings = () => {
                const ch = getChart?.();
                const h = (ch?.indicators() as unknown as Array<{ id: string; openSettings?: () => void }>)?.find((x) => x.id === indMenu.id);
                h?.openSettings?.();
                setIndMenu(null);
              };
              const itemCls = 'flex w-full items-center gap-3 px-3.5 py-[7px] text-left hover:bg-[#f0f3fa] cursor-pointer';
              const iconCls = 'flex h-5 w-5 shrink-0 items-center justify-center text-[#131722]';
              const chev = (
                <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" className="ml-auto text-[#787b86]">
                  <path d="M4.5 2.5 8 6l-3.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              );

              return (
                <>
                  <button
                    type="button"
                    className={itemCls}
                    onClick={() => {
                      window.dispatchEvent(new CustomEvent('tv-open-alert-modal', { detail: { source: indMenu.title } }));
                      setIndMenu(null);
                    }}
                  >
                    <span className={iconCls}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                        <circle cx="12" cy="13" r="7.5" />
                        <path d="M12 9v4l2.5 1.5M5 4.5 2.5 7M19 4.5 21.5 7" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span className="truncate">Add alert on {shortName}</span>
                    <span className="ml-auto shrink-0 text-[12px] text-[#787b86]">Alt + A</span>
                  </button>

                  <button type="button" className={itemCls} onClick={() => setIndMenu(null)}>
                    <span className={iconCls}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                        <path d="M3 16l4-5 4 3 4-6 3 3" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M18 14v6M15 17h6" strokeLinecap="round" />
                      </svg>
                    </span>
                    <span className="truncate">Add indicator/strategy on {shortName}</span>
                  </button>

                  <button
                    type="button"
                    className={itemCls}
                    onClick={() => {
                      setFavInds((prev) => (prev.includes(indMenu.id) ? prev.filter((x) => x !== indMenu.id) : [...prev, indMenu.id]));
                      setIndMenu(null);
                    }}
                  >
                    <span className={iconCls}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill={isFav ? '#f59e0b' : 'none'} stroke={isFav ? '#f59e0b' : 'currentColor'} strokeWidth="1.7">
                        <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.2 1 5.9L12 17l-5.2 2.8 1-5.9-4.3-4.2 5.9-.9L12 3.5z" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span>{isFav ? 'Remove from favorites' : 'Add this indicator to favorites'}</span>
                  </button>

                  <div className="my-1 border-t border-[#f0f0f0]" />

                  <button type="button" className={itemCls} onClick={() => setIndMenu(null)}>
                    <span className={iconCls}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                        <path d="M12 4l8 4.5-8 4.5-8-4.5L12 4zM4 13l8 4.5 8-4.5M4 17l8 4.5 8-4.5" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span>Visual order</span>
                    {chev}
                  </button>

                  <button type="button" className={itemCls} onClick={() => setIndMenu(null)}>
                    <span className={iconCls} />
                    <span>Visibility on intervals</span>
                    {chev}
                  </button>

                  <button type="button" className={itemCls} onClick={() => setIndMenu(null)}>
                    <span className={iconCls}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                        <path d="M7 10l5-5 5 5M7 14l5 5 5-5M5 12h14" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span>Move to</span>
                    {chev}
                  </button>

                  <button type="button" className={itemCls} onClick={() => setIndMenu(null)}>
                    <span className={iconCls}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                        <path d="M6 19V5M6 19h13M6 5l-2.5 2.5M6 5l2.5 2.5M19 19l-2.5-2.5M19 19l-2.5 2.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span>{isVol ? 'Pin to scale (now no scale)' : 'Pin to scale (now right)'}</span>
                    {chev}
                  </button>

                  {!isVol && (
                    <>
                      <button type="button" className={itemCls} onClick={() => setIndMenu(null)}>
                        <span className={iconCls}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                            <rect x="4" y="4" width="16" height="16" rx="2" />
                            <path d="M12 8v8M9 13l3 3 3-3" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </span>
                        <span>Move tables to bottom panel</span>
                        <span className="ml-1 rounded-[4px] bg-[#ff9800] px-1.5 py-[1px] text-[10px] font-semibold tracking-wide text-white">
                          NEW
                        </span>
                      </button>

                      <div className="my-1 border-t border-[#f0f0f0]" />

                      <button type="button" className={itemCls} onClick={() => setIndMenu(null)}>
                        <span className={iconCls} />
                        <span>About this script...</span>
                      </button>

                      <button type="button" disabled className="flex w-full items-center gap-3 px-3.5 py-[7px] text-left text-[#9598a1] cursor-not-allowed">
                        <span className={iconCls} />
                        <span>Source code...</span>
                      </button>
                    </>
                  )}

                  <div className="my-1 border-t border-[#f0f0f0]" />

                  <button
                    type="button"
                    className={itemCls}
                    onClick={() => {
                      navigator.clipboard?.writeText(indMenu.title).catch(() => {});
                      setIndMenu(null);
                    }}
                  >
                    <span className={iconCls} />
                    <span>Copy</span>
                    <span className="ml-auto text-[12px] text-[#787b86]">Ctrl + C</span>
                  </button>

                  <button
                    type="button"
                    className={itemCls}
                    onClick={() => {
                      toggleIndicatorVisibility(indMenu.id);
                      setIndMenu(null);
                    }}
                  >
                    <span className={iconCls}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                        {indMenu.visible ? (
                          <>
                            <path d="M3 3l18 18" strokeLinecap="round" />
                            <path d="M9.9 5.2A10.7 10.7 0 0112 5c6.5 0 10 7 10 7a17.6 17.6 0 01-2.5 3.6M6.6 6.6C4 8.2 2 12 2 12s3.5 6.5 10 6.5c1.5 0 2.9-.3 4.1-.8" strokeLinecap="round" />
                          </>
                        ) : (
                          <>
                            <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z" />
                            <circle cx="12" cy="12" r="2.8" />
                          </>
                        )}
                      </svg>
                    </span>
                    <span>{indMenu.visible ? 'Hide' : 'Show'}</span>
                  </button>

                  <button
                    type="button"
                    className={itemCls}
                    onClick={() => {
                      removeIndicator(indMenu.id);
                      setIndMenu(null);
                    }}
                  >
                    <span className={iconCls}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                        <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span>Remove</span>
                    <span className="ml-auto text-[12px] text-[#787b86]">Del</span>
                  </button>

                  <div className="my-1 border-t border-[#f0f0f0]" />

                  <button
                    type="button"
                    className={itemCls}
                    onClick={() => {
                      window.dispatchEvent(new CustomEvent('tv-open-object-tree'));
                      setIndMenu(null);
                    }}
                  >
                    <span className={iconCls} />
                    <span>Object tree</span>
                  </button>

                  <div className="my-1 border-t border-[#f0f0f0]" />

                  <button type="button" className={itemCls} onClick={openSettings}>
                    <span className={iconCls}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                        <path d="M12 3l7.5 4.3v9.4L12 21l-7.5-4.3V7.3L12 3z" strokeLinejoin="round" />
                        <circle cx="12" cy="12" r="2.6" />
                      </svg>
                    </span>
                    <span>Settings...</span>
                  </button>
                </>
              );
            })()}
          </div>,
          document.body,
        )}
    </div>
  );
}
