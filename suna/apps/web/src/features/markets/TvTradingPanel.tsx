'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import {
  PAPER_LEVERAGE,
  closeAllPaperPositions,
  closePaperPosition,
  loadPaperAccount,
  loadPaperPositions,
  type PaperBalanceRecord,
  type PaperTradeRecord,
} from './TvPositionLines';
import { TvStrategyTesterBody, type BacktestBar } from './TvStrategyTester';
import { loadSavedScripts, type SavedPineScript } from './TvPineEditor';

const PANEL_TABS = [
  'Positions',
  'Orders',
  'Order history',
  'Balance history',
  'Activity log',
  'Trade history',
  'Analytics',
] as const;

type PanelTab = (typeof PANEL_TABS)[number];
type HistoryFilter = 'All' | 'Filled' | 'Cancelled' | 'Rejected';

interface PositionRow {
  id?: string;
  symbol: string;
  side: 'Long' | 'Short';
  qty: number;
  avgPrice: number;
  tp?: number;
  sl?: number;
  lastPrice: number;
  unrealizedPnl: number;
  unrealizedPct: number;
  tradeValue: number;
  marketValue: number;
  leverage: string;
  margin: number;
  expiration?: string;
}

interface ActiveBracketOrderRow {
  id: string;
  symbol: string;
  side: 'Buy' | 'Sell';
  type: 'Take profit' | 'Stop loss';
  qty: number;
  triggerPrice: number;
  status: string;
}

interface OrderHistoryRow {
  symbol: string;
  side: 'Buy' | 'Sell';
  type: string;
  qty: number;
  limitPrice?: number;
  stopPrice?: number;
  fillPrice?: number;
  status: 'Filled' | 'Cancelled' | 'Rejected';
  commission?: number;
  placingTime: string;
  closingTime: string;
  orderId: string;
  levelId?: string;
  leverage: string;
  margin?: number;
}

const TV_TEXT_STYLE: React.CSSProperties = {
  fontFamily: '"Trebuchet MS", Arial, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
  letterSpacing: '0px',
};

const POS_COLS = [
  { key: 'side', label: 'Side' },
  { key: 'qty', label: 'Quantity' },
  { key: 'avgPrice', label: 'Avg fill price' },
  { key: 'tp', label: 'Take profit' },
  { key: 'sl', label: 'Stop loss' },
  { key: 'lastPrice', label: 'Last price' },
  { key: 'unrealizedPnl', label: 'Unrealized PnL' },
  { key: 'unrealizedPct', label: 'Unrealized PnL %' },
  { key: 'tradeValue', label: 'Trade value' },
  { key: 'marketValue', label: 'Market value' },
  { key: 'leverage', label: 'Leverage' },
  { key: 'margin', label: 'Margin' },
  { key: 'expiration', label: 'Expiration date' },
] as const;

type PosColKey = (typeof POS_COLS)[number]['key'];

export interface TvTradingPanelProps {
  symbol?: string;
  onOpenSettings?: () => void;
  onOpenBrokers?: () => void;
  getBars?: () => BacktestBar[];
}

