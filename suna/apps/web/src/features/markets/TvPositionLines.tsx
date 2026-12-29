'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface PaperChartPosition {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  qty: number;
  entryPrice: number;
  slPrice: number | null;
  tpPrice: number | null;
  orderType: string;
  currency?: string;
  createdAt: number;
}

export interface PaperOrderRecord {
  orderId: string;
  symbol: string;
  side: 'Buy' | 'Sell';
  type: string;
  qty: number;
  limitPrice?: number;
  stopPrice?: number;
  fillPrice?: number;
  status: 'Filled' | 'Cancelled' | 'Rejected';
  placingTime: string;
  closingTime: string;
  leverage: string;
  margin?: number;
}

export interface PaperTradeRecord {
  orderId: string;
  symbol: string;
  side: 'Buy' | 'Sell';
  type: string;
  qty: number;
  entryPrice: number;
  exitPrice: number;
  netPnl: number;
  returnPct: number;
  closedAt: string;
  reason: 'Manual' | 'Stop Loss' | 'Take Profit' | 'Reverse';
}

export interface PaperBalanceRecord {
  time: string;
  before: number;
  after: number;
  pnl: number;
  action: string;
}

export interface PaperAccountState {
  startingBalance: number;
  balance: number;
  realizedPnl: number;
  orderHistory: PaperOrderRecord[];
  tradeHistory: PaperTradeRecord[];
  balanceHistory: PaperBalanceRecord[];
  activityLog: Array<{ time: string; text: string }>;
}

const STORAGE_KEY = 'tv_paper_positions_v1';
const ACCOUNT_KEY = 'tv_paper_account_v1';
const EVENT_NAME = 'tv-positions-updated';
const PRICE_AXIS_W = 66;
export const PAPER_START_BALANCE = 100_000;
export const PAPER_LEVERAGE = 50;

function nowLabel(): string {
  return new Date().toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function emptyAccount(): PaperAccountState {
  return {
    startingBalance: PAPER_START_BALANCE,
    balance: PAPER_START_BALANCE,
    realizedPnl: 0,
    orderHistory: [],
    tradeHistory: [],
    balanceHistory: [],
    activityLog: [],
  };
}

export function loadPaperAccount(): PaperAccountState {
  if (typeof window === 'undefined') return emptyAccount();
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    if (!raw) return emptyAccount();
    const p = JSON.parse(raw) as Partial<PaperAccountState>;
    return {
      startingBalance: Number(p.startingBalance ?? PAPER_START_BALANCE),
      balance: Number(p.balance ?? PAPER_START_BALANCE),
      realizedPnl: Number(p.realizedPnl ?? 0),
      orderHistory: Array.isArray(p.orderHistory) ? p.orderHistory : [],
      tradeHistory: Array.isArray(p.tradeHistory) ? p.tradeHistory : [],
      balanceHistory: Array.isArray(p.balanceHistory) ? p.balanceHistory : [],
      activityLog: Array.isArray(p.activityLog) ? p.activityLog : [],
    };
  } catch {
    return emptyAccount();
  }
}

export function savePaperAccount(acct: PaperAccountState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(acct));
  } catch {
    // ignore quota errors
  }
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function loadPaperPositions(): PaperChartPosition[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePaperPositions(list: PaperChartPosition[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: list }));
}