export default function TvTradingPanel({
  symbol,
  onOpenSettings,
  onOpenBrokers,
  getBars,
}: TvTradingPanelProps) {
  const [activeLane, setActiveLane] = useState<'strategy' | 'broker'>('broker');
  const [userScripts, setUserScripts] = useState<SavedPineScript[]>([]);
  const [stratId, setStratId] = useState<string>('');
  const [stratMenuOpen, setStratMenuOpen] = useState(false);
  const stratMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sync = () => {
      const list = loadSavedScripts().filter((s) => s.active !== false && s.code?.trim());
      setUserScripts(list);
      setStratId((prev) => (list.some((s) => s.id === prev) ? prev : list[0]?.id ?? ''));
      if (list.length === 0) setActiveLane((lane) => (lane === 'strategy' ? 'broker' : lane));
    };
    sync();
    window.addEventListener('tv-scripts-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('tv-scripts-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const activeScript = userScripts.find((s) => s.id === stratId) ?? userScripts[0] ?? null;
  const [expanded, setExpanded] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [panelHeight, setPanelHeight] = useState(320);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ startY: number; startH: number } | null>(null);

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem('tv_trading_panel_height_v1'));
      if (Number.isFinite(saved) && saved >= 240 && saved <= 900) setPanelHeight(saved);
    } catch {}
  }, []);

  const startResize = (e: React.PointerEvent) => {
    if (maximized) return;
    e.preventDefault();
    setDragging(true);
    document.body.style.cursor = 'ns-resize';
    dragRef.current = { startY: e.clientY, startH: expanded ? panelHeight : 42 };
    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      const nextH = dragRef.current.startH + (dragRef.current.startY - ev.clientY);
      const maxH = Math.max(220, window.innerHeight - 104);
      if (nextH < 68) {
        setExpanded(false);
      } else {
        setExpanded(true);
        const clamped = Math.min(maxH, Math.max(120, nextH));
        setPanelHeight(clamped);
      }
    };
    const onUp = () => {
      setDragging(false);
      document.body.style.cursor = '';
      setPanelHeight((cur) => {
        try { localStorage.setItem('tv_trading_panel_height_v1', String(Math.round(cur))); } catch {}
        return cur;
      });
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  const [activeTab, setActiveTab] = useState<PanelTab>('Positions');
  const [hideBalances, setHideBalances] = useState(false);
  const [dhanConnected, setDhanConnected] = useState(false);
  const [dhanClientId, setDhanClientId] = useState<string | null>(null);
  const [brokerMode, setBrokerMode] = useState<'paper' | 'dhan'>('paper');
  const [brokerMenuOpen, setBrokerMenuOpen] = useState(false);
  const [histFilterOpen, setHistFilterOpen] = useState(false);
  const [histFilter, setHistFilter] = useState<HistoryFilter>('All');
  const [scaleMenuOpen, setScaleMenuOpen] = useState(false);
  const [perfScale, setPerfScale] = useState<'Regular' | 'Percent'>('Regular');
  const [perfMax, setPerfMax] = useState(false);
  const [perfHoverX, setPerfHoverX] = useState<number | null>(null);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [colMenuPos, setColMenuPos] = useState({ right: 16, bottom: 80 });
  const [visibleCols, setVisibleCols] = useState<Record<PosColKey, boolean>>({
    side: true, qty: true, avgPrice: true, tp: true, sl: true, lastPrice: true,
    unrealizedPnl: true, unrealizedPct: true, tradeValue: true, marketValue: true,
    leverage: true, margin: true, expiration: true,
  });
  const colMenuRef = useRef<HTMLDivElement | null>(null);
  const [funds, setFunds] = useState({ balance: 100000, realized: 0, unrealized: 0, margin: 0, avail: 100000 });
  const [positions, setPositions] = useState<PositionRow[]>([]);
  const [activeOrders, setActiveOrders] = useState<ActiveBracketOrderRow[]>([]);
  const [orders, setOrders] = useState<OrderHistoryRow[]>([]);
  const [tradeHistory, setTradeHistory] = useState<PaperTradeRecord[]>([]);
  const [balanceHistory, setBalanceHistory] = useState<PaperBalanceRecord[]>([]);
  const [activityLog, setActivityLog] = useState<Array<{ time: string; text: string }>>([]);
  const livePricesRef = useRef<Record<string, number>>({});

  const brokerMenuRef = useRef<HTMLDivElement | null>(null);
  const histMenuRef = useRef<HTMLDivElement | null>(null);
  const scaleMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (stratMenuOpen && !stratMenuRef.current?.contains(t) && !(t as HTMLElement)?.closest?.('[data-tv-strat-btn]')) setStratMenuOpen(false);
      if (brokerMenuOpen && !brokerMenuRef.current?.contains(t) && !(t as HTMLElement)?.closest?.('[data-tv-broker-btn]')) setBrokerMenuOpen(false);
      if (histFilterOpen && !histMenuRef.current?.contains(t) && !(t as HTMLElement)?.closest?.('[data-tv-hist-filter]')) setHistFilterOpen(false);
      if (scaleMenuOpen && !scaleMenuRef.current?.contains(t) && !(t as HTMLElement)?.closest?.('[data-tv-perf-gear]')) setScaleMenuOpen(false);
      if (colMenuOpen && !colMenuRef.current?.contains(t) && !(t as HTMLElement)?.closest?.('[data-tv-col-btn]')) setColMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown, true);
    return () => window.removeEventListener('mousedown', onDown, true);
  }, [stratMenuOpen, brokerMenuOpen, histFilterOpen, scaleMenuOpen, colMenuOpen]);

  useEffect(() => {
    try {
      const savedMode = localStorage.getItem('tv_panel_broker_mode_v1');
      if (savedMode === 'dhan' || savedMode === 'paper') setBrokerMode(savedMode);
      else if (loadPaperPositions().length > 0) setBrokerMode('paper');
    } catch {}
  }, []);

  const selectBrokerMode = (mode: 'paper' | 'dhan') => {
    setBrokerMode(mode);
    setBrokerMenuOpen(false);
    try { localStorage.setItem('tv_panel_broker_mode_v1', mode); } catch {}
  };

  useEffect(() => {
    let active = true;
    const refreshPaper = () => {
      const paperList = loadPaperPositions();
      const acct = loadPaperAccount();
      const priceMap = livePricesRef.current;
      const rows: PositionRow[] = paperList.map((p) => {
        const symKey = p.symbol.replace(/^.*:/, '').toUpperCase();
        const ltp = priceMap[symKey] ?? p.entryPrice;
        const dir = p.side === 'SELL' ? -1 : 1;
        const unrl = (ltp - p.entryPrice) * p.qty * dir;
        const tradeVal = p.qty * p.entryPrice;
        const marginVal = tradeVal / PAPER_LEVERAGE;
        return {
          id: p.id,
          symbol: symKey,
          side: p.side === 'BUY' ? 'Long' : 'Short',
          qty: p.qty,
          avgPrice: p.entryPrice,
          tp: p.tpPrice ?? undefined,
          sl: p.slPrice ?? undefined,
          lastPrice: ltp,
          unrealizedPnl: unrl,
          unrealizedPct: marginVal > 0 ? (unrl / marginVal) * 100 : 0,
          tradeValue: tradeVal,
          marketValue: p.qty * ltp,
          leverage: `${PAPER_LEVERAGE}x`,
          margin: marginVal,
        };
      });
      const bracketRows: ActiveBracketOrderRow[] = [];
      for (const p of paperList) {
        const symKey = p.symbol.replace(/^.*:/, '').toUpperCase();
        const closeSide: 'Buy' | 'Sell' = p.side === 'BUY' ? 'Sell' : 'Buy';
        if (p.tpPrice != null) {
          bracketRows.push({
            id: `${p.id}-tp`,
            symbol: symKey,
            side: closeSide,
            type: 'Take profit',
            qty: p.qty,
            triggerPrice: p.tpPrice,
            status: 'Working',
          });
        }
        if (p.slPrice != null) {
          bracketRows.push({
            id: `${p.id}-sl`,
            symbol: symKey,
            side: closeSide,
            type: 'Stop loss',
            qty: p.qty,
            triggerPrice: p.slPrice,
            status: 'Working',
          });
        }
      }
      const totalUnrl = rows.reduce((s, r) => s + r.unrealizedPnl, 0);
      const totalMargin = rows.reduce((s, r) => s + r.margin, 0);
      setPositions(rows);
      setActiveOrders(bracketRows);
      setOrders(acct.orderHistory);
      setTradeHistory(acct.tradeHistory);
      setBalanceHistory(acct.balanceHistory);
      setActivityLog(acct.activityLog);
      setFunds({
        balance: acct.balance,
        realized: acct.realizedPnl,
        unrealized: totalUnrl,
        margin: totalMargin,
        avail: Math.max(0, acct.balance + totalUnrl - totalMargin),
      });
    };
    const sync = async () => {
      try {
        const st = await fetch('/api/dhan/auth/status', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({ connected: false }));
        if (!active) return;
        const conn = Boolean(st?.connected);
        setDhanConnected(conn);
        setDhanClientId(st?.clientId || null);
        const showDhan = conn && brokerMode === 'dhan';
        if (showDhan) {
          const [fRes, pRes, oRes] = await Promise.all([
            fetch('/api/dhan?action=funds', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
            fetch('/api/dhan?action=positions', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
            fetch('/api/dhan?action=orders', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
          ]);
          if (!active) return;
          if (fRes?.ok && fRes.data) {
            const avail = Number(fRes.data.availabelBalance ?? 0);
            const used = Number(fRes.data.utilizedAmount ?? 0);
            setFunds((p) => ({ ...p, balance: avail + used, margin: used, avail }));
          }
          if (pRes?.ok && Array.isArray(pRes.data)) {
            const rows: PositionRow[] = pRes.data
              .filter((r: Record<string, unknown>) => Number(r.netQty ?? 0) !== 0)
              .map((r: Record<string, unknown>) => {
                const netQty = Number(r.netQty ?? 0);
                const avg = netQty >= 0 ? Number(r.buyAvg ?? r.costPrice ?? 0) : Number(r.sellAvg ?? r.costPrice ?? 0);
                const ltp = Number(r.ltp ?? avg);
                const unrl = Number(r.unrealizedProfit ?? 0);
                const val = Math.abs(netQty * avg);
                return {
                  symbol: String(r.tradingSymbol ?? r.securityId ?? symbol ?? ''),
                  side: netQty >= 0 ? 'Long' : 'Short',
                  qty: Math.abs(netQty),
                  avgPrice: avg,
                  lastPrice: ltp,
                  unrealizedPnl: unrl,
                  unrealizedPct: val > 0 ? (unrl / val) * 100 : 0,
                  tradeValue: val,
                  marketValue: Math.abs(netQty * ltp),
                  leverage: '1x',
                  margin: val,
                  expiration: String(r.drvExpiryDate ?? ''),
                };
              });
            setPositions(rows);
            setFunds((p) => ({ ...p, unrealized: rows.reduce((s, r) => s + r.unrealizedPnl, 0) }));
          }
          if (oRes?.ok && Array.isArray(oRes.data)) {
            const mapped: OrderHistoryRow[] = oRes.data.map((o: Record<string, unknown>) => {
              const rawStatus = String(o.orderStatus ?? '').toUpperCase();
              const status: 'Filled' | 'Cancelled' | 'Rejected' =
                rawStatus.includes('TRADED') || rawStatus.includes('FILLED')
                  ? 'Filled'
                  : rawStatus.includes('REJECT')
                    ? 'Rejected'
                    : 'Cancelled';
              return {
                symbol: String(o.tradingSymbol ?? o.securityId ?? ''),
                side: String(o.transactionType ?? '').toUpperCase() === 'SELL' ? 'Sell' : 'Buy',
                type: String(o.orderType ?? 'Market'),
                qty: Number(o.quantity ?? 0),
                limitPrice: Number(o.price ?? 0) || undefined,
                stopPrice: Number(o.triggerPrice ?? 0) || undefined,
                fillPrice: Number(o.averageTradedPrice ?? 0) || undefined,
                status,
                placingTime: String(o.createTime ?? ''),
                closingTime: String(o.updateTime ?? o.createTime ?? ''),
                orderId: String(o.orderId ?? ''),
                leverage: '1x',
              };
            });
            setOrders(mapped);
            setActivityLog(
              mapped.slice(0, 20).map((m) => ({
                time: m.closingTime || m.placingTime,
                text: `Order ${m.orderId} ${m.status.toLowerCase()}: ${m.side} ${m.qty} ${m.symbol}`,
              })),
            );
          }
        } else {
          refreshPaper();
        }
      } catch { /* ignore */ }
    };
    const onPaperChange = () => {
      if (loadPaperPositions().length > 0 && brokerMode !== 'paper') {
        setBrokerMode('paper');
        try { localStorage.setItem('tv_panel_broker_mode_v1', 'paper'); } catch {}
      }
      refreshPaper();
    };
    const onPrice = (e: Event) => {
      const detail = (e as CustomEvent<{ symbol?: string; price?: number }>).detail;
      if (detail?.symbol && typeof detail.price === 'number' && Number.isFinite(detail.price)) {
        livePricesRef.current[detail.symbol.replace(/^.*:/, '').toUpperCase()] = detail.price;
        if (brokerMode === 'paper') refreshPaper();
      }
    };
    sync();
    window.addEventListener('dhan-token-updated', sync);
    window.addEventListener('tv-positions-updated', onPaperChange);
    window.addEventListener('tv-paper-price', onPrice);
    window.addEventListener('storage', sync);
    return () => {
      active = false;
      window.removeEventListener('dhan-token-updated', sync);
      window.removeEventListener('tv-positions-updated', onPaperChange);
      window.removeEventListener('tv-paper-price', onPrice);
      window.removeEventListener('storage', sync);
    };
  }, [symbol, brokerMode]);

  const handleLogout = async () => {
    setBrokerMenuOpen(false);
    if (dhanConnected) {
      await fetch('/api/dhan/auth/status', { method: 'DELETE' }).catch(() => {});
      window.dispatchEvent(new CustomEvent('dhan-token-updated'));
    }
    try { localStorage.removeItem('tv_active_broker_v1'); } catch {}
  };

  const isPaper = !dhanConnected || brokerMode === 'paper';
  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtQty = (q: number) => (Math.abs(q) >= 100 ? Math.round(q).toLocaleString('en-US') : q.toFixed(4).replace(/\.?0+$/, ''));
  const equity = funds.balance + funds.unrealized;
  const marginBuf = equity > 0 ? Math.max(0, Math.min(100, ((equity - funds.margin) / equity) * 100)) : 100;
  const currency = isPaper ? 'USD' : 'INR';
  const accountLabel = isPaper ? 'Paper' : (dhanClientId || 'Dhan');

  const counts = {
    All: orders.length,
    Filled: orders.filter((o) => o.status === 'Filled').length,
    Cancelled: orders.filter((o) => o.status === 'Cancelled').length,
    Rejected: orders.filter((o) => o.status === 'Rejected').length,
  };
  const filteredOrders = histFilter === 'All' ? orders : orders.filter((o) => o.status === histFilter);
  const filledOrders = orders.filter((o) => o.status === 'Filled');

  const thCls = 'py-2.5 pr-5 text-[13.5px] font-normal whitespace-nowrap text-[#787b86]';
  const tdCls = 'py-2.5 pr-5 text-[14px] whitespace-nowrap tabular-nums text-[#131722]';

  return (
    <div
      style={{
        ...TV_TEXT_STYLE,
        height: maximized ? undefined : expanded ? `${activeLane === 'strategy' ? Math.max(panelHeight, 520) : panelHeight}px` : '42px',
        maxHeight: maximized ? undefined : expanded ? '100%' : undefined,
      }}
      className={cn(
        'flex w-full shrink-0 flex-col rounded-t-[6px] bg-white text-[#131722] select-none',
        maximized
          ? 'absolute inset-0 z-[190] mt-0 w-auto rounded-t-none'
          : expanded
            ? 'absolute inset-x-0 bottom-0 z-[60] border-t-[4px] border-[#f0f3fa] shadow-[0_-4px_20px_rgba(19,23,34,0.08)]'
            : 'relative mt-[4px]',
        dragging && 'select-none',
      )}
    >
      {/* Vertical resize handle with subtle light-grey highlight on hover/drag */}
      {!maximized && (
        <div
          onPointerDown={startResize}
          title="Drag up or down to resize panel"
          className={cn(
            'absolute inset-x-0 -top-[4px] z-20 h-[6px] cursor-ns-resize transition-colors',
            dragging ? 'bg-[#b2b5be]/55' : 'hover:bg-[#d1d4dc]/55',
          )}
        />
      )}
      {/* Top / Collapsed lane bar (single unified TradingView bottom bar) */}
      <div className="relative flex h-[42px] shrink-0 items-center justify-between px-3">
        <div className="relative flex items-center gap-1">
          {activeScript && (
          <>
          <div className="relative flex items-center">
            <button
              type="button"
              data-tv-strat-btn="1"
              onClick={() => {
                if (activeLane === 'strategy' && expanded) {
                  setStratMenuOpen((v) => !v);
                } else {
                  setActiveLane('strategy');
                  setExpanded(true);
                  setStratMenuOpen(false);
                }
              }}
              className={cn(
                'flex items-center gap-1.5 rounded-[6px] px-2 py-1 text-[14px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer',
                (stratMenuOpen || (activeLane === 'strategy' && expanded)) && 'bg-[#f0f3fa]',
              )}
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8.5 19H5v-3h3.5zm5 0H10v-5h3.5zm5 0H15v-7h3.5zM18 9l-1.45-1.45-3.52 3.64c-.69.71-1.83.71-2.52 0L8.85 9.47a.25.25 0 0 0-.36 0L5.08 13 4 11.96l3.41-3.54a1.75 1.75 0 0 1 2.52 0l1.66 1.73c.1.1.26.1.36 0l3.54-3.66L14 5l5-1z"/></svg>
              <span>{activeScript.name}</span>
              <svg
                width="10"
                height="10"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                onClick={(e) => {
                  e.stopPropagation();
                  setStratMenuOpen((v) => !v);
                }}
                className={cn('ml-0.5 text-[#787b86] transition-transform', stratMenuOpen && 'rotate-180')}
              >
                <path d="M2.5 4.5 6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            {stratMenuOpen && (
              <div
                ref={stratMenuRef}
                style={{
                  fontFamily: '"Trebuchet MS", Arial, sans-serif',
                  textTransform: 'none',
                  fontVariant: 'normal',
                  fontVariantCaps: 'normal',
                  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
                  boxShadow: '0 4px 20px rgba(0, 0, 0, 0.14)',
                }}
                className={cn(
                  'absolute left-0 z-[260] min-w-[260px] overflow-hidden rounded-[12px] border border-[#e0e3eb] bg-white py-1.5',
                  expanded ? 'top-[36px]' : 'bottom-[38px]',
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    setStratMenuOpen(false);
                    window.dispatchEvent(new CustomEvent('tv-open-alert-modal'));
                  }}
                  className="flex w-full items-center gap-3 px-3.5 py-2 text-[14px] font-normal text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0"><path d="m19.54 4.5 3.96 4.32-.74.68-3.96-4.32.74-.68ZM7.46 4.5 3.5 8.82l.74.68L8.2 5.18l-.74-.68ZM19.74 10.33A7.5 7.5 0 0 1 21 14.5v.5h1v-.5a8.5 8.5 0 1 0-8.5 8.5h.5v-1h-.5a7.5 7.5 0 1 1 6.24-11.67Z"/><path d="M13 9v5h-3v1h4V9h-1ZM19 20v-4h1v4h4v1h-4v4h-1v-4h-4v-1h4Z"/></svg>
                  <span>Add alert…</span>
                  <span className="ml-auto text-[12px] text-[#787b86]">Alt + A</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStratMenuOpen(false);
                    setActiveLane('strategy');
                    setExpanded(true);
                    onOpenSettings?.();
                  }}
                  className="flex w-full items-center gap-3 px-3.5 py-2 text-[14px] font-normal text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0"><path fillRule="evenodd" d="M18 14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"/><path fillRule="evenodd" d="M8.5 5h11l5 9-5 9h-11l-5-9 5-9Zm-3.86 9L9.1 6h9.82l4.45 8-4.45 8H9.1l-4.45-8Z"/></svg>
                  <span>Settings…</span>
                  <span className="ml-auto text-[12px] text-[#787b86]">Ctrl + P</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStratMenuOpen(false);
                    const bars = getBars?.() ?? [];
                    if (!bars.length) return;
                    const csv = ['time,open,high,low,close,volume', ...bars.map((b) => `${new Date(b.time).toISOString()},${b.open},${b.high},${b.low},${b.close},${b.volume ?? 0}`)].join('\n');
                    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${(symbol || 'strategy')}_bars.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="flex w-full items-center gap-3 px-3.5 py-2 text-[14px] font-normal text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                    <path d="M12 4v11M7.5 11.5 12 16l4.5-4.5M5 20h14" />
                  </svg>
                  <span>Download…</span>
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" className="ml-auto text-[#787b86]">
                    <path d="M4.5 2.5 8 6l-3.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <div className="my-1 h-px bg-[#ebebeb]" />
                <button
                  type="button"
                  onClick={() => {
                    setStratMenuOpen(false);
                    window.dispatchEvent(new CustomEvent('tv-open-indicators-modal'));
                  }}
                  className="flex w-full items-center gap-3 px-3.5 py-2 text-[14px] font-normal text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                    <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
                  </svg>
                  <span>Add strategy…</span>
                  <span className="ml-auto text-[12px] text-[#787b86]">Ctrl + O</span>
                </button>
                <div className="my-1 h-px bg-[#ebebeb]" />
                {userScripts.map((s) => {
                  const active = s.id === activeScript?.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setStratId(s.id);
                        setActiveLane('strategy');
                        setExpanded(true);
                        setStratMenuOpen(false);
                      }}
                      className={cn(
                        'flex w-full items-center justify-between px-3.5 py-1.5 text-[13.5px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer',
                        active && 'bg-[#f0f3fa] font-medium',
                      )}
                    >
                      <span className="truncate">{s.name}</span>
                      {active && <span className="text-[11px] font-semibold text-[#089981]">Active</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <span className="mx-1 h-4 w-px bg-[#e0e3eb]" />
          </>
          )}

          <button
            type="button"
            data-tv-broker-btn="1"
            onClick={() => {
              setActiveLane('broker');
              setBrokerMenuOpen((v) => !v);
            }}
            className={cn(
              'flex items-center gap-2 rounded-[6px] px-2 py-1 hover:bg-[#f0f3fa] cursor-pointer',
              brokerMenuOpen && 'bg-[#f0f0f0]',
            )}
          >
            {isPaper ? (
              <span className="relative flex h-[18px] w-[18px] items-center justify-center rounded-[4px] bg-[#131722] text-[11px] font-bold leading-none text-white">
                Z
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#089981] ring-1 ring-white" />
              </span>
            ) : (
              <img
                src="/logos/dhan.svg"
                alt="Dhan"
                className="h-[18px] w-[18px] rounded-[4px] object-contain"
              />
            )}
            <span className="text-[14px] font-medium text-[#131722]">
              {isPaper ? 'Paper Trading' : 'Dhan'}
            </span>
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" className={cn('text-[#787b86] transition-transform', brokerMenuOpen && 'rotate-180')}>
              <path d="M2.5 4.5 6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          {brokerMenuOpen && (
            <div
              ref={brokerMenuRef}
              style={{ ...TV_TEXT_STYLE, boxShadow: '0 4px 20px rgba(0, 0, 0, 0.14)' }}
              className={cn(
                'absolute left-0 z-[260] min-w-[250px] overflow-hidden rounded-[12px] border border-[#e0e3eb] bg-white py-1.5',
                expanded ? 'top-[36px]' : 'bottom-[38px]',
              )}
            >
              {dhanConnected && (
                <>
                  <button
                    type="button"
                    onClick={() => selectBrokerMode('paper')}
                    className={cn('flex w-full items-center gap-3 px-4 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer', isPaper && 'bg-[#f0f3fa] font-medium')}
                  >
                    <span className="flex h-[18px] w-[18px] items-center justify-center rounded-[4px] bg-[#131722] text-[11px] font-bold leading-none text-white">Z</span>
                    <span className="flex-1 text-left">Paper Trading (Demo)</span>
                    {isPaper && <span className="text-[11px] font-semibold text-[#089981]">Active</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => selectBrokerMode('dhan')}
                    className={cn('flex w-full items-center gap-3 px-4 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer', !isPaper && 'bg-[#f0f3fa] font-medium')}
                  >
                    <img src="/logos/dhan.svg" alt="Dhan" className="h-[18px] w-[18px] rounded-[4px] object-contain" />
                    <span className="flex-1 text-left">Dhan</span>
                    {!isPaper && <span className="text-[11px] font-semibold text-[#089981]">Active</span>}
                  </button>
                  <div className="my-1 border-t border-[#f0f0f0]" />
                </>
              )}
              <button
                type="button"
                onClick={() => { setBrokerMenuOpen(false); onOpenSettings?.(); }}
                className="flex w-full items-center gap-3 px-4 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg viewBox="0 0 28 28" width="22" height="22" fill="currentColor">
                  <path fillRule="evenodd" d="M18 14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                  <path fillRule="evenodd" d="M8.5 5h11l5 9-5 9h-11l-5-9 5-9Zm-3.86 9L9.1 6h9.82l4.45 8-4.45 8H9.1l-4.45-8Z" />
                </svg>
                <span>Trading settings...</span>
              </button>
              <button
                type="button"
                onClick={() => { setBrokerMenuOpen(false); onOpenBrokers?.(); }}
                className="flex w-full items-center gap-3 px-4 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg viewBox="0 0 28 28" width="22" height="22" fill="currentColor">
                  <path d="M5 7.5C5 6.67 5.67 6 6.5 6h4.2l2 2h8.8c.83 0 1.5.67 1.5 1.5v10c0 .83-.67 1.5-1.5 1.5h-15A1.5 1.5 0 0 1 5 19.5v-12ZM6.5 7a.5.5 0 0 0-.5.5V11h16V9.5a.5.5 0 0 0-.5-.5h-9.2l-2-2H6.5ZM22 12H6v7.5c0 .28.22.5.5.5h15a.5.5 0 0 0 .5-.5V12Z" />
                </svg>
                <span>Connect another broker...</span>
              </button>
              {dhanConnected && (
                <>
                  <div className="my-1 border-t border-[#f0f0f0]" />
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-3 px-4 py-2 text-[14px] text-[#f23645] hover:bg-[#fef2f2] cursor-pointer"
                  >
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7">
                      <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span>Log out</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            title={expanded ? 'Minimize panel' : 'Expand panel'}
            onClick={() => {
              if (maximized) {
                setMaximized(false);
                setExpanded(false);
              } else {
                setExpanded((v) => {
                  if (!v && panelHeight < 240) setPanelHeight(320);
                  return !v;
                });
              }
            }}
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
          >
            {expanded ? (
              <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M2.5 8h11" strokeLinecap="round" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M3 10.5 8 5.5l5 5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </button>
          <button
            type="button"
            title={maximized ? 'Restore panel' : 'Maximize panel'}
            onClick={() => {
              if (!expanded) setExpanded(true);
              setMaximized((v) => !v);
            }}
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
          >
            {maximized ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 4v5H4M15 20v-5h5" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 4h5v5M9 20H4v-5" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Expanded Content */}
      {expanded && activeLane === 'strategy' && activeScript && (
        <TvStrategyTesterBody
          symbol={symbol || 'BTCUSDT'}
          stratId={activeScript.id}
          script={activeScript}
          getBars={getBars ?? (() => [])}
        />
      )}
      {expanded && activeLane === 'broker' && (
        <div className="flex flex-1 min-h-0 flex-col">
          {/* Account summary strip (collapses to compact pill when hidden) */}
          <div className="flex items-center px-4 pt-1 pb-2.5">
            {hideBalances ? (
              <div className="inline-flex items-center gap-2 rounded-full bg-[#f8f9fd] border border-[#f0f0f0] px-3.5 py-1.5 text-[13px]">
                <span className="font-semibold text-[#131722]">{accountLabel}</span>
                <span className="tracking-widest text-[#131722]">••••</span>
                <span className="text-[11px] text-[#787b86]">{currency}</span>
                <button
                  type="button"
                  title="Show balances"
                  onClick={() => setHideBalances(false)}
                  className="ml-1 flex h-6 w-6 items-center justify-center rounded-full hover:bg-[#e8ebf2] text-[#787b86] cursor-pointer"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                    <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z" />
                    <circle cx="12" cy="12" r="2.6" />
                  </svg>
                </button>
              </div>
            ) : (
              <div className="relative flex w-full items-center rounded-full bg-[#f8f9fd] border border-[#f0f0f0] pl-2 pr-2 py-[6px] text-[13px] overflow-hidden">
                <div className="flex flex-1 min-w-0 flex-nowrap items-center gap-x-6 overflow-x-auto pr-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden tabular-nums">
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white border border-[#e6e9ef] px-3 py-1 font-semibold text-[#131722]">
                    <span>{accountLabel}</span>
                    <span className="font-medium">{fmt(funds.balance)}</span>
                    <span className="text-[11px] font-normal text-[#787b86]">{currency}</span>
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[#787b86]">
                      <path d="M2.5 4.5 6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <span className="shrink-0">
                    <span className="text-[#131722]">Unrealized PnL</span>{' '}
                    <span className={cn('font-semibold', funds.unrealized < 0 ? 'text-[#f23645]' : 'text-[#089981]')}>{fmt(funds.unrealized)}</span>
                  </span>
                  <span className="shrink-0">
                    <span className="text-[#131722]">Realized PnL</span>{' '}
                    <span className={cn('font-semibold', funds.realized < 0 ? 'text-[#f23645]' : 'text-[#131722]')}>{fmt(funds.realized)}</span>
                  </span>
                  <span className="shrink-0">
                    <span className="text-[#131722]">Equity</span> <span className="font-semibold">{fmt(equity)}</span>
                  </span>
                  <span className="shrink-0">
                    <span className="border-b border-dotted border-[#9598a1] text-[#131722]">Account margin</span>{' '}
                    <span className="font-semibold">{fmt(funds.margin)}</span>
                  </span>
                  <span className="shrink-0">
                    <span className="border-b border-dotted border-[#9598a1] text-[#131722]">Available funds</span>{' '}
                    <span className="font-semibold">{fmt(funds.avail)}</span>
                  </span>
                  <span className="shrink-0">
                    <span className="border-b border-dotted border-[#9598a1] text-[#131722]">Margin buffer</span>{' '}
                    <span className="font-semibold">{marginBuf.toFixed(2)}%</span>
                  </span>
                </div>
                <div className="pointer-events-none absolute right-[36px] inset-y-0 w-10 bg-gradient-to-l from-[#f8f9fd] to-transparent" />
                <button
                  type="button"
                  title="Hide balances"
                  onClick={() => setHideBalances(true)}
                  className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f8f9fd] hover:bg-[#e8ebf2] text-[#131722] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2962ff] cursor-pointer"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 3l18 18" />
                    <path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.5 3.6M6.6 6.6C4 8.2 2 12 2 12s3.5 6.5 10 6.5c1.5 0 2.9-.3 4.1-.8" />
                  </svg>
                </button>
              </div>
            )}
          </div>

          {/* Tabs row */}
          <div className="flex items-center justify-between gap-2 px-4 pb-3">
            <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
              {PANEL_TABS.map((t) => {
                const active = activeTab === t;
                const isHistActive = t === 'Order history' && active;
                return (
                  <div key={t} className="relative flex items-center shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab(t)}
                      className={cn(
                        'inline-flex h-[32px] shrink-0 items-center gap-1.5 px-3.5 text-[13.5px] font-medium transition-colors cursor-pointer',
                        isHistActive ? 'rounded-l-full bg-[#1f1f1f] text-white' : 'rounded-full',
                        active && !isHistActive ? 'bg-[#1f1f1f] text-white' : !active ? 'bg-[#f2f3f5] text-[#131722] hover:bg-[#e7e9ee]' : '',
                      )}
                    >
                      <span>{t}</span>
                      {t === 'Positions' && positions.length > 0 && (
                        <span className="text-[11px] opacity-80">{positions.length}</span>
                      )}
                    </button>
                    {isHistActive && (
                      <>
                        <button
                          type="button"
                          data-tv-hist-filter="1"
                          onClick={() => setHistFilterOpen((v) => !v)}
                          className="inline-flex h-[32px] items-center gap-1 rounded-r-full bg-[#3a3d45] px-2.5 text-[12px] font-medium text-white hover:bg-[#4a4d55] cursor-pointer"
                        >
                          <span>{histFilter}</span>
                          <span className="opacity-80">{counts[histFilter]}</span>
                          <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.7" className={cn('transition-transform', histFilterOpen && 'rotate-180')}>
                            <path d="M2.5 4.5 6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </button>
                        {histFilterOpen && (
                          <div
                            ref={histMenuRef}
                            style={{ ...TV_TEXT_STYLE, boxShadow: '0 4px 18px rgba(0,0,0,0.14)' }}
                            className="fixed z-[260] mt-1 w-[170px] rounded-[10px] border border-[#e0e3eb] bg-white p-1.5"
                          >
                            {(['All', 'Filled', 'Cancelled', 'Rejected'] as HistoryFilter[]).map((f) => (
                              <button
                                key={f}
                                type="button"
                                onClick={() => { setHistFilter(f); setHistFilterOpen(false); }}
                                className={cn(
                                  'flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-[13px] cursor-pointer',
                                  histFilter === f ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                                )}
                              >
                                <span>{f}</span>
                                <span className={histFilter === f ? 'text-white/75' : 'text-[#787b86]'}>{counts[f]}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activeTab === 'Positions' && (
                <button
                  type="button"
                  disabled={positions.length === 0}
                  onClick={() => {
                    if (isPaper) closeAllPaperPositions(livePricesRef.current);
                  }}
                  className="h-[32px] shrink-0 rounded-[8px] border border-[#e0e3eb] px-3.5 text-[13px] font-medium text-[#131722] hover:bg-[#f0f3fa] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  Close all positions
                </button>
              )}
              <button
                type="button"
                title="Export"
                className="flex h-[32px] w-[32px] items-center justify-center rounded-[8px] border border-[#e0e3eb] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 4v11M8 11l4 4 4-4M5 17v2a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2" />
                </svg>
              </button>
            </div>
          </div>

          {/* Tab content body */}
          <div className="flex-1 overflow-auto px-4 pb-3">
            {activeTab === 'Positions' && (
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#f0f0f0]">
                    <th className={thCls}>Symbol</th>
                    {POS_COLS.filter((c) => visibleCols[c.key]).map((c) => (
                      <th key={c.key} className={thCls}>{c.label}</th>
                    ))}
                    <th className="sticky right-0 w-[84px] bg-white py-2.5 pl-3 text-right font-normal shadow-[-10px_0_12px_-6px_rgba(255,255,255,0.95)]">
                      <button
                        type="button"
                        data-tv-col-btn="1"
                        title="Manage columns"
                        onClick={(e) => {
                          const r = e.currentTarget.getBoundingClientRect();
                          setColMenuPos({
                            right: Math.max(8, window.innerWidth - r.right),
                            bottom: Math.max(8, window.innerHeight - r.top + 6),
                          });
                          setColMenuOpen((v) => !v);
                        }}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[#131722] transition-colors hover:bg-[#f0f3fa] cursor-pointer"
                      >
                        <svg width="20" height="20" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <rect x="6" y="7" width="3.5" height="14" rx="1" />
                          <rect x="12.25" y="7" width="3.5" height="14" rx="1" />
                          <rect x="18.5" y="7" width="3.5" height="14" rx="1" />
                        </svg>
                      </button>
                      {colMenuOpen &&
                        typeof document !== 'undefined' &&
                        createPortal(
                          <div
                            ref={colMenuRef}
                            style={{
                              ...TV_TEXT_STYLE,
                              right: colMenuPos.right,
                              bottom: colMenuPos.bottom,
                              boxShadow: '0 4px 20px rgba(0, 0, 0, 0.14)',
                            }}
                            className="fixed z-[999] max-h-[calc(100vh-80px)] w-[200px] overflow-y-auto rounded-[10px] border border-[#e0e3eb] bg-white py-1.5 text-left"
                          >
                            {POS_COLS.map((c) => {
                              const on = visibleCols[c.key];
                              return (
                                <button
                                  key={c.key}
                                  type="button"
                                  onClick={() => setVisibleCols((prev) => ({ ...prev, [c.key]: !prev[c.key] }))}
                                  className="flex w-full items-center gap-2.5 px-3 py-[6px] text-[13.5px] font-normal text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                                >
                                  <span className={cn('flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-[4px] border', on ? 'border-[#1f1f1f] bg-[#1f1f1f] text-white' : 'border-[#b2b5be] bg-white')}>
                                    {on && (
                                      <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M2.3 6.3 5 8.8 9.7 3.2" />
                                      </svg>
                                    )}
                                  </span>
                                  <span>{c.label}</span>
                                </button>
                              );
                            })}
                          </div>,
                          document.body,
                        )}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {positions.length === 0 ? (
                    <tr><td colSpan={POS_COLS.filter((c) => visibleCols[c.key]).length + 2} className="py-10 text-center text-[14px] text-[#131722]">No open positions</td></tr>
                  ) : (
                    positions.map((p, idx) => (
                      <tr key={p.id || `${p.symbol}-${idx}`} className="group border-b border-[#f5f5f5] hover:bg-[#f8f9fd]">
                        <td className={tdCls}><span className="inline-flex rounded bg-[#2962ff] px-1.5 py-0.5 text-[11.5px] font-semibold text-white">{p.symbol}</span></td>
                        {visibleCols.side && <td className={cn(tdCls, 'font-medium', p.side === 'Long' ? 'text-[#2962ff]' : 'text-[#f23645]')}>{p.side}</td>}
                        {visibleCols.qty && <td className={tdCls}>{fmtQty(p.qty)}</td>}
                        {visibleCols.avgPrice && <td className={tdCls}>{p.avgPrice.toFixed(2)}</td>}
                        {visibleCols.tp && <td className={cn(tdCls, 'text-[#787b86]')}>{p.tp ? p.tp.toFixed(2) : ''}</td>}
                        {visibleCols.sl && <td className={cn(tdCls, 'text-[#787b86]')}>{p.sl ? p.sl.toFixed(2) : ''}</td>}
                        {visibleCols.lastPrice && <td className={tdCls}>{p.lastPrice.toFixed(2)}</td>}
                        {visibleCols.unrealizedPnl && <td className={cn(tdCls, 'font-medium', p.unrealizedPnl < 0 ? 'text-[#f23645]' : 'text-[#089981]')}>{p.unrealizedPnl.toFixed(2)} {currency}</td>}
                        {visibleCols.unrealizedPct && <td className={cn(tdCls, p.unrealizedPct < 0 ? 'text-[#f23645]' : 'text-[#089981]')}>{p.unrealizedPct.toFixed(2)}%</td>}
                        {visibleCols.tradeValue && <td className={tdCls}>{p.tradeValue.toFixed(2)} {currency}</td>}
                        {visibleCols.marketValue && <td className={tdCls}>{p.marketValue.toFixed(2)} {currency}</td>}
                        {visibleCols.leverage && <td className={tdCls}>{p.leverage}</td>}
                        {visibleCols.margin && <td className={tdCls}>{p.margin.toFixed(2)} {currency}</td>}
                        {visibleCols.expiration && <td className={cn(tdCls, 'text-[#787b86]')}>{p.expiration || ''}</td>}
                        <td className="sticky right-0 w-[84px] bg-white group-hover:bg-[#f8f9fd] py-2 pl-3 text-right whitespace-nowrap shadow-[-10px_0_12px_-6px_rgba(255,255,255,0.95)]">
                          <div className="inline-flex items-center gap-1 text-[#6a6d78]">
                            <button type="button" title="Edit position" className="flex h-[30px] w-[30px] items-center justify-center rounded-[6px] transition-colors hover:bg-[#f0f3fa] hover:text-[#131722] cursor-pointer">
                              <svg width="18" height="18" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M16.5 6.5 21.5 11.5M6 22l4.5-1L22 9.5a2.12 2.12 0 0 0-3-3L7.5 18 6 22Z" />
                                <path d="M14 22h8" />
                              </svg>
                            </button>
                            <button
                              type="button"
                              title="Close position"
                              onClick={() => {
                                if (isPaper && p.id) closePaperPosition(p.id, p.lastPrice, 'Manual');
                              }}
                              className="flex h-[30px] w-[30px] items-center justify-center rounded-[6px] transition-colors hover:bg-[#fef2f2] hover:text-[#f23645] cursor-pointer"
                            >
                              <svg width="18" height="18" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round">
                                <path d="M8.5 8.5l11 11M19.5 8.5l-11 11" />
                              </svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {activeTab === 'Orders' && (
              activeOrders.length === 0 ? (
                <div className="flex h-full items-center justify-center py-8 text-[14px] text-[#131722]">
                  Nothing to show yet. Your account activity will appear here.
                </div>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#f0f0f0]">
                      <th className={thCls}>Symbol</th>
                      <th className={thCls}>Side</th>
                      <th className={thCls}>Type</th>
                      <th className={thCls}>Quantity</th>
                      <th className={thCls}>Trigger price</th>
                      <th className={thCls}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeOrders.map((o) => (
                      <tr key={o.id} className="border-b border-[#f5f5f5] hover:bg-[#f8f9fd]">
                        <td className={tdCls}><span className="inline-flex rounded bg-[#2962ff] px-1.5 py-0.5 text-[11.5px] font-semibold text-white">{o.symbol}</span></td>
                        <td className={cn(tdCls, 'font-medium', o.side === 'Buy' ? 'text-[#089981]' : 'text-[#f23645]')}>{o.side}</td>
                        <td className={tdCls}>{o.type}</td>
                        <td className={tdCls}>{o.qty.toFixed(4).replace(/\.?0+$/, '')}</td>
                        <td className={tdCls}>{o.triggerPrice.toFixed(2)}</td>
                        <td className={cn(tdCls, 'text-[#787b86]')}>{o.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            )}

            {activeTab === 'Order history' && (
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#f0f0f0]">
                    <th className={thCls}>Symbol</th>
                    <th className={thCls}>Side</th>
                    <th className={thCls}>Type</th>
                    <th className={thCls}>Quantity</th>
                    <th className={thCls}>Limit price</th>
                    <th className={thCls}>Stop price</th>
                    <th className={thCls}>Fill price</th>
                    <th className={thCls}>Status</th>
                    <th className={thCls}>Commission</th>
                    <th className={thCls}>Placing time</th>
                    <th className={thCls}>Closing time</th>
                    <th className={thCls}>Order ID</th>
                    <th className={thCls}>Level ID</th>
                    <th className={thCls}>Leverage</th>
                    <th className={thCls}>Margin</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.length === 0 ? (
                    <tr><td colSpan={15} className="py-10 text-center text-[14px] text-[#131722]">No orders found</td></tr>
                  ) : (
                    filteredOrders.map((o) => (
                      <tr key={o.orderId} className="border-b border-[#f5f5f5] hover:bg-[#f8f9fd]">
                        <td className={tdCls}><span className="inline-flex rounded bg-[#2962ff] px-1.5 py-0.5 text-[11px] font-semibold text-white">{o.symbol}</span></td>
                        <td className={cn(tdCls, 'font-medium', o.side === 'Buy' ? 'text-[#2962ff]' : 'text-[#f23645]')}>{o.side}</td>
                        <td className={tdCls}>{o.type}</td>
                        <td className={tdCls}>{fmtQty(o.qty)}</td>
                        <td className={tdCls}>{o.limitPrice ? o.limitPrice.toFixed(2) : ''}</td>
                        <td className={tdCls}>{o.stopPrice ? o.stopPrice.toFixed(2) : ''}</td>
                        <td className={tdCls}>{o.fillPrice ? o.fillPrice.toFixed(2) : ''}</td>
                        <td className={cn(tdCls, 'font-medium', o.status === 'Filled' ? 'text-[#089981]' : o.status === 'Rejected' ? 'text-[#f23645]' : 'text-[#f59e0b]')}>{o.status}</td>
                        <td className={tdCls}>{o.commission ? o.commission.toFixed(2) : ''}</td>
                        <td className={tdCls}>{o.placingTime}</td>
                        <td className={tdCls}>{o.closingTime}</td>
                        <td className={tdCls}>{o.orderId}</td>
                        <td className={tdCls}>{o.levelId || ''}</td>
                        <td className={tdCls}>{o.leverage}</td>
                        <td className={tdCls}>{o.margin ? o.margin.toFixed(2) : ''}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {activeTab === 'Balance history' && (
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#f0f0f0]">
                    <th className={thCls}>Time</th>
                    <th className={thCls}>Balance before</th>
                    <th className={thCls}>Balance after</th>
                    <th className={thCls}>Realized PnL</th>
                    <th className={thCls}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {balanceHistory.length === 0 ? (
                    <tr><td colSpan={5} className="py-10 text-center text-[14px] text-[#131722]">No balance history yet</td></tr>
                  ) : (
                    balanceHistory.map((b, i) => (
                      <tr key={i} className="border-b border-[#f5f5f5] hover:bg-[#f8f9fd]">
                        <td className={cn(tdCls, 'text-[#787b86]')}>{b.time}</td>
                        <td className={tdCls}>{fmt(b.before)} {currency}</td>
                        <td className={tdCls}>{fmt(b.after)} {currency}</td>
                        <td className={cn(tdCls, 'font-medium', b.pnl < 0 ? 'text-[#f23645]' : 'text-[#089981]')}>{b.pnl >= 0 ? '+' : ''}{fmt(b.pnl)} {currency}</td>
                        <td className="py-2.5 text-[14px] text-[#131722]">{b.action}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {activeTab === 'Activity log' && (
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#f0f0f0]">
                    <th className={thCls}>Time</th>
                    <th className={thCls}>Text</th>
                  </tr>
                </thead>
                <tbody>
                  {activityLog.length === 0 ? (
                    <tr><td colSpan={2} className="py-10 text-center text-[14px] text-[#131722]">No activity yet</td></tr>
                  ) : (
                    activityLog.map((a, i) => (
                      <tr key={i} className="border-b border-[#f5f5f5]">
                        <td className={cn(tdCls, 'w-[190px] text-[#787b86]')}>{a.time}</td>
                        <td className="py-2.5 text-[14px] text-[#131722]">{a.text}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {activeTab === 'Trade history' && (
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#f0f0f0]">
                    <th className={thCls}>Symbol</th>
                    <th className={thCls}>Side</th>
                    <th className={thCls}>Type</th>
                    <th className={thCls}>Date and time</th>
                    <th className={thCls}>Order ID</th>
                    <th className={thCls}>Price</th>
                    <th className={thCls}>Size</th>
                    <th className={thCls}>Net PnL</th>
                    <th className={thCls}>Return</th>
                  </tr>
                </thead>
                <tbody>
                  {isPaper ? (
                    tradeHistory.length === 0 ? (
                      <tr><td colSpan={9} className="py-10 text-center text-[14px] text-[#131722]">No completed trades yet</td></tr>
                    ) : (
                      tradeHistory.map((t, i) => (
                        <tr key={`${t.orderId}-${i}`} className="border-b border-[#f5f5f5] hover:bg-[#f8f9fd]">
                          <td className={tdCls}><span className="inline-flex rounded bg-[#2962ff] px-1.5 py-0.5 text-[11px] font-semibold text-white">{t.symbol}</span></td>
                          <td className={tdCls}>
                            <span className={cn('inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold', t.side === 'Buy' ? 'bg-[#089981]/10 text-[#089981]' : 'bg-[#f23645]/10 text-[#f23645]')}>
                              {t.side === 'Buy' ? '↗ LONG' : '↘ SHORT'}
                            </span>
                          </td>
                          <td className={tdCls}>{t.reason}</td>
                          <td className={tdCls}>{t.closedAt}</td>
                          <td className={tdCls}>{t.orderId}</td>
                          <td className={tdCls}>{t.exitPrice.toFixed(2)}</td>
                          <td className={tdCls}>{t.qty.toFixed(4).replace(/\.?0+$/, '')}</td>
                          <td className={cn(tdCls, 'font-medium', t.netPnl < 0 ? 'text-[#f23645]' : 'text-[#089981]')}>{t.netPnl >= 0 ? '+' : ''}{t.netPnl.toFixed(2)} {currency}</td>
                          <td className={cn(tdCls, t.returnPct < 0 ? 'text-[#f23645]' : 'text-[#089981]')}>{t.returnPct >= 0 ? '+' : ''}{t.returnPct.toFixed(2)}%</td>
                        </tr>
                      ))
                    )
                  ) : filledOrders.length === 0 ? (
                    <tr><td colSpan={9} className="py-10 text-center text-[14px] text-[#131722]">No completed trades yet</td></tr>
                  ) : (
                    filledOrders.map((o) => (
                      <tr key={o.orderId} className="border-b border-[#f5f5f5] hover:bg-[#f8f9fd]">
                        <td className={tdCls}><span className="inline-flex rounded bg-[#2962ff] px-1.5 py-0.5 text-[11px] font-semibold text-white">{o.symbol}</span></td>
                        <td className={tdCls}>
                          <span className={cn('inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold', o.side === 'Buy' ? 'bg-[#2962ff]/10 text-[#2962ff]' : 'bg-[#f23645]/10 text-[#f23645]')}>
                            {o.side === 'Buy' ? '↗ LONG' : '↘ SHORT'}
                          </span>
                        </td>
                        <td className={tdCls}>{o.type}</td>
                        <td className={tdCls}>{o.closingTime}</td>
                        <td className={tdCls}>{o.orderId}</td>
                        <td className={tdCls}>{o.fillPrice ? o.fillPrice.toFixed(2) : '—'}</td>
                        <td className={tdCls}>{o.qty}</td>
                        <td className={tdCls}>0 {currency}</td>
                        <td className={tdCls}>—</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {activeTab === 'Analytics' && (
              <div className="flex h-full flex-col gap-3 pt-1">
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 shrink-0">
                  <div>
                    <div className="text-[13px] text-[#787b86]">Profitable trades</div>
                    <div className="text-[15px] font-semibold text-[#131722]">
                      {tradeHistory.length > 0
                        ? `${((tradeHistory.filter((t) => t.netPnl > 0).length / tradeHistory.length) * 100).toFixed(2)}%`
                        : '0.00%'}{' '}
                      <span className="font-normal text-[#787b86]">
                        {tradeHistory.filter((t) => t.netPnl > 0).length}/{tradeHistory.length || filledOrders.length}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[13px] text-[#787b86]">Profit factor</div>
                    <div className="text-[15px] font-semibold text-[#131722]">
                      {(() => {
                        const grossWin = tradeHistory.filter((t) => t.netPnl > 0).reduce((s, t) => s + t.netPnl, 0);
                        const grossLoss = Math.abs(tradeHistory.filter((t) => t.netPnl < 0).reduce((s, t) => s + t.netPnl, 0));
                        return grossLoss > 0 ? (grossWin / grossLoss).toFixed(2) : grossWin > 0 ? '∞' : '—';
                      })()}
                    </div>
                  </div>
                  <div><div className="text-[13px] text-[#787b86]">Expectancy</div><div className="text-[15px] font-semibold text-[#131722]">{fmt(funds.realized)} <span className="text-[12px] font-normal text-[#787b86]">{currency}</span></div></div>
                  <div><div className="text-[13px] text-[#787b86]">Average R:R</div><div className="text-[15px] font-semibold text-[#131722]">—</div></div>
                </div>

                <div className="relative flex shrink-0 items-center justify-between pt-1">
                  <div className="text-[14px] font-semibold text-[#131722]">Performance</div>
                  <div className="relative flex items-center gap-1.5">
                    <button
                      type="button"
                      data-tv-perf-gear="1"
                      title="Performance scale"
                      onClick={() => setScaleMenuOpen((v) => !v)}
                      className={cn('flex h-8 w-8 items-center justify-center rounded-[7px] border border-[#e0e3eb] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer', scaleMenuOpen && 'bg-[#f0f0f0]')}
                    >
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <path d="M12 3l7.5 4.3v9.4L12 21l-7.5-4.3V7.3L12 3z" strokeLinejoin="round" />
                        <circle cx="12" cy="12" r="2.6" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      title={perfMax ? 'Restore chart' : 'Maximize chart'}
                      onClick={() => {
                        if (!maximized && !perfMax) setMaximized(true);
                        setPerfMax((v) => !v);
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-[7px] border border-[#e0e3eb] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                    >
                      {perfMax ? (
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M9 4v5H4M15 20v-5h5" />
                        </svg>
                      ) : (
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M15 4h5v5M9 20H4v-5" />
                        </svg>
                      )}
                    </button>
                    {scaleMenuOpen && (
                      <div
                        ref={scaleMenuRef}
                        style={{ ...TV_TEXT_STYLE, boxShadow: '0 4px 18px rgba(0,0,0,0.14)' }}
                        className="absolute right-0 top-[32px] z-[260] w-[140px] rounded-[10px] border border-[#e0e3eb] bg-white p-1.5"
                      >
                        <div className="px-2.5 pb-1 text-[10.5px] uppercase tracking-wide text-[#787b86]">Scale</div>
                        {(['Percent', 'Regular'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => { setPerfScale(mode); setScaleMenuOpen(false); }}
                            className={cn(
                              'flex w-full items-center rounded-[6px] px-2.5 py-1.5 text-left text-[13px] cursor-pointer',
                              perfScale === mode ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                            )}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div
                  onMouseMove={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setPerfHoverX(Math.max(0, Math.min(r.width, e.clientX - r.left)));
                  }}
                  onMouseLeave={() => setPerfHoverX(null)}
                  className={cn(
                    'relative w-full rounded-[6px] border border-[#f0f0f0] bg-white px-2',
                    maximized || perfMax ? 'flex-1 min-h-[260px]' : 'h-[110px]',
                  )}
                >
                  <div className="pointer-events-none absolute left-2 top-1.5 z-10 text-[12.5px] text-[#2962ff]">
                    • Cumulative PnL{' '}
                    <span className="font-medium tabular-nums">
                      {perfScale === 'Percent' ? '0.00%' : fmt(funds.realized)}
                    </span>
                  </div>
                  <svg viewBox="0 0 600 100" className="h-full w-full" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="tvPerfFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2962ff" stopOpacity="0.14" />
                        <stop offset="100%" stopColor="#2962ff" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    <line x1="0" y1="50" x2="600" y2="50" stroke="#e0e3eb" strokeWidth="1" strokeDasharray="3 3" />
                    <path d="M0 50 L600 50 L600 100 L0 100 Z" fill="url(#tvPerfFill)" />
                    <path d="M0 50 L600 50" stroke="#2962ff" strokeWidth="2" fill="none" />
                    <circle cx="596" cy="50" r="3.5" fill="#ffffff" stroke="#2962ff" strokeWidth="2" />
                  </svg>
                  {perfHoverX !== null && (
                    <>
                      <div
                        className="pointer-events-none absolute inset-y-0 w-px bg-[#b2b5be]"
                        style={{ left: `${perfHoverX}px` }}
                      />
                      <span
                        className="pointer-events-none absolute bottom-1 -translate-x-1/2 rounded-[4px] bg-[#131722] px-2 py-0.5 text-[11px] font-medium text-white whitespace-nowrap"
                        style={{ left: `${Math.max(46, perfHoverX)}px` }}
                      >
                        Today
                      </span>
                    </>
                  )}
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 rounded bg-[#2962ff] px-1.5 py-0.5 text-[10.5px] font-semibold text-white tabular-nums">
                    {perfScale === 'Percent' ? '0.00%' : fmt(funds.realized)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