export function addPaperPosition(
  pos: Omit<PaperChartPosition, 'id' | 'createdAt'>,
): PaperChartPosition {
  const created: PaperChartPosition = {
    ...pos,
    id: `pos-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
  };
  savePaperPositions([...loadPaperPositions(), created]);
  const acct = loadPaperAccount();
  const ts = nowLabel();
  const sideLabel = created.side === 'BUY' ? 'Buy' : 'Sell';
  const tradeVal = created.qty * created.entryPrice;
  const orderId = String(Date.now()).slice(-8);
  acct.orderHistory = [
    {
      orderId,
      symbol: normSymbol(created.symbol),
      side: sideLabel,
      type: created.orderType || 'Market',
      qty: created.qty,
      fillPrice: created.entryPrice,
      status: 'Filled',
      placingTime: ts,
      closingTime: ts,
      leverage: `${PAPER_LEVERAGE}x`,
      margin: tradeVal / PAPER_LEVERAGE,
    },
    ...acct.orderHistory,
  ].slice(0, 100);
  acct.activityLog = [
    { time: ts, text: `Opened ${sideLabel} ${fmtQty(created.qty)} ${normSymbol(created.symbol)} @ ${fmtPrice(created.entryPrice)}` },
    ...acct.activityLog,
  ].slice(0, 100);
  savePaperAccount(acct);
  return created;
}

export function closePaperPosition(
  id: string,
  exitPrice: number,
  reason: PaperTradeRecord['reason'] = 'Manual',
): PaperChartPosition | null {
  const list = loadPaperPositions();
  const target = list.find((p) => p.id === id);
  if (!target) return null;
  savePaperPositions(list.filter((p) => p.id !== id));

  const dir = target.side === 'SELL' ? -1 : 1;
  const px = Number.isFinite(exitPrice) && exitPrice > 0 ? exitPrice : target.entryPrice;
  const pnl = (px - target.entryPrice) * target.qty * dir;
  const notional = target.entryPrice * target.qty;
  const retPct = notional > 0 ? (pnl / (notional / PAPER_LEVERAGE)) * 100 : 0;
  const acct = loadPaperAccount();
  const before = acct.balance;
  const after = before + pnl;
  const ts = nowLabel();
  const orderId = String(Date.now()).slice(-8);
  const sideLabel = target.side === 'SELL' ? 'Buy' : 'Sell';

  acct.balance = after;
  acct.realizedPnl += pnl;
  acct.tradeHistory = [
    {
      orderId,
      symbol: normSymbol(target.symbol),
      side: target.side === 'BUY' ? 'Buy' : 'Sell',
      type: reason,
      qty: target.qty,
      entryPrice: target.entryPrice,
      exitPrice: px,
      netPnl: pnl,
      returnPct: retPct,
      closedAt: ts,
      reason,
    },
    ...acct.tradeHistory,
  ].slice(0, 100);
  acct.orderHistory = [
    {
      orderId,
      symbol: normSymbol(target.symbol),
      side: sideLabel,
      type: reason,
      qty: target.qty,
      fillPrice: px,
      status: 'Filled',
      placingTime: ts,
      closingTime: ts,
      leverage: `${PAPER_LEVERAGE}x`,
    },
    ...acct.orderHistory,
  ].slice(0, 100);
  acct.balanceHistory = [
    {
      time: ts,
      before,
      after,
      pnl,
      action: `${reason}: ${target.side} ${fmtQty(target.qty)} ${normSymbol(target.symbol)} @ ${fmtPrice(px)}`,
    },
    ...acct.balanceHistory,
  ].slice(0, 100);
  acct.activityLog = [
    {
      time: ts,
      text: `${reason} closed ${target.side} ${fmtQty(target.qty)} ${normSymbol(target.symbol)} @ ${fmtPrice(px)} (${fmtUsd(pnl, target.currency || 'USD')})`,
    },
    ...acct.activityLog,
  ].slice(0, 100);
  savePaperAccount(acct);
  return target;
}

export function closeAllPaperPositions(priceMap: Record<string, number> = {}): void {
  const list = loadPaperPositions();
  for (const p of list) {
    const px = priceMap[normSymbol(p.symbol)] ?? p.entryPrice;
    closePaperPosition(p.id, px, 'Manual');
  }
}

export function reversePaperPosition(id: string, marketPrice: number): void {
  const closed = closePaperPosition(id, marketPrice, 'Reverse');
  if (!closed) return;
  addPaperPosition({
    symbol: closed.symbol,
    side: closed.side === 'BUY' ? 'SELL' : 'BUY',
    qty: closed.qty,
    entryPrice: marketPrice > 0 ? marketPrice : closed.entryPrice,
    slPrice: null,
    tpPrice: null,
    orderType: 'Market',
    currency: closed.currency || 'USD',
  });
}

function normSymbol(s: string): string {
  return s.replace(/^.*:/, '').toUpperCase();
}

function fmtPrice(p: number): string {
  const abs = Math.abs(p);
  const dec = abs >= 1000 ? 2 : abs >= 10 ? 2 : abs >= 1 ? 4 : 6;
  return p.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function fmtQty(q: number): string {
  const abs = Math.abs(q);
  if (abs >= 100) return Math.round(q).toLocaleString('en-US');
  if (abs >= 1) return q.toFixed(4).replace(/\.?0+$/, '');
  return q.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
}

function fmtUsd(v: number, currency = 'USD'): string {
  const sign = v > 0 ? '+' : v < 0 ? '-' : '';
  return `${sign}${Math.abs(v).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

function GripDots() {
  return (
    <svg width="6" height="10" viewBox="0 0 6 10" fill="currentColor" aria-hidden="true" className="opacity-85 shrink-0">
      <circle cx="1.5" cy="2" r="0.9" />
      <circle cx="4.5" cy="2" r="0.9" />
      <circle cx="1.5" cy="5" r="0.9" />
      <circle cx="4.5" cy="5" r="0.9" />
      <circle cx="1.5" cy="8" r="0.9" />
      <circle cx="4.5" cy="8" r="0.9" />
    </svg>
  );
}

interface TvPositionLinesProps {
  symbol: string;
  container: HTMLDivElement | null;
  getPriceToY: () => ((price: number) => number) | null;
  getPriceScale: () => { min: number; max: number; height: number } | null;
  getLastPrice: () => number | null;
  getLastBar?: () => { open: number; high: number; low: number; close: number; time?: number } | null;
  onNotify?: (msg: string) => void;
}

function checkBracketTriggers(
  sym: string,
  price: number,
  high?: number,
  low?: number,
  barTime?: number,
  onFill?: (msg: string) => void,
) {
  const hi = typeof high === 'number' && Number.isFinite(high) && high > 0 ? Math.max(high, price) : price;
  const lo = typeof low === 'number' && Number.isFinite(low) && low > 0 ? Math.min(low, price) : price;
  const currentList = loadPaperPositions();
  for (const p of currentList) {
    if (normSymbol(p.symbol) !== sym) continue;
    // Never trigger on a historical candle from before the trade was opened
    // (only apply when barTime is a close timestamp clearly predating createdAt by > 2s)
    if (typeof barTime === 'number' && Number.isFinite(barTime) && barTime > 0 && barTime < p.createdAt - 2000) {
      continue;
    }
    if (p.side === 'BUY') {
      // Conservative fill order: if a single candle touches both SL and TP, SL executes first
      const slHit = p.slPrice != null && lo <= p.slPrice;
      const tpHit = p.tpPrice != null && hi >= p.tpPrice;
      if (slHit) {
        const closed = closePaperPosition(p.id, p.slPrice!, 'Stop Loss');
        if (closed) {
          const pnl = (p.slPrice! - p.entryPrice) * p.qty;
          onFill?.(`SL hit · BUY ${fmtQty(p.qty)} ${sym} @ ${fmtPrice(p.slPrice!)} (${fmtUsd(pnl, p.currency || 'USD')})`);
        }
      } else if (tpHit) {
        const closed = closePaperPosition(p.id, p.tpPrice!, 'Take Profit');
        if (closed) {
          const pnl = (p.tpPrice! - p.entryPrice) * p.qty;
          onFill?.(`TP hit · BUY ${fmtQty(p.qty)} ${sym} @ ${fmtPrice(p.tpPrice!)} (${fmtUsd(pnl, p.currency || 'USD')})`);
        }
      }
    } else {
      const slHit = p.slPrice != null && hi >= p.slPrice;
      const tpHit = p.tpPrice != null && lo <= p.tpPrice;
      if (slHit) {
        const closed = closePaperPosition(p.id, p.slPrice!, 'Stop Loss');
        if (closed) {
          const pnl = (p.entryPrice - p.slPrice!) * p.qty;
          onFill?.(`SL hit · SELL ${fmtQty(p.qty)} ${sym} @ ${fmtPrice(p.slPrice!)} (${fmtUsd(pnl, p.currency || 'USD')})`);
        }
      } else if (tpHit) {
        const closed = closePaperPosition(p.id, p.tpPrice!, 'Take Profit');
        if (closed) {
          const pnl = (p.entryPrice - p.tpPrice!) * p.qty;
          onFill?.(`TP hit · SELL ${fmtQty(p.qty)} ${sym} @ ${fmtPrice(p.tpPrice!)} (${fmtUsd(pnl, p.currency || 'USD')})`);
        }
      }
    }
  }
}

export default function TvPositionLines({
  symbol,
  container,
  getPriceToY,
  getPriceScale,
  getLastPrice,
  getLastBar,
  onNotify,
}: TvPositionLinesProps) {
  const [positions, setPositions] = useState<PaperChartPosition[]>([]);
  const [, setTick] = useState(0);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [fillToast, setFillToast] = useState<{ msg: string; isTp: boolean } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const livePricesRef = useRef<Record<string, number>>({});
  const dragRef = useRef<{
    id: string;
    kind: 'sl' | 'tp' | 'entry';
    side: 'BUY' | 'SELL';
    entryPrice: number;
  } | null>(null);

  const showFill = (msg: string) => {
    onNotify?.(msg);
    setFillToast({ msg, isTp: msg.startsWith('TP') });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setFillToast(null), 4000);
  };

  useEffect(() => {
    const sync = () => setPositions(loadPaperPositions());
    const onPrice = (e: Event) => {
      const detail = (e as CustomEvent<{ symbol?: string; price?: number; high?: number; low?: number; time?: number }>).detail;
      if (!detail?.symbol || typeof detail.price !== 'number' || !Number.isFinite(detail.price) || detail.price <= 0) {
        return;
      }
      const sym = normSymbol(detail.symbol);
      livePricesRef.current[sym] = detail.price;
      // Auto-trigger SL / TP on every real tick & OHLC wick immediately
      checkBracketTriggers(sym, detail.price, detail.high, detail.low, detail.time, showFill);
      if (sym === normSymbol(symbol)) {
        setTick((t) => t + 1);
      }
    };
    sync();
    window.addEventListener(EVENT_NAME, sync);
    window.addEventListener('tv-paper-price', onPrice);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT_NAME, sync);
      window.removeEventListener('tv-paper-price', onPrice);
      window.removeEventListener('storage', sync);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [symbol]);

  const activeSym = normSymbol(symbol);
  const visible = positions.filter((p) => normSymbol(p.symbol) === activeSym);

  // Smoothly track chart pan/zoom/price updates + auto-trigger SL/TP + broadcast live price.
  useEffect(() => {
    let raf = 0;
    let lastSig = '';
    let lastBroadcast = 0;
    let lastBroadcastPx = 0;
    const loop = (now: number) => {
      const bar = getLastBar?.() ?? null;
      const last = bar && Number.isFinite(bar.close) && bar.close > 0 ? bar.close : getLastPrice();
      if (last != null && Number.isFinite(last) && last > 0) {
        if (now - lastBroadcast > 250 && last !== lastBroadcastPx) {
          lastBroadcast = now;
          lastBroadcastPx = last;
          window.dispatchEvent(
            new CustomEvent('tv-paper-price', {
              detail: {
                symbol: activeSym,
                price: last,
                high: bar?.high,
                low: bar?.low,
                time: bar?.time,
              },
            }),
          );
        }
        // Auto-trigger SL / TP on real OHLC candle high/low wicks (SL-first conservative fill)
        checkBracketTriggers(activeSym, last, bar?.high, bar?.low, bar?.time, showFill);
      }
      if (visible.length > 0) {
        const sc = getPriceScale();
        const p2y = getPriceToY();
        const h = container?.clientHeight ?? 0;
        const sample = p2y && visible[0] ? Math.round(p2y(visible[0].entryPrice) * 10) : 0;
        const sig = `${sc?.min?.toFixed(4)}|${sc?.max?.toFixed(4)}|${sc?.height}|${last?.toFixed(4)}|${sample}|${h}`;
        if (sig !== lastSig) {
          lastSig = sig;
          setTick((t) => t + 1);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [visible.length, activeSym, container, getPriceScale, getPriceToY, getLastPrice]);

  const toY = (price: number): number | null => {
    const p2y = getPriceToY();
    if (p2y) {
      const y = p2y(price);
      if (Number.isFinite(y)) return y;
    }
    const sc = getPriceScale();
    if (sc && sc.height > 0 && sc.max !== sc.min) {
      return ((sc.max - price) / (sc.max - sc.min)) * sc.height;
    }
    return null;
  };

  const toPrice = (localY: number): number | null => {
    const sc = getPriceScale();
    if (sc && sc.height > 0 && Number.isFinite(sc.min) && Number.isFinite(sc.max)) {
      return sc.max - (localY / sc.height) * (sc.max - sc.min);
    }
    const p2y = getPriceToY();
    const last = getLastPrice();
    if (p2y && last != null && Number.isFinite(last)) {
      const y1 = p2y(last);
      const y2 = p2y(last * 1.01);
      if (Number.isFinite(y1) && Number.isFinite(y2) && Math.abs(y2 - y1) > 0.01) {
        return last + ((localY - y1) * (last * 0.01)) / (y2 - y1);
      }
    }
    return null;
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d || !container) return;
      const rect = container.getBoundingClientRect();
      const localY = Math.max(8, Math.min(rect.height - 28, e.clientY - rect.top));
      const price = toPrice(localY);
      if (price == null || !Number.isFinite(price) || price <= 0) return;

      const list = loadPaperPositions();
      const next = list.map((p) => {
        if (p.id !== d.id) return p;
        if (d.kind === 'sl') return { ...p, slPrice: price };
        if (d.kind === 'tp') return { ...p, tpPrice: price };
        // Dragging directly from the entry pill spawns TP in profit direction or SL in loss direction.
        const isProfit = d.side === 'BUY' ? price > d.entryPrice : price < d.entryPrice;
        return isProfit ? { ...p, tpPrice: price } : { ...p, slPrice: price };
      });
      savePaperPositions(next);
    };
    const onUp = () => {
      dragRef.current = null;
      document.body.style.cursor = '';
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  });

  if (visible.length === 0 || !container) return null;

  const boxH = container.clientHeight || 600;
  const lastPrice = livePricesRef.current[activeSym] ?? getLastPrice();

  const updatePos = (id: string, patch: Partial<PaperChartPosition>) => {
    savePaperPositions(loadPaperPositions().map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const closePos = (p: PaperChartPosition) => {
    const px = lastPrice ?? p.entryPrice;
    closePaperPosition(p.id, px, 'Manual');
    onNotify?.(`Closed ${p.side} ${fmtQty(p.qty)} ${normSymbol(p.symbol)}`);
  };

  const reversePos = (p: PaperChartPosition) => {
    const price = lastPrice ?? p.entryPrice;
    reversePaperPosition(p.id, price);
    const newSide = p.side === 'BUY' ? 'SELL' : 'BUY';
    onNotify?.(`Reversed to ${newSide} ${fmtQty(p.qty)} ${normSymbol(p.symbol)} @ ${fmtPrice(price)}`);
  };

  const startDrag = (p: PaperChartPosition, kind: 'sl' | 'tp' | 'entry') => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = { id: p.id, kind, side: p.side, entryPrice: p.entryPrice };
    document.body.style.cursor = 'ns-resize';
  };

  const fontStyle: React.CSSProperties = {
    fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
    textTransform: 'none',
    fontVariant: 'normal',
    fontFeatureSettings: '"tnum" 1, "lnum" 1, "smcp" 0, "c2sc" 0',
  };

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      style={{ zIndex: 28, ...fontStyle }}
    >
      {visible.map((p) => {
        const yEntry = toY(p.entryPrice);
        if (yEntry == null || !Number.isFinite(yEntry)) return null;
        const ySl = p.slPrice != null ? toY(p.slPrice) : null;
        const yTp = p.tpPrice != null ? toY(p.tpPrice) : null;

        const isShort = p.side === 'SELL';
        const entryColor = isShort ? '#f23645' : '#089981';
        const slColor = '#f59e0b';
        const slTextColor = '#d97706';
        const tpColor = '#089981';
        const dir = isShort ? -1 : 1;
        const cur = lastPrice ?? p.entryPrice;
        const curPnl = (cur - p.entryPrice) * p.qty * dir;
        const slPnl = p.slPrice != null ? (p.slPrice - p.entryPrice) * p.qty * dir : 0;
        const tpPnl = p.tpPrice != null ? (p.tpPrice - p.entryPrice) * p.qty * dir : 0;
        const currency = p.currency || 'USD';
        const signedQty = `${isShort ? '-' : ''}${fmtQty(p.qty)}`;
        const absQty = fmtQty(p.qty);

        const inBounds = (y: number | null) => y != null && y >= -4 && y <= boxH - 18;
        const ys = [yEntry, ySl, yTp].filter((v): v is number => v != null && Number.isFinite(v));
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);

        return (
          <div key={p.id}>
            {/* Vertical bracket connector line on the right when SL or TP exists */}
            {ys.length > 1 && (
              <div
                className="pointer-events-none absolute"
                style={{
                  right: PRICE_AXIS_W + 18,
                  top: Math.max(0, minY),
                  height: Math.max(0, Math.min(boxH - 22, maxY) - Math.max(0, minY)),
                  width: 1,
                  backgroundColor: entryColor,
                  opacity: 0.75,
                }}
              />
            )}

            {/* SL Line */}
            {p.slPrice != null && inBounds(ySl) && (
              <div
                className="absolute inset-x-0"
                style={{ top: ySl! }}
                onMouseEnter={() => setHoveredId(p.id)}
                onMouseLeave={() => setHoveredId(null)}
              >
                <div
                  className="pointer-events-none absolute left-0"
                  style={{
                    right: PRICE_AXIS_W,
                    top: 0,
                    borderTop: `1px dashed ${slColor}`,
                  }}
                />
                {/* Right-axis outlined SL tag */}
                <div
                  className="pointer-events-none absolute right-0 flex items-center justify-center rounded-l-[3px] bg-white px-1 text-[11px] font-medium tabular-nums"
                  style={{
                    top: -10,
                    width: PRICE_AXIS_W,
                    height: 20,
                    border: `1px solid ${slColor}`,
                    borderRight: 'none',
                    color: slTextColor,
                  }}
                >
                  {fmtPrice(p.slPrice)}
                </div>
                {/* Connector dot */}
                <div
                  className="pointer-events-none absolute rounded-full bg-white"
                  style={{
                    right: PRICE_AXIS_W + 15.5,
                    top: -3,
                    width: 6,
                    height: 6,
                    border: `1.5px solid ${slColor}`,
                  }}
                />
                {/* Pill + Remove (−) */}
                <div
                  className="pointer-events-auto absolute flex items-center gap-1"
                  style={{ right: PRICE_AXIS_W + 28, top: -10 }}
                >
                  <button
                    type="button"
                    title="Remove Stop Loss"
                    onClick={() => updatePos(p.id, { slPrice: null })}
                    className="flex h-[20px] w-[20px] cursor-pointer items-center justify-center rounded-full bg-white transition-colors hover:bg-amber-50"
                    style={{ border: `1px solid ${slColor}`, color: slTextColor }}
                  >
                    <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.5">
                      <line x1="2" y1="5" x2="8" y2="5" />
                    </svg>
                  </button>
                  <div
                    onPointerDown={startDrag(p, 'sl')}
                    title="Drag to move Stop Loss"
                    className="flex h-[20px] cursor-ns-resize items-stretch overflow-hidden rounded-[4px] bg-white text-[11px] leading-none shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    style={{ border: `1px solid ${slColor}` }}
                  >
                    <span
                      className="flex items-center gap-1 px-1.5 font-medium text-white tabular-nums"
                      style={{ backgroundColor: slColor }}
                    >
                      <GripDots />
                      {absQty}
                    </span>
                    <span
                      className="flex items-center px-1.5 font-medium tabular-nums"
                      style={{ color: slTextColor }}
                    >
                      {fmtUsd(slPnl, currency)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* TP Line */}
            {p.tpPrice != null && inBounds(yTp) && (
              <div
                className="absolute inset-x-0"
                style={{ top: yTp! }}
                onMouseEnter={() => setHoveredId(p.id)}
                onMouseLeave={() => setHoveredId(null)}
              >
                <div
                  className="pointer-events-none absolute left-0"
                  style={{
                    right: PRICE_AXIS_W,
                    top: 0,
                    borderTop: `1px dashed ${tpColor}`,
                  }}
                />
                {/* Right-axis outlined TP tag */}
                <div
                  className="pointer-events-none absolute right-0 flex items-center justify-center rounded-l-[3px] bg-white px-1 text-[11px] font-medium tabular-nums"
                  style={{
                    top: -10,
                    width: PRICE_AXIS_W,
                    height: 20,
                    border: `1px solid ${tpColor}`,
                    borderRight: 'none',
                    color: tpColor,
                  }}
                >
                  {fmtPrice(p.tpPrice)}
                </div>
                {/* Connector dot */}
                <div
                  className="pointer-events-none absolute rounded-full bg-white"
                  style={{
                    right: PRICE_AXIS_W + 15.5,
                    top: -3,
                    width: 6,
                    height: 6,
                    border: `1.5px solid ${tpColor}`,
                  }}
                />
                {/* Pill + Remove (−) */}
                <div
                  className="pointer-events-auto absolute flex items-center gap-1"
                  style={{ right: PRICE_AXIS_W + 28, top: -10 }}
                >
                  <button
                    type="button"
                    title="Remove Take Profit"
                    onClick={() => updatePos(p.id, { tpPrice: null })}
                    className="flex h-[20px] w-[20px] cursor-pointer items-center justify-center rounded-full bg-white transition-colors hover:bg-emerald-50"
                    style={{ border: `1px solid ${tpColor}`, color: tpColor }}
                  >
                    <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.5">
                      <line x1="2" y1="5" x2="8" y2="5" />
                    </svg>
                  </button>
                  <div
                    onPointerDown={startDrag(p, 'tp')}
                    title="Drag to move Take Profit"
                    className="flex h-[20px] cursor-ns-resize items-stretch overflow-hidden rounded-[4px] bg-white text-[11px] leading-none shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    style={{ border: `1px solid ${tpColor}` }}
                  >
                    <span
                      className="flex items-center gap-1 px-1.5 font-medium text-white tabular-nums"
                      style={{ backgroundColor: tpColor }}
                    >
                      <GripDots />
                      {absQty}
                    </span>
                    <span
                      className="flex items-center px-1.5 font-medium tabular-nums"
                      style={{ color: tpColor }}
                    >
                      {fmtUsd(tpPnl, currency)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Main Entry Line */}
            {inBounds(yEntry) && (
              <div
                className="absolute inset-x-0"
                style={{ top: yEntry }}
                onMouseEnter={() => setHoveredId(p.id)}
                onMouseLeave={() => setHoveredId(null)}
              >
                <div
                  className="pointer-events-none absolute left-0"
                  style={{
                    right: PRICE_AXIS_W,
                    top: 0,
                    borderTop: `1px solid ${entryColor}`,
                  }}
                />
                {/* Right-axis solid price tag */}
                <div
                  className="pointer-events-none absolute right-0 flex items-center justify-center rounded-l-[3px] px-1 text-[11px] font-medium text-white tabular-nums"
                  style={{
                    top: -10,
                    width: PRICE_AXIS_W,
                    height: 20,
                    backgroundColor: entryColor,
                  }}
                >
                  {fmtPrice(p.entryPrice)}
                </div>
                {/* Connector dot when SL or TP attached */}
                {ys.length > 1 && (
                  <div
                    className="pointer-events-none absolute rounded-full"
                    style={{
                      right: PRICE_AXIS_W + 15.5,
                      top: -3,
                      width: 6,
                      height: 6,
                      backgroundColor: entryColor,
                    }}
                  />
                )}
                {/* Action buttons (× close, ⇅ reverse) + Split Qty/PnL pill + hover SL/TP drag tags */}
                <div
                  className="pointer-events-auto absolute flex items-center gap-1 py-6"
                  style={{ right: PRICE_AXIS_W + 28, top: -34 }}
                >
                  {hoveredId === p.id && (
                    <>
                      <button
                        type="button"
                        title="Close position"
                        onClick={() => closePos(p)}
                        className="flex h-[20px] w-[20px] cursor-pointer items-center justify-center rounded-full text-white transition-opacity hover:opacity-90"
                        style={{ backgroundColor: entryColor }}
                      >
                        <svg width="9" height="9" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                          <path d="M2 2l6 6M8 2L2 8" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        title="Reverse position"
                        onClick={() => reversePos(p)}
                        className="flex h-[20px] w-[20px] cursor-pointer items-center justify-center rounded-full bg-white transition-colors hover:bg-neutral-50"
                        style={{ border: `1px solid ${entryColor}`, color: entryColor }}
                      >
                        <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M4 2.5v7M2.5 4L4 2.5 5.5 4" />
                          <path d="M8 9.5v-7M6.5 8L8 9.5 9.5 8" />
                        </svg>
                      </button>
                    </>
                  )}
                  <div className="relative">
                    {/* Hover-revealed [⋮⋮ SL] tag (above for short, below for long) */}
                    {hoveredId === p.id && p.slPrice == null && (
                      <button
                        type="button"
                        onPointerDown={startDrag(p, 'sl')}
                        title="Drag to add Stop Loss"
                        className="absolute left-0 flex h-[19px] cursor-ns-resize items-center gap-1 rounded-[4px] border border-[#d1d4dc] bg-white px-1.5 pr-2 text-[10.5px] font-medium text-[#787b86] shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:border-[#f59e0b] hover:text-[#d97706]"
                        style={{
                          [isShort ? 'bottom' : 'top']: 25,
                          clipPath: 'polygon(0 0, calc(100% - 6px) 0, 100% 50%, calc(100% - 6px) 100%, 0 100%)',
                        }}
                      >
                        <GripDots />
                        SL
                      </button>
                    )}
                    {/* Hover-revealed [⋮⋮ TP] tag (below for short, above for long) */}
                    {hoveredId === p.id && p.tpPrice == null && (
                      <button
                        type="button"
                        onPointerDown={startDrag(p, 'tp')}
                        title="Drag to add Take Profit"
                        className="absolute left-0 flex h-[19px] cursor-ns-resize items-center gap-1 rounded-[4px] border border-[#d1d4dc] bg-white px-1.5 pr-2 text-[10.5px] font-medium text-[#787b86] shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:border-[#089981] hover:text-[#089981]"
                        style={{
                          [isShort ? 'top' : 'bottom']: 25,
                          clipPath: 'polygon(0 0, calc(100% - 6px) 0, 100% 50%, calc(100% - 6px) 100%, 0 100%)',
                        }}
                      >
                        <GripDots />
                        TP
                      </button>
                    )}
                    <div
                      onPointerDown={startDrag(p, 'entry')}
                      title="Drag up/down to set Take Profit or Stop Loss"
                      className="flex h-[20px] cursor-ns-resize items-stretch overflow-hidden rounded-[4px] bg-white text-[11px] leading-none shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                      style={{
                        border: `1px solid ${entryColor}`,
                        boxShadow:
                          hoveredId === p.id
                            ? `0 0 0 3px ${isShort ? 'rgba(242,54,69,0.14)' : 'rgba(8,153,129,0.14)'}`
                            : '0 1px 2px rgba(0,0,0,0.06)',
                      }}
                    >
                      <span
                        className="flex items-center px-1.5 font-medium text-white tabular-nums"
                        style={{ backgroundColor: entryColor }}
                      >
                        {signedQty}
                      </span>
                      <span
                        className="flex items-center px-1.5 font-medium tabular-nums"
                        style={{ color: entryColor }}
                      >
                        {fmtUsd(curPnl, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}
      {fillToast && (
        <div
          className="pointer-events-none absolute left-1/2 top-12 -translate-x-1/2 rounded-[6px] px-3 py-1.5 text-[12px] font-medium text-white shadow-md whitespace-nowrap"
          style={{
            zIndex: 40,
            backgroundColor: fillToast.isTp ? '#089981' : '#f23645',
            fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
          }}
        >
          {fillToast.msg}
        </div>
      )}
    </div>
  );
}
