'use client';

import React, { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import TvGoToDateModal from './TvGoToDateModal';
import TvStrategySettingsModal, {
  DEFAULT_STRATEGY_SETTINGS,
  STRATEGY_SETTINGS_KEY,
  type StrategySettingsState,
} from './TvStrategySettingsModal';
import TvStrategyAlertModal from './TvStrategyAlertModal';
import { runPineBacktest, type BacktestBar, type BacktestTrade } from './pineBacktester';
import { PINE_SCRIPTS_KEY } from './TvPineEditor';

export type { BacktestBar };
type TradeRec = BacktestTrade;

interface TvStrategyTesterProps {
  symbol: string;
  getBars: () => BacktestBar[];
}

const TV_FONT: React.CSSProperties = {
  fontFamily: '"Trebuchet MS", -apple-system, BlinkMacSystemFont, Roboto, Ubuntu, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
};

export const STRATEGIES = [
  { id: 'donchian', label: 'BTC Donchian Ensemble', fast: 10, slow: 20 },
  { id: 'ema', label: 'EMA Cross 9/21', fast: 9, slow: 21 },
  { id: 'breakout', label: 'Range Breakout 20/10', fast: 20, slow: 10 },
] as const;

function runBacktest(bars: BacktestBar[], stratId: string, capital: number) {
  if (bars.length < 30) {
    return {
      equity: [] as Array<{ time: number; eq: number; pnlPct: number; ddPct: number }>,
      trades: [] as TradeRec[],
      totalPnlUsd: 0,
      totalPnlPct: 0,
      maxDdUsd: 0,
      maxDdPct: 0,
      maxRunupPct: 0,
      avgRunupPct: 0,
      avgDdPct: 0,
      currentDdPct: 0,
      winRate: 0,
      wins: 0,
      losses: 0,
      breakevens: 0,
      profitFactor: 0,
      avgWinPct: 0,
      avgLossPct: 0,
    };
  }

  let eq = capital;
  let peak = capital;
  let trough = capital;
  let pos: { side: 'long' | 'short'; entryPrice: number; entryTime: number } | null = null;
  const trades: TradeRec[] = [];
  const equity: Array<{ time: number; eq: number; pnlPct: number; ddPct: number }> = [];
  const runups: number[] = [];
  const drawdowns: number[] = [];
  let maxDdUsd = 0;
  let maxDdPct = 0;
  let maxRunupPct = 0;

  const ema = (len: number, idx: number, prev: number) => {
    const k = 2 / (len + 1);
    return bars[idx].close * k + prev * (1 - k);
  };
  let eFast = bars[0].close;
  let eSlow = bars[0].close;

  for (let i = 20; i < bars.length; i++) {
    const b = bars[i];
    let signal: 'long' | 'short' | null = null;

    if (stratId === 'ema') {
      const prevF = eFast;
      const prevS = eSlow;
      eFast = ema(9, i, eFast);
      eSlow = ema(21, i, eSlow);
      if (prevF <= prevS && eFast > eSlow) signal = 'long';
      else if (prevF >= prevS && eFast < eSlow) signal = 'short';
    } else {
      const look = stratId === 'breakout' ? 20 : 14;
      let hi = -Infinity;
      let lo = Infinity;
      for (let j = i - look; j < i; j++) {
        if (bars[j].high > hi) hi = bars[j].high;
        if (bars[j].low < lo) lo = bars[j].low;
      }
      if (b.close > hi) signal = 'long';
      else if (b.close < lo) signal = 'short';
    }

    if (signal && (!pos || pos.side !== signal)) {
      if (pos) {
        const rawPct = pos.side === 'long'
          ? (b.close - pos.entryPrice) / pos.entryPrice
          : (pos.entryPrice - b.close) / pos.entryPrice;
        // Include realistic 0.06% round-trip fee
        const pnlPct = (rawPct - 0.0006) * 100;
        const pnlUsd = eq * (pnlPct / 100);
        eq += pnlUsd;
        trades.push({
          entryTime: pos.entryTime,
          exitTime: b.time,
          side: pos.side,
          entryPrice: pos.entryPrice,
          exitPrice: b.close,
          pnlPct,
          pnlUsd,
        });
      }
      pos = { side: signal, entryPrice: b.close, entryTime: b.time };
    }

    if (eq > peak) {
      if (peak > trough) drawdowns.push(((peak - trough) / peak) * 100);
      peak = eq;
      trough = eq;
    } else if (eq < trough) {
      trough = eq;
    }
    const ddUsd = peak - eq;
    const ddPct = peak > 0 ? (ddUsd / peak) * 100 : 0;
    const ruPct = trough > 0 ? ((eq - trough) / trough) * 100 : 0;
    if (ddUsd > maxDdUsd) maxDdUsd = ddUsd;
    if (ddPct > maxDdPct) maxDdPct = ddPct;
    if (ruPct > maxRunupPct) maxRunupPct = ruPct;
    if (ruPct > 0.2) runups.push(ruPct);

    equity.push({
      time: b.time,
      eq,
      pnlPct: ((eq - capital) / capital) * 100,
      ddPct: -ddPct,
    });
  }

  const wins = trades.filter((t) => t.pnlUsd > 0);
  const losses = trades.filter((t) => t.pnlUsd < 0);
  const breakevens = trades.length - wins.length - losses.length;
  const grossProfit = wins.reduce((s, t) => s + t.pnlUsd, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnlUsd, 0));
  const avgWinPct = wins.length ? wins.reduce((s, t) => s + t.pnlPct, 0) / wins.length : 0;
  const avgLossPct = losses.length ? losses.reduce((s, t) => s + t.pnlPct, 0) / losses.length : 0;
  const lastDdPct = equity.length ? Math.abs(equity[equity.length - 1].ddPct) : 0;

  return {
    equity,
    trades,
    totalPnlUsd: eq - capital,
    totalPnlPct: ((eq - capital) / capital) * 100,
    maxDdUsd,
    maxDdPct,
    maxRunupPct,
    avgRunupPct: runups.length ? runups.reduce((a, b) => a + b, 0) / runups.length : 0,
    avgDdPct: drawdowns.length ? drawdowns.reduce((a, b) => a + b, 0) / drawdowns.length : maxDdPct / 2,
    currentDdPct: lastDdPct,
    winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
    wins: wins.length,
    losses: losses.length,
    breakevens,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.99 : 0,
    avgWinPct,
    avgLossPct,
  };
}

export function TvStrategyTesterBody({
  symbol,
  stratId,
  getBars,
}: {
  symbol: string;
  stratId: string;
  getBars: () => BacktestBar[];
}) {
  const [chartTab, setChartTab] = useState<'equity' | 'pnl' | 'drawdown'>('equity');
  const [viewMode, setViewMode] = useState<'chart' | 'table'>('chart');
  const [perfTab, setPerfTab] = useState<'breakdown' | 'periodical' | 'benchmark' | 'margin' | 'growth'>('growth');
  const [breakdownMode, setBreakdownMode] = useState<'signals' | 'side'>('signals');
  const [bucketMode, setBucketMode] = useState<'D' | 'W' | 'Q' | 'Y'>('D');
  const [tradeFilter, setTradeFilter] = useState<'all' | 'long' | 'short'>('all');
  const [tradeTab, setTradeTab] = useState<'distribution' | 'streaks' | 'time' | 'excursions'>('distribution');
  const [streakMode, setStreakMode] = useState<'count' | 'amount'>('count');
  const [timeMode, setTimeMode] = useState<'days' | 'months'>('days');
  const [excMode, setExcMode] = useState<'amount' | 'pct'>('amount');
  const [unit, setUnit] = useState<'%' | '$'>('%');
  const [capital, setCapital] = useState(100_000);
  const [capitalDraft, setCapitalDraft] = useState('100,000');
  const [currency, setCurrency] = useState('USD');
  const [period, setPeriod] = useState<'default' | '7d' | '30d' | '90d' | '365d' | 'all' | 'custom'>('default');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [customOpen, setCustomOpen] = useState(false);
  const [fallbackBars, setFallbackBars] = useState<BacktestBar[]>([]);
  const [detalization, setDetalization] = useState<'default' | 'high'>('default');
  const [execOpts, setExecOpts] = useState({ barClose: true, orderFill: false, realtimeTick: false });
  const [openPop, setOpenPop] = useState<'period' | 'capital' | 'detal' | 'exec' | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [stratSettings, setStratSettings] = useState<StrategySettingsState>(() => {
    try {
      if (typeof window !== 'undefined') {
        const raw = window.localStorage.getItem(STRATEGY_SETTINGS_KEY);
        if (raw) return { ...DEFAULT_STRATEGY_SETTINGS, ...JSON.parse(raw) };
      }
    } catch { /* use defaults */ }
    return DEFAULT_STRATEGY_SETTINGS;
  });
  const [currMenuOpen, setCurrMenuOpen] = useState(false);
  const [showMetrics, setShowMetrics] = useState(false);
  const [expandedTradeIdx, setExpandedTradeIdx] = useState<number | null>(0);
  const [hoverTimeIdx, setHoverTimeIdx] = useState<number | null>(null);
  const [legendOpen, setLegendOpen] = useState(true);
  const [showMainLine, setShowMainLine] = useState(true);
  const [showBhLine, setShowBhLine] = useState(true);
  const [showMarginCalls, setShowMarginCalls] = useState(true);
  const [crossIdx, setCrossIdx] = useState<number | null>(null);
  const [barTick, setBarTick] = useState(0);
  const popRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!openPop) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setOpenPop(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPop(null);
    };
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [openPop]);

  // Fetch real Binance OHLCV sized for the selected testing period
  React.useEffect(() => {
    const chartBars = getBars();
    if (chartBars.length >= 30 && (period === 'default' || period === '7d' || period === '30d')) {
      setFallbackBars([]);
      return;
    }
    let cancelled = false;
    const sym = (symbol || 'BTCUSDT').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const apiSym = sym.endsWith('USDT') ? sym : `${sym}USDT`;
    let interval = '1h';
    let extra = '';
    if (period === '90d') {
      interval = '4h';
    } else if (period === '365d' || period === 'all') {
      interval = '1d';
    } else if (period === 'custom' && (customFrom || customTo)) {
      const fromMs = customFrom ? new Date(customFrom).getTime() : Date.now() - 180 * 86_400_000;
      const toMs = customTo ? new Date(customTo).getTime() + 86_399_999 : Date.now();
      const spanDays = Math.max(1, (toMs - fromMs) / 86_400_000);
      interval = spanDays <= 40 ? '1h' : spanDays <= 165 ? '4h' : '1d';
      extra = `&startTime=${Math.floor(fromMs)}&endTime=${Math.floor(toMs)}`;
    }
    void fetch(`https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(apiSym)}&interval=${interval}&limit=1000${extra}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((rows) => {
        if (cancelled || !Array.isArray(rows) || rows.length < 30) return;
        const parsed: BacktestBar[] = rows.map((r: Array<string | number>) => ({
          time: Number(r[0]),
          open: Number(r[1]),
          high: Number(r[2]),
          low: Number(r[3]),
          close: Number(r[4]),
          volume: Number(r[5]),
        }));
        setFallbackBars(parsed);
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, barTick, period, customFrom, customTo]);

  const effectiveBars = useMemo(() => {
    const chartBars = getBars();
    if (period === '90d' || period === '365d' || period === 'all' || period === 'custom') {
      return fallbackBars.length >= 30 ? fallbackBars : chartBars;
    }
    return chartBars.length >= 30 ? chartBars : fallbackBars;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, fallbackBars, barTick, period]);

  const activePineCode = useMemo(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(PINE_SCRIPTS_KEY) : null;
      if (raw) {
        const list = JSON.parse(raw) as Array<{ id?: string; name?: string; code?: string; active?: boolean }>;
        if (Array.isArray(list)) {
          const match = list.find((s) => s.active && s.code) || list.find((s) => s.code);
          if (match?.code) return match.code;
        }
      }
    } catch { /* fall back to preset snippet */ }
    if (stratId === 'ema') return 'strategy("EMA Cross 9/21", commission_value=0.06, slippage=1)\nfastLen = input.int(9)\nslowLen = input.int(21)\nta.ema(close, fastLen)';
    if (stratId === 'breakout') return 'strategy("Range Breakout 20/10", commission_value=0.06, slippage=1)\nta.highest(high, 20)';
    return 'strategy("BTC Donchian Ensemble", initial_capital=100000, commission_value=0.06, slippage=1)\ntarget = input.float(0.25)\nmaxLev = input.float(2)\nthr = input.float(0.2)\nm1 = model(10)\nm2 = model(20)\nm3 = model(30)\nm4 = model(60)\nm5 = model(90)\nm6 = model(120)\nm7 = model(180)\nm8 = model(250)';
  }, [stratId]);

  const stats = useMemo(() => {
    const raw = effectiveBars;
    const activeLabel = STRATEGIES.find((s) => s.id === stratId)?.label ?? 'Strategy';
    const overrides = {
      targetVol: stratSettings.targetVol,
      maxLeverage: stratSettings.maxExposure,
      rebalanceThr: stratSettings.rebalanceThr,
      commissionPct: stratSettings.commissionUnit === 'Percent' ? stratSettings.commission : 0.06,
      slippageTicks: stratSettings.slippageTicks,
      pyramiding: stratSettings.pyramiding,
      barDetalization: detalization,
    };
    const startMs = stratSettings.startDate ? new Date(`${stratSettings.startDate}T${stratSettings.startTime || '00:00'}`).getTime() : -Infinity;
    const baseBars = Number.isFinite(startMs) ? raw.filter((b) => b.time >= startMs) : raw;
    const pool = baseBars.length >= 30 ? baseBars : raw;
    if (!pool.length || period === 'default' || period === 'all') {
      return runPineBacktest(pool, activePineCode, capital, activeLabel, overrides);
    }
    if (period === 'custom') {
      const fromMs = customFrom ? new Date(customFrom).getTime() : -Infinity;
      const toMs = customTo ? new Date(customTo).getTime() + 86_399_999 : Infinity;
      const filtered = pool.filter((b) => b.time >= fromMs && b.time <= toMs);
      return runPineBacktest(filtered, activePineCode, capital, activeLabel, overrides);
    }
    const days = period === '7d' ? 7 : period === '30d' ? 30 : period === '90d' ? 90 : 365;
    const cutoff = pool[pool.length - 1].time - days * 86_400_000;
    const filtered = pool.filter((b) => b.time >= cutoff);
    return runPineBacktest(filtered.length >= 30 ? filtered : pool, activePineCode, capital, activeLabel, overrides);
  }, [effectiveBars, activePineCode, stratId, capital, period, customFrom, customTo, detalization, stratSettings]);

  // Re-check bars once chart finishes async fetch
  React.useEffect(() => {
    if (stats.equity.length > 0) return;
    const t = window.setInterval(() => {
      if (getBars().length >= 30) setBarTick((n) => n + 1);
    }, 1000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats.equity.length, symbol]);

  // Broadcast live exposure % series to TvExposureSubpane
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('tv-strategy-exposure', {
      detail: {
        label: STRATEGIES.find((s) => s.id === stratId)?.label ?? 'BTC Donchian Ensemble',
        paramsText: `${stratSettings.targetVol} ${stratSettings.maxExposure} ${stratSettings.rebalanceThr}`,
        points: stats.equity.map((p) => ({ time: p.time, value: p.marginUtilPct })),
        color: stratSettings.exposureColor || '#009688',
        opacity: Number.isFinite(stratSettings.exposureOpacity) ? stratSettings.exposureOpacity : 100,
        thickness: stratSettings.exposureThickness || 1.5,
        lineStyle: stratSettings.exposureLineStyle || 'solid',
        visible: stratSettings.showExposure !== false,
      },
    }));
  }, [stats.equity, stratId, stratSettings]);

  // Allow sub-pane gear icon to open Strategy Settings modal
  React.useEffect(() => {
    const onOpen = () => setSettingsOpen(true);
    window.addEventListener('tv-open-strategy-settings', onOpen);
    return () => window.removeEventListener('tv-open-strategy-settings', onOpen);
  }, []);

  const execCount = (execOpts.barClose ? 1 : 0) + (execOpts.orderFill ? 1 : 0) + (execOpts.realtimeTick ? 1 : 0);

  const dateRangeLabel = useMemo(() => {
    if (stats.equity.length < 2) return 'No data loaded';
    const fmt = (ms: number) =>
      new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `${fmt(stats.equity[0].time)} – ${fmt(stats.equity[stats.equity.length - 1].time)}`;
  }, [stats.equity]);

  const filteredTrades = useMemo(
    () => stats.trades.filter((t) => tradeFilter === 'all' || t.side === tradeFilter),
    [stats.trades, tradeFilter],
  );

  // Build histogram buckets (-2% .. +2%)
  const histogram = useMemo(() => {
    const buckets = Array.from({ length: 20 }, (_, i) => ({
      lo: -2 + i * 0.2,
      count: 0,
    }));
    for (const t of filteredTrades) {
      const idx = Math.max(0, Math.min(19, Math.floor((t.pnlPct + 2) / 0.2)));
      buckets[idx].count += 1;
    }
    const maxCount = Math.max(1, ...buckets.map((b) => b.count));
    return { buckets, maxCount };
  }, [filteredTrades]);

  // SVG Equity curve path
  const svgW = 860;
  const svgH = 220;
  const curveVals = stats.equity.map((p) =>
    chartTab === 'drawdown'
      ? unit === '%' ? p.ddPct : (p.ddPct / 100) * capital
      : unit === '%' ? p.pnlPct : p.eq - capital,
  );
  const minV = curveVals.length ? Math.min(0, ...curveVals) : -1;
  const maxV = curveVals.length ? Math.max(0, ...curveVals) : 1;
  const spanV = Math.max(0.0001, maxV - minV);
  const yOf = (v: number) => svgH - 18 - ((v - minV) / spanV) * (svgH - 36);
  const xOf = (i: number) => (curveVals.length <= 1 ? 0 : (i / (curveVals.length - 1)) * svgW);
  const linePath = curveVals
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`)
    .join(' ');
  const lastVal = curveVals.length ? curveVals[curveVals.length - 1] : 0;
  const lineColor = lastVal >= 0 ? '#089981' : '#f23645';
  const zeroY = yOf(0);
  const areaPath = curveVals.length
    ? `${linePath} L${svgW},${zeroY.toFixed(1)} L0,${zeroY.toFixed(1)} Z`
    : '';

  const winCount = filteredTrades.filter((t) => t.pnlUsd > 0).length;
  const lossCount = filteredTrades.filter((t) => t.pnlUsd < 0).length;
  const beCount = filteredTrades.length - winCount - lossCount;
  const fWinRate = filteredTrades.length ? (winCount / filteredTrades.length) * 100 : 0;
  const r = 46;
  const circ = 2 * Math.PI * r;
  const winDash = (fWinRate / 100) * circ;

  return (
    <div style={TV_FONT} className="flex-1 min-h-0 overflow-y-auto border-t border-[#ebebeb] bg-white px-5 py-3 space-y-5 text-[#131722]">
      {/* TradingView Strategy Tester toolbar row */}
      <div ref={popRef} style={TV_FONT} className="relative flex flex-wrap items-center gap-2 text-[14px] font-medium text-[#131722]">
        <div className="flex items-center rounded-[10px] bg-[#f0f3fa] p-[3px] gap-[2px]">
          <button
            type="button"
            title="Chart view"
            onClick={() => setViewMode('chart')}
            className={cn(
              'flex h-[28px] w-[32px] items-center justify-center rounded-[7px] cursor-pointer transition-all',
              viewMode === 'chart'
                ? 'bg-white text-[#131722] shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                : 'text-[#131722]/80 hover:text-[#131722]',
            )}
          >
            <svg width="21" height="21" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 12.5 7.5 9l3 3 5.5-5.5" />
            </svg>
          </button>
          <button
            type="button"
            title="Trades list"
            onClick={() => setViewMode('table')}
            className={cn(
              'flex h-[30px] w-[36px] items-center justify-center rounded-[7px] cursor-pointer transition-all',
              viewMode === 'table'
                ? 'bg-white text-[#131722] shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                : 'text-[#131722]/80 hover:text-[#131722]',
            )}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="14" height="12" rx="1.8" />
              <path d="M3 8h14M3 12h14M7 4v12" />
            </svg>
          </button>
        </div>

        {/* 1. Testing period popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenPop((p) => (p === 'period' ? null : 'period'))}
            className={cn('flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 hover:bg-[#f0f3fa] cursor-pointer', openPop === 'period' && 'bg-[#e8ebf2]')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="24" height="24" fill="none"><path fill="currentColor" d="M10 6h8V4h1v2h1.5A2.5 2.5 0 0 1 23 8.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 5 19.5v-11A2.5 2.5 0 0 1 7.5 6H9V4h1zM6 19.5A1.5 1.5 0 0 0 7.5 21h13a1.5 1.5 0 0 0 1.5-1.5V11H6zM7.5 7A1.5 1.5 0 0 0 6 8.5V10h16V8.5A1.5 1.5 0 0 0 20.5 7H19v1h-1V7h-8v1H9V7z"/></svg>
            <span>{dateRangeLabel}</span>
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" className={cn('text-[#787b86] transition-transform', openPop === 'period' && 'rotate-180')}>
              <path d="M2.5 4.5 6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {openPop === 'period' && (
            <div style={{ ...TV_FONT, boxShadow: '0 6px 24px rgba(0,0,0,0.14)' }} className="absolute left-0 top-[36px] z-[90] w-[268px] rounded-[12px] border border-[#ebebeb] bg-white p-2">
              <div className="mb-1.5 flex items-center justify-between border-b border-[#ebebeb] px-2.5 pt-1 pb-2.5">
                <span className="text-[14px] font-semibold text-[#000000]">Testing period</span>
                <button
                  type="button"
                  onClick={() => { setPeriod('default'); setCustomOpen(false); setOpenPop(null); }}
                  className="text-[14px] font-medium text-[#b2b5be] hover:text-[#131722] cursor-pointer"
                >
                  Reset
                </button>
              </div>
              {([
                ['default', 'Available chart range', 'Default'],
                ['7d', 'Last 7 days', ''],
                ['30d', 'Last 30 days', ''],
                ['90d', 'Last 90 days', ''],
                ['365d', 'Last 365 days', ''],
                ['all', 'Entire history', ''],
              ] as const).map(([id, lbl, badge]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => { setPeriod(id); setCustomOpen(false); setOpenPop(null); }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-[14px] leading-[20px] cursor-pointer',
                    period === id ? 'bg-[#1f1f1f] text-white font-medium' : 'text-[#131722] font-normal hover:bg-[#f0f3fa]',
                  )}
                >
                  <span>{lbl}</span>
                  {badge && <span className={cn('text-[12px] font-normal', period === id ? 'text-white/80' : 'text-[#787b86]')}>{badge}</span>}
                </button>
              ))}
              <div className="my-1.5 h-px bg-[#ebebeb]" />
              <button
                type="button"
                onClick={() => {
                  setOpenPop(null);
                  setCustomOpen(true);
                }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-[14px] leading-[20px] cursor-pointer',
                  period === 'custom' ? 'bg-[#1f1f1f] text-white font-medium' : 'text-[#131722] font-normal hover:bg-[#f0f3fa]',
                )}
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" d="M10 6h8V4h1v2h1.5A2.5 2.5 0 0 1 23 8.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 5 19.5v-11A2.5 2.5 0 0 1 7.5 6H9V4h1zM6 19.5A1.5 1.5 0 0 0 7.5 21h13a1.5 1.5 0 0 0 1.5-1.5V11H6zM7.5 7A1.5 1.5 0 0 0 6 8.5V10h16V8.5A1.5 1.5 0 0 0 20.5 7H19v1h-1V7h-8v1H9V7z"/></svg>
                <span>Custom date range</span>
              </button>
            </div>
          )}
        </div>
        <TvGoToDateModal
          open={customOpen}
          initialTab="range"
          onClose={() => setCustomOpen(false)}
          getChart={() => null}
          onSelectRange={(fromMs, toMs) => {
            setCustomFrom(new Date(fromMs).toISOString().slice(0, 10));
            setCustomTo(new Date(toMs).toISOString().slice(0, 10));
            setPeriod('custom');
            setCustomOpen(false);
          }}
        />

        {/* 2. Initial capital popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => { setCapitalDraft(capital.toLocaleString('en-US')); setOpenPop((p) => (p === 'capital' ? null : 'capital')); }}
            className={cn('flex items-center gap-1 rounded-[6px] px-2.5 py-1 hover:bg-[#f0f3fa] cursor-pointer', openPop === 'capital' && 'bg-[#e8ebf2]')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="24" height="24" fill="none"><path fill="currentColor" d="M14.001 2.999c6.076 0 11.001 4.926 11.001 11.002s-4.925 11-11.001 11.001S2.998 20.077 2.998 14.001 7.925 2.999 14.001 2.999m0 1c-5.524 0-10.002 4.478-10.002 10.002s4.478 10.001 10.002 10.001c5.523 0 10-4.478 10.001-10.001S19.524 3.999 14.001 3.999M14.498 9h.002a3 3 0 0 1 3 3h-1a2 2 0 0 0-2-2h-1.249a1.75 1.75 0 1 0 0 3.5h1.499a2.75 2.75 0 0 1 0 5.5h-.251v2h-1v-2.001A3 3 0 0 1 10.501 16h1a2 2 0 0 0 1.999 2h1.25a1.75 1.75 0 0 0 0-3.5h-1.499a2.75 2.75 0 1 1 0-5.5h.247V7h1z"/></svg>
            <span className="font-medium">{(capital / 1000).toLocaleString()} K</span>
            <span className="text-[11px] text-[#787b86]">{currency}</span>
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" className={cn('text-[#787b86] transition-transform', openPop === 'capital' && 'rotate-180')}>
              <path d="M2.5 4.5 6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {openPop === 'capital' && (
            <div style={{ ...TV_FONT, boxShadow: '0 6px 24px rgba(0,0,0,0.14)' }} className="absolute left-0 top-[36px] z-[90] w-[296px] rounded-[12px] border border-[#ebebeb] bg-white p-3.5">
              <div className="mb-2.5 border-b border-[#ebebeb] pb-2 text-[14px] font-semibold text-[#000000]">Initial capital</div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={capitalDraft}
                  onChange={(e) => setCapitalDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const n = Number(capitalDraft.replace(/,/g, ''));
                      if (Number.isFinite(n) && n > 0) setCapital(n);
                      setOpenPop(null);
                    }
                  }}
                  onBlur={() => {
                    const n = Number(capitalDraft.replace(/,/g, ''));
                    if (Number.isFinite(n) && n > 0) setCapital(n);
                  }}
                  className="h-9 flex-1 min-w-0 rounded-[8px] border border-[#e0e3eb] px-2.5 text-[13.5px] tabular-nums outline-none focus:border-[#2962ff]"
                />
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setCurrMenuOpen((v) => !v)}
                    className={cn(
                      'flex h-9 w-[92px] items-center justify-between rounded-[8px] border bg-white px-2.5 text-[13px] font-medium text-[#131722] outline-none cursor-pointer',
                      currMenuOpen ? 'border-[#2962ff] ring-1 ring-[#2962ff]' : 'border-[#e0e3eb] hover:border-[#b2b5be]',
                    )}
                  >
                    <span>{currency}</span>
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" className={cn('text-[#787b86] transition-transform', currMenuOpen && 'rotate-180')}>
                      <path d="M2.5 4.5 6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  {currMenuOpen && (
                    <div
                      style={{ ...TV_FONT, boxShadow: '0 6px 24px rgba(0,0,0,0.14)' }}
                      className="absolute left-0 top-[40px] z-[110] w-[170px] rounded-[10px] border border-[#e0e3eb] bg-white p-1.5"
                    >
                      {['USD', 'EUR', 'AUD', 'GBP', 'NZD', 'CAD', 'CHF', 'INR'].map((c) => {
                        const active = c === currency;
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => {
                              setCurrency(c);
                              setCurrMenuOpen(false);
                            }}
                            className={cn(
                              'flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-[13px] cursor-pointer',
                              active ? 'bg-[#131722] text-white font-medium' : 'text-[#131722] hover:bg-[#f0f3fa]',
                            )}
                          >
                            <span>{c}</span>
                            {active && <span className="text-[11px] text-white/75">Same as chart</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 3. Bar detalization popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenPop((p) => (p === 'detal' ? null : 'detal'))}
            className={cn('flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 hover:bg-[#f0f3fa] cursor-pointer', openPop === 'detal' && 'bg-[#e8ebf2]')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="24" height="24" fill="none"><path fill="currentColor" d="M14 5h5v3h-1V6H9v16h10v1h-5v3h-1v-3H8V5h5V2h1zm4 5a5 5 0 0 1 3.871 8.164l3.126 3.126-.708.707-3.125-3.125A5 5 0 1 1 18 10m0 1a4 4 0 1 0 0 8 4 4 0 0 0 0-8"/></svg>
            <span>{detalization === 'default' ? 'Default detalization' : 'High detalization'}</span>
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" className={cn('text-[#787b86] transition-transform', openPop === 'detal' && 'rotate-180')}>
              <path d="M2.5 4.5 6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {openPop === 'detal' && (
            <div style={{ ...TV_FONT, boxShadow: '0 6px 24px rgba(0,0,0,0.14)' }} className="absolute left-0 top-[36px] z-[90] w-[288px] rounded-[12px] border border-[#ebebeb] bg-white p-2">
              <div className="mb-1.5 border-b border-[#ebebeb] px-2.5 pt-1 pb-2.5 text-[14px] font-semibold text-[#000000]">Bar detalization</div>
              {([
                ['default', 'Default detalization', '4 ticks per bar'],
                ['high', 'High detalization', '~24 ticks per bar'],
              ] as const).map(([id, lbl, hint]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => { setDetalization(id); setOpenPop(null); }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-[14px] leading-[20px] cursor-pointer',
                    detalization === id ? 'bg-[#1f1f1f] text-white font-medium' : 'text-[#131722] font-normal hover:bg-[#f0f3fa]',
                  )}
                >
                  <span>{lbl}</span>
                  <span className={cn('text-[12px] font-normal', detalization === id ? 'text-white/80' : 'text-[#787b86]')}>{hint}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 4. Script execution popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenPop((p) => (p === 'exec' ? null : 'exec'))}
            className={cn('flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 hover:bg-[#f0f3fa] cursor-pointer', openPop === 'exec' && 'bg-[#e8ebf2]')}
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 13l4-4 4 4 4-4 4 4" />
              <path d="M8 4v4M6 6l2 2 2-2" />
              <path d="M16 20v-4M14 18l2-2 2 2" />
            </svg>
            <span>Script execution</span>
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#131722] px-1 text-[10px] font-semibold text-white">{execCount}</span>
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" className={cn('text-[#787b86] transition-transform', openPop === 'exec' && 'rotate-180')}>
              <path d="M2.5 4.5 6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {openPop === 'exec' && (
            <div style={{ ...TV_FONT, boxShadow: '0 6px 24px rgba(0,0,0,0.14)' }} className="absolute left-0 top-[36px] z-[90] w-[262px] rounded-[12px] border border-[#ebebeb] bg-white p-2">
              <div className="mb-1.5 flex items-center justify-between border-b border-[#ebebeb] px-2.5 pt-1 pb-2.5">
                <span className="text-[14px] font-semibold text-[#000000]">Script execution</span>
                <button
                  type="button"
                  onClick={() => setExecOpts({ barClose: true, orderFill: false, realtimeTick: false })}
                  className="text-[14px] font-medium text-[#b2b5be] hover:text-[#131722] cursor-pointer"
                >
                  Reset
                </button>
              </div>
              {([
                ['barClose', 'On bar close'],
                ['orderFill', 'On order fill'],
                ['realtimeTick', 'On realtime bar tick'],
              ] as const).map(([key, lbl]) => (
                <label key={key} className="flex items-center gap-2.5 rounded-[8px] px-3 py-2 text-[14px] font-normal leading-[20px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={execOpts[key]}
                    onChange={() => setExecOpts((p) => ({ ...p, [key]: !p[key] }))}
                    className="h-4 w-4 accent-[#131722]"
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        {/* 5. TradingView original Settings gear & Add Alert icons */}
        <span className="h-4 w-px bg-[#e0e3eb] mx-0.5" />
        <button
          type="button"
          title="Strategy settings"
          onClick={() => setSettingsOpen(true)}
          className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="26" height="26" fill="currentColor"><path fillRule="evenodd" d="M18 14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"/><path fillRule="evenodd" d="M8.5 5h11l5 9-5 9h-11l-5-9 5-9Zm-3.86 9L9.1 6h9.82l4.45 8-4.45 8H9.1l-4.45-8Z"/></svg>
        </button>
        <button
          type="button"
          title="Create alert on strategy"
          onClick={() => setAlertOpen(true)}
          className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f0f3fa] cursor-pointer"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="26" height="26" fill="currentColor"><path d="m19.54 4.5 3.96 4.32-.74.68-3.96-4.32.74-.68ZM7.46 4.5 3.5 8.82l.74.68L8.2 5.18l-.74-.68ZM19.74 10.33A7.5 7.5 0 0 1 21 14.5v.5h1v-.5a8.5 8.5 0 1 0-8.5 8.5h.5v-1h-.5a7.5 7.5 0 1 1 6.24-11.67Z"/><path d="M13 9v5h-3v1h4V9h-1ZM19 20v-4h1v4h4v1h-4v4h-1v-4h-4v-1h4Z"/></svg>
        </button>
      </div>

      {viewMode === 'table' && (
        <div style={TV_FONT} className="-mx-5 bg-white">
          <div className="sticky -top-3 z-20 grid grid-cols-[1.05fr_0.75fr_1.25fr_1.25fr_1.15fr_1.15fr_0.9fr_30px] items-center border-b border-[#ebebeb] bg-white px-5 pt-3 pb-2.5 text-[13px] font-normal text-[#787b86]">
            <span>Trade number</span>
            <span>Status</span>
            <span>Entry date</span>
            <span className="font-medium text-[#131722]">Exit date ↓</span>
            <span className="text-right">Size</span>
            <span className="text-right">Total PnL</span>
            <span className="text-right">Total PnL %</span>
            <span className="flex justify-end text-[#131722]" title="Columns">
              <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.3">
                <rect x="2.5" y="3" width="3" height="12" rx="0.6" />
                <rect x="7.5" y="3" width="3" height="12" rx="0.6" />
                <rect x="12.5" y="3" width="3" height="12" rx="0.6" />
              </svg>
            </span>
          </div>
          <div className="divide-y divide-[#f0f0f0]">
            {filteredTrades.slice().reverse().slice(0, 100).map((t, i) => {
              const tradeNum = filteredTrades.length - i;
              const isWin = t.pnlUsd >= 0;
              const isOpen = expandedTradeIdx === i;
              const qty = t.entryPrice > 0 ? capital / t.entryPrice : 0;
              const fmtDate = (ms: number) =>
                new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) +
                ', ' +
                new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
              return (
                <div key={`${t.entryTime}-${i}`}>
                  <button
                    type="button"
                    onClick={() => setExpandedTradeIdx(isOpen ? null : i)}
                    className="grid w-full grid-cols-[1.05fr_0.75fr_1.25fr_1.25fr_1.15fr_1.15fr_0.9fr_30px] items-center px-5 py-3.5 text-left text-[14px] leading-[20px] tabular-nums hover:bg-[#f2f3f5]/70 cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-normal text-[#131722]">
                      <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" className={cn('text-[#787b86] transition-transform', isOpen ? 'rotate-180' : '-rotate-90')}>
                        <path d="M2.5 4.5 6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <span>{tradeNum}</span>
                      <span className={cn('text-[14px] leading-none', t.side === 'long' ? 'text-[#2962ff]' : 'text-[#f23645]')}>{t.side === 'long' ? '↗' : '↘'}</span>
                    </span>
                    <span>
                      <span className={cn('inline-block rounded-[4px] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide', isWin ? 'bg-[#e6f7f4] text-[#089981]' : 'bg-[#fdebed] text-[#f23645]')}>
                        {isWin ? 'WIN' : 'LOSS'}
                      </span>
                    </span>
                    <span className="text-[#131722] whitespace-nowrap">{fmtDate(t.entryTime)}</span>
                    <span className="text-[#131722] whitespace-nowrap">{fmtDate(t.exitTime)}</span>
                    <span className="text-right text-[#131722]">
                      <div>{qty.toFixed(qty >= 10 ? 2 : 4)}</div>
                      <div className="text-[12px] text-[#787b86]">{(capital / 1000).toFixed(2)}K <span className="text-[10.5px]">{currency}</span></div>
                    </span>
                    <span className={cn('text-right font-medium', isWin ? 'text-[#089981]' : 'text-[#f23645]')}>
                      {isWin ? '+' : ''}{t.pnlUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                      <span className="text-[11px] font-normal">{currency}</span>
                    </span>
                    <span className={cn('text-right font-medium', isWin ? 'text-[#089981]' : 'text-[#f23645]')}>
                      {isWin ? '+' : ''}{t.pnlPct.toFixed(2)}%
                    </span>
                    <span />
                  </button>

                  {isOpen && (
                    <div className="mx-5 mb-4 rounded-[12px] border border-[#ebebeb] bg-white px-5 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                      <div className="grid grid-cols-[1fr_1.4fr_1.1fr_1.2fr_1.1fr] border-b border-[#f0f0f0] pb-2 text-[13px] text-[#787b86]">
                        <span>Side</span>
                        <span className="font-medium text-[#131722]">Date ↓</span>
                        <span>Signal</span>
                        <span className="text-right">Quantity</span>
                        <span className="text-right">Price</span>
                      </div>
                      <div className="divide-y divide-[#f0f0f0] text-[14px] tabular-nums">
                        <div className="grid grid-cols-[1fr_1.4fr_1.1fr_1.2fr_1.1fr] py-2.5">
                          <span className="text-[#131722]">{t.side === 'long' ? 'Sell' : 'Buy'}</span>
                          <span className="text-[#131722]">{fmtDate(t.exitTime)}</span>
                          <span className="text-[#131722]">{t.side === 'long' ? 'Sell' : 'Buy'}</span>
                          <span className="text-right text-[#131722]">{t.side === 'long' ? '-' : ''}{qty.toFixed(qty >= 10 ? 2 : 4)}</span>
                          <span className="text-right text-[#131722]">{t.exitPrice.toFixed(2)}</span>
                        </div>
                        <div className="grid grid-cols-[1fr_1.4fr_1.1fr_1.2fr_1.1fr] py-2.5">
                          <span className="text-[#131722]">{t.side === 'long' ? 'Buy' : 'Sell'}</span>
                          <span className="text-[#131722]">{fmtDate(t.entryTime)}</span>
                          <span className="text-[#131722]">{t.side === 'long' ? 'Buy' : 'Sell'}</span>
                          <span className="text-right text-[#131722]">{t.side === 'short' ? '-' : ''}{qty.toFixed(qty >= 10 ? 2 : 4)}</span>
                          <span className="text-right text-[#131722]">{t.entryPrice.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {filteredTrades.length === 0 && (
              <div className="px-5 py-10 text-center text-[14px] text-[#787b86]">No trades generated yet.</div>
            )}
          </div>
        </div>
      )}

      {/* Equity / PnL / Drawdown card */}
      {viewMode === 'chart' && (
          <>
          <div className="rounded-[12px] border border-[#e0e3eb] p-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-[6px]">
                <div
                  className="flex items-center h-[34px] rounded-[8px] p-[3px] gap-[3px]"
                  style={{ backgroundColor: 'rgb(242, 242, 242)' }}
                >
                  {([['equity', 'Equity'], ['pnl', 'Cumulative PnL'], ['drawdown', 'Drawdown']] as const).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setChartTab(id)}
                      className={cn(
                        'h-[28px] rounded-[5px] px-[12px] text-[14px] font-medium leading-[18px] cursor-pointer transition-colors',
                        chartTab === id
                          ? 'bg-white text-[#000000] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                          : 'bg-transparent text-[#464646] hover:text-[#000000]',
                      )}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <span className="flex h-[28px] w-[28px] items-center justify-center text-[#9598a1]" title="Equity, cumulative PnL, and drawdown computed from loaded chart bars">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18">
                    <path fill="currentColor" fillRule="evenodd" d="M9 17A8 8 0 1 0 9 1a8 8 0 0 0 0 16Zm-1-4a1 1 0 1 0 2 0 1 1 0 0 0-2 0Zm2.83-3.52c-.49.43-.97.85-1.06 1.52H8.26c.08-1.18.74-1.69 1.32-2.13.49-.38.92-.71.92-1.37C10.5 6.67 9.82 6 9 6s-1.5.67-1.5 1.5V8H6v-.5a3 3 0 1 1 6 0c0 .96-.6 1.48-1.17 1.98Z" />
                  </svg>
                </span>
              </div>
              <div
                className="flex items-center h-[34px] rounded-[8px] p-[3px] gap-[3px]"
                style={{ backgroundColor: 'rgb(242, 242, 242)' }}
              >
                {(['$', '%'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnit(u)}
                    className={cn(
                      'h-[28px] w-[32px] rounded-[5px] text-[14px] font-medium leading-[18px] cursor-pointer transition-colors',
                      unit === u
                        ? 'bg-white text-[#000000] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                        : 'bg-transparent text-[#464646] hover:text-[#000000]',
                    )}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
            {(() => {
              const rawBars = chartTab === 'pnl' ? getBars() : [];
              const bhBase = rawBars.length >= 20 ? rawBars[20].close : 0;
              const bhMap = new Map<number, number>();
              if (chartTab === 'pnl' && bhBase > 0) {
                for (let i = 20; i < rawBars.length; i++) {
                  const pct = ((rawBars[i].close - bhBase) / bhBase) * 100;
                  bhMap.set(rawBars[i].time, unit === '%' ? pct : (pct / 100) * capital);
                }
              }
              const bhVals = stats.equity.map((p) => bhMap.get(p.time) ?? 0);
              const bhLast = bhVals.length ? bhVals[bhVals.length - 1] : 0;
              const bhPath = chartTab === 'pnl' && bhVals.length > 1
                ? bhVals.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ')
                : '';

              const activeIdx = crossIdx != null && curveVals[crossIdx] != null ? crossIdx : curveVals.length - 1;
              const dispVal = activeIdx >= 0 ? curveVals[activeIdx] : lastVal;
              const dispBh = activeIdx >= 0 && bhVals[activeIdx] != null ? bhVals[activeIdx] : bhLast;

              return (
                <>
                  <div style={TV_FONT} className="mb-2 flex flex-col items-start gap-1 text-[13px] tabular-nums">
                    {legendOpen && (
                      <>
                        <div className={cn('group flex items-center gap-1.5 rounded-[6px] border border-transparent px-1.5 py-0.5 hover:border-[#e0e3eb] hover:bg-white transition-colors', !showMainLine && 'opacity-50')}>
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: chartTab === 'drawdown' ? '#f23645' : '#089981' }} />
                          <span className="text-[#131722] font-normal">
                            {chartTab === 'equity' ? 'Equity' : chartTab === 'pnl' ? 'Cumulative PnL' : 'Drawdown'}
                          </span>
                          <span className={cn('font-medium', chartTab === 'drawdown' || dispVal < 0 ? 'text-[#f23645]' : 'text-[#089981]')}>
                            {unit === '%'
                              ? `${chartTab !== 'drawdown' && dispVal >= 0 ? '+' : ''}${dispVal.toFixed(2)}%`
                              : `${chartTab !== 'drawdown' && dispVal >= 0 ? '+' : ''}${dispVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                          </span>
                          <button
                            type="button"
                            title={showMainLine ? 'Hide series' : 'Show series'}
                            onClick={() => setShowMainLine((v) => !v)}
                            className={cn(
                              'ml-1 flex h-5 w-5 items-center justify-center rounded-[4px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer transition-opacity',
                              showMainLine ? 'opacity-0 group-hover:opacity-100' : 'opacity-100',
                            )}
                          >
                            {showMainLine ? (
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="2.75" /></svg>
                            ) : (
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="2.75" /><path d="M4 20L20 4" /></svg>
                            )}
                          </button>
                        </div>
                        {chartTab === 'pnl' && (
                          <div className={cn('group flex items-center gap-1.5 rounded-[6px] border border-transparent px-1.5 py-0.5 hover:border-[#e0e3eb] hover:bg-white transition-colors', !showBhLine && 'opacity-50')}>
                            <span className="h-2 w-2 rounded-full bg-[#9598a1]" />
                            <span className="text-[#131722] font-normal">Buy and hold</span>
                            <span className="font-medium text-[#787b86]">
                              {unit === '%' ? `${dispBh.toFixed(2)}%` : dispBh.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                            <button
                              type="button"
                              title={showBhLine ? 'Hide benchmark' : 'Show benchmark'}
                              onClick={() => setShowBhLine((v) => !v)}
                              className="ml-1 flex h-5 w-5 items-center justify-center rounded-[4px] text-[#787b86] opacity-0 group-hover:opacity-100 hover:bg-[#f0f3fa] hover:text-[#131722] cursor-pointer transition-opacity"
                            >
                              {showBhLine ? (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="2.6" /></svg>
                              ) : (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 3l18 18M10.6 10.6a2.6 2.6 0 003.6 3.6M6.7 6.7C4.2 8.4 2.5 11.2 2 12c.8 1.5 4.2 6.5 10 6.5 1.8 0 3.4-.5 4.8-1.2M9.9 5.2A9.8 9.8 0 0112 5c5.8 0 9.2 5 10 7-.4.8-1.3 2.1-2.6 3.4" strokeLinecap="round" /></svg>
                              )}
                            </button>
                          </div>
                        )}
                        <div className={cn('group flex items-center gap-1.5 rounded-[6px] border border-transparent px-1.5 py-0.5 hover:border-[#e0e3eb] hover:bg-white transition-colors', !showMarginCalls && 'opacity-50')}>
                          <span className="h-2 w-2 rounded-full bg-[#f23645]" />
                          <span className="text-[#131722] font-normal">Margin calls</span>
                          <span className="font-medium text-[#f23645]">{stats.marginCalls}</span>
                          <button
                            type="button"
                            title={showMarginCalls ? 'Hide margin calls' : 'Show margin calls'}
                            onClick={() => setShowMarginCalls((v) => !v)}
                            className="ml-1 flex h-5 w-5 items-center justify-center rounded-[4px] text-[#787b86] opacity-0 group-hover:opacity-100 hover:bg-[#f0f3fa] hover:text-[#131722] cursor-pointer transition-opacity"
                          >
                            {showMarginCalls ? (
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="2.6" /></svg>
                            ) : (
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 3l18 18M10.6 10.6a2.6 2.6 0 003.6 3.6M6.7 6.7C4.2 8.4 2.5 11.2 2 12c.8 1.5 4.2 6.5 10 6.5 1.8 0 3.4-.5 4.8-1.2M9.9 5.2A9.8 9.8 0 0112 5c5.8 0 9.2 5 10 7-.4.8-1.3 2.1-2.6 3.4" strokeLinecap="round" /></svg>
                            )}
                          </button>
                        </div>
                      </>
                    )}
                    <button
                      type="button"
                      title={legendOpen ? 'Hide legend' : 'Show legend'}
                      onClick={() => setLegendOpen((v) => !v)}
                      className="ml-1 flex h-[22px] items-center gap-1 rounded-[5px] border border-[#e0e3eb] bg-white px-1.5 text-[12px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                    >
                      <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.7" className={cn('transition-transform', legendOpen ? 'rotate-180' : '')}>
                        <path d="M2.5 4.5 6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      {!legendOpen && <span>{chartTab === 'pnl' ? 3 : 2}</span>}
                    </button>
                  </div>

                  {stats.equity.length === 0 ? (
                    <div className="flex h-[180px] items-center justify-center text-[13px] text-[#787b86]">
                      Load at least 30 bars on the chart to run backtest on {symbol}.
                    </div>
                  ) : (
                    <div className="w-full">
                      <div className="flex items-stretch gap-2">
                        <div className="relative flex-1 min-w-0 h-[220px]">
                          <svg
                            style={TV_FONT}
                            viewBox={`0 0 ${svgW} ${svgH}`}
                            preserveAspectRatio="none"
                            className="w-full h-full cursor-crosshair block"
                            onMouseMove={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                              setCrossIdx(Math.round(ratio * (curveVals.length - 1)));
                            }}
                            onMouseLeave={() => setCrossIdx(null)}
                          >
                            <defs>
                              <clipPath id="tv-eq-above">
                                <rect x="0" y="0" width={svgW} height={Math.max(0, zeroY)} />
                              </clipPath>
                              <clipPath id="tv-eq-below">
                                <rect x="0" y={Math.max(0, zeroY)} width={svgW} height={svgH} />
                              </clipPath>
                            </defs>
                            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                              const gy = yOf(minV + f * spanV);
                              return <line key={f} x1="0" y1={gy} x2={svgW} y2={gy} stroke="#e9ecf2" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />;
                            })}
                            <line x1="0" y1={zeroY} x2={svgW} y2={zeroY} stroke="#b2b5be" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                            {showMainLine && (
                              <>
                                <path d={areaPath} fill="#089981" fillOpacity="0.12" clipPath="url(#tv-eq-above)" />
                                <path d={areaPath} fill="#f23645" fillOpacity="0.10" clipPath="url(#tv-eq-below)" />
                              </>
                            )}
                            {bhPath && showBhLine && <path d={bhPath} fill="none" stroke="#9598a1" strokeWidth="1.2" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
                            {showMainLine && (
                              <>
                                <path d={linePath} fill="none" stroke="#089981" strokeWidth="1.6" clipPath="url(#tv-eq-above)" vectorEffect="non-scaling-stroke" />
                                <path d={linePath} fill="none" stroke="#f23645" strokeWidth="1.6" clipPath="url(#tv-eq-below)" vectorEffect="non-scaling-stroke" />
                              </>
                            )}
                            {crossIdx != null && curveVals[crossIdx] != null && (
                              <line x1={xOf(crossIdx)} y1="0" x2={xOf(crossIdx)} y2={svgH} stroke="#b2b5be" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                            )}
                          </svg>
                          {crossIdx != null && curveVals[crossIdx] != null && (
                            <div
                              style={{
                                ...TV_FONT,
                                left: `${Math.min(92, Math.max(8, (crossIdx / Math.max(1, curveVals.length - 1)) * 100))}%`,
                              }}
                              className="pointer-events-none absolute -bottom-[22px] -translate-x-1/2 rounded-[4px] bg-[#131722] px-2.5 py-0.5 text-[11px] font-medium text-white whitespace-nowrap z-10"
                            >
                              {new Date(stats.equity[crossIdx].time).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: '2-digit' })}{' '}
                              {new Date(stats.equity[crossIdx].time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          )}
                        </div>
                        {/* Crisp right-side HTML axis ticks (never stretched) */}
                        <div style={TV_FONT} className="relative w-[68px] shrink-0 h-[220px] text-[11.5px] text-[#787b86] tabular-nums">
                          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                            const val = minV + f * spanV;
                            const topPct = (yOf(val) / svgH) * 100;
                            return (
                              <span key={f} className="absolute right-0 -translate-y-1/2" style={{ top: `${topPct}%` }}>
                                {unit === '%' ? `${val.toFixed(2)}%` : val.toFixed(0)}
                              </span>
                            );
                          })}
                          {bhPath && showBhLine && (
                            <span
                              className="absolute right-0 -translate-y-1/2 rounded-[4px] bg-[#9598a1] px-1.5 py-0.5 text-[11px] font-semibold text-white"
                              style={{ top: `${Math.max(5, Math.min(95, (yOf(bhLast) / svgH) * 100))}%` }}
                            >
                              {unit === '%' ? `${bhLast.toFixed(2)}%` : bhLast.toFixed(0)}
                            </span>
                          )}
                          <span
                            className="absolute right-0 -translate-y-1/2 rounded-[4px] px-1.5 py-0.5 text-[11px] font-semibold text-white"
                            style={{
                              top: `${Math.max(5, Math.min(95, (yOf(lastVal) / svgH) * 100))}%`,
                              backgroundColor: lineColor,
                            }}
                          >
                            {unit === '%' ? `${lastVal.toFixed(2)}%` : `${lastVal >= 0 ? '+' : ''}${lastVal.toFixed(0)}`}
                          </span>
                        </div>
                      </div>
                      {/* Bottom date axis ticks */}
                      <div style={TV_FONT} className="mt-2 flex justify-between pr-[76px] text-[11.5px] text-[#131722] tabular-nums">
                        {[0, 0.2, 0.4, 0.6, 0.8, 0.98].map((f, idx) => {
                          const bi = Math.min(stats.equity.length - 1, Math.round(f * (stats.equity.length - 1)));
                          const dt = new Date(stats.equity[bi].time);
                          return (
                            <span key={idx} className={idx === 0 ? 'font-semibold' : 'font-normal'}>
                              {dt.toLocaleDateString('en-US', idx === 0 ? { year: 'numeric', month: 'short' } : { month: 'short', day: 'numeric' })}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>

          {/* 4 KPI cards (TradingView Trebuchet MS layout) */}
          <div style={TV_FONT} className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-[12px] border border-[#ebebeb] p-4">
              <div className="text-[13px] font-medium text-[#131722]">Total PnL</div>
              <div className={cn('mt-1.5 text-[16px] font-medium tabular-nums', stats.totalPnlUsd >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                {stats.totalPnlUsd >= 0 ? '+' : ''}{stats.totalPnlUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                <span className="text-[11px] font-normal">{currency}</span>
              </div>
              <div className={cn('mt-0.5 text-[14px] tabular-nums', stats.totalPnlPct >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                {stats.totalPnlPct >= 0 ? '+' : ''}{stats.totalPnlPct.toFixed(2)}%
              </div>
            </div>
            <div className="rounded-[12px] border border-[#ebebeb] p-4">
              <div className="text-[13px] font-medium text-[#131722]">Max drawdown</div>
              <div className="mt-1.5 text-[16px] font-medium tabular-nums text-[#131722]">
                {stats.maxDdUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                <span className="text-[11px] font-normal text-[#787b86]">{currency}</span>{' '}
                <span className="text-[14px]">{stats.maxDdPct.toFixed(2)}%</span>
              </div>
            </div>
            <div className="rounded-[12px] border border-[#ebebeb] p-4">
              <div className="text-[13px] font-medium text-[#131722]">Profitable trades</div>
              <div className="mt-1.5 text-[16px] font-medium tabular-nums text-[#131722]">
                {stats.winRate.toFixed(2)}% <span className="text-[14px] font-normal text-[#131722]">{stats.wins}/{stats.trades.length}</span>
              </div>
            </div>
            <div className="rounded-[12px] border border-[#ebebeb] p-4">
              <div className="text-[13px] font-medium text-[#131722]">Profit factor</div>
              <div className="mt-1.5 text-[16px] font-medium tabular-nums text-[#131722]">
                {stats.profitFactor.toFixed(3)}
              </div>
            </div>
          </div>

          {/* All metrics toggle + TradingView Metrics table */}
          <div style={TV_FONT} className="space-y-3">
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setShowMetrics((v) => !v)}
                className="flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-[13.5px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <span>All metrics</span>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18" className={cn('transition-transform', showMetrics && 'rotate-180')}>
                  <path fill="currentColor" d="m4.67 7.38.66-.76L9 9.84l3.67-3.22.66.76L9 11.16 4.67 7.38Z" />
                </svg>
              </button>
            </div>

            {showMetrics && (() => {
              const subset = (side: 'all' | 'long' | 'short') => {
                const list = stats.trades.filter((t) => side === 'all' || t.side === side);
                const w = list.filter((t) => t.pnlUsd > 0);
                const l = list.filter((t) => t.pnlUsd < 0);
                const gp = w.reduce((s, t) => s + t.pnlUsd, 0);
                const gl = Math.abs(l.reduce((s, t) => s + t.pnlUsd, 0));
                const netPct = list.reduce((s, t) => s + t.pnlPct, 0);
                const avgHoldMs = list.length ? list.reduce((s, t) => s + Math.max(0, t.exitTime - t.entryTime), 0) / list.length : 0;
                const h = Math.floor(avgHoldMs / 3_600_000);
                const m = Math.floor((avgHoldMs % 3_600_000) / 60_000);
                return {
                  count: list.length,
                  netPct,
                  winRate: list.length ? (w.length / list.length) * 100 : null,
                  pf: gl > 0 ? gp / gl : gp > 0 ? 9.99 : 0,
                  avgWin: w.length ? w.reduce((s, t) => s + t.pnlPct, 0) / w.length : null,
                  avgLoss: l.length ? l.reduce((s, t) => s + t.pnlPct, 0) / l.length : null,
                  hold: list.length ? `${h}h ${m}m` : '—',
                };
              };
              const a = subset('all');
              const lo = subset('long');
              const sh = subset('short');
              const fmtPct = (v: number | null, signed = false) =>
                v == null ? '—' : `${signed && v > 0 ? '+' : ''}${v.toFixed(2)}%`;
              const rows: Array<{ label: string; all: string; lng: string; sht: string; color?: (v: string) => string }> = [
                { label: 'Total PnL', all: fmtPct(stats.totalPnlPct, true), lng: '', sht: '', color: (v) => (v.startsWith('-') ? 'text-[#f23645]' : v.startsWith('+') ? 'text-[#089981]' : 'text-[#131722]') },
                { label: 'Net profit', all: fmtPct(a.netPct, true), lng: fmtPct(lo.netPct, true), sht: fmtPct(sh.netPct, true), color: (v) => (v.startsWith('-') ? 'text-[#f23645]' : v.startsWith('+') ? 'text-[#089981]' : 'text-[#131722]') },
                { label: 'Max drawdown', all: `-${stats.maxDdPct.toFixed(2)}%`, lng: '', sht: '', color: () => 'text-[#f23645]' },
                { label: 'Win rate', all: fmtPct(a.winRate), lng: fmtPct(lo.winRate), sht: fmtPct(sh.winRate) },
                { label: 'Profit factor', all: a.pf.toFixed(3), lng: lo.pf.toFixed(3), sht: sh.pf.toFixed(3) },
                { label: 'Total trades', all: a.count.toLocaleString(), lng: lo.count.toLocaleString(), sht: sh.count.toLocaleString() },
                { label: 'Average holding time', all: a.hold, lng: lo.hold, sht: sh.hold },
                { label: 'Average win', all: fmtPct(a.avgWin, true), lng: fmtPct(lo.avgWin, true), sht: fmtPct(sh.avgWin, true), color: (v) => (v === '—' ? 'text-[#131722]' : 'text-[#089981]') },
                { label: 'Average loss', all: fmtPct(a.avgLoss), lng: fmtPct(lo.avgLoss), sht: fmtPct(sh.avgLoss), color: (v) => (v === '—' ? 'text-[#131722]' : 'text-[#f23645]') },
              ];
              return (
                <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h4 className="text-[18px] font-semibold text-[#131722]">Metrics</h4>
                  </div>
                  <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr] border-b border-[#f0f0f0] pb-2 text-[13px] text-[#787b86]">
                    <span />
                    <span className="text-right">All</span>
                    <span className="text-right">Long</span>
                    <span className="text-right">Short</span>
                  </div>
                  <div className="divide-y divide-[#f0f0f0]">
                    {rows.map((row) => (
                      <div key={row.label} className="grid grid-cols-[1.5fr_1fr_1fr_1fr] items-center py-3 text-[14px] tabular-nums">
                        <span className="font-normal text-[#131722]">{row.label}</span>
                        <span className={cn('text-right font-medium', row.color ? row.color(row.all) : 'text-[#131722]')}>{row.all}</span>
                        <span className={cn('text-right font-medium', row.color ? row.color(row.lng) : 'text-[#131722]')}>{row.lng}</span>
                        <span className={cn('text-right font-medium', row.color ? row.color(row.sht) : 'text-[#131722]')}>{row.sht}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Performance analysis */}
          <div style={TV_FONT} className="space-y-3">
            <div>
              <h3 className="text-[20px] font-semibold leading-[26px] text-[#000000]">Performance analysis</h3>
              <p className="mt-0.5 text-[14px] font-normal text-[#464646]">Where the money comes from and what it costs.</p>
            </div>
            <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div
                  className="flex flex-wrap items-center h-[34px] rounded-[8px] p-[3px] gap-[3px] w-fit"
                  style={{ backgroundColor: 'rgb(242, 242, 242)' }}
                >
                  {([
                    ['breakdown', 'Breakdown'],
                    ['periodical', 'Periodical'],
                    ['benchmark', 'Benchmarking'],
                    ['margin', 'Margin usage'],
                    ['growth', 'Growth and decline'],
                  ] as const).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPerfTab(id)}
                      className={cn(
                        'h-[28px] rounded-[5px] px-[12px] text-[14px] font-medium leading-[18px] cursor-pointer transition-colors whitespace-nowrap',
                        perfTab === id
                          ? 'bg-white text-[#000000] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                          : 'bg-transparent text-[#464646] hover:text-[#000000]',
                      )}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {perfTab === 'breakdown' && (
                  <div className="flex items-center h-[34px] rounded-[8px] p-[3px] gap-[3px]" style={{ backgroundColor: 'rgb(242, 242, 242)' }}>
                    {([['signals', 'By signals'], ['side', 'By side']] as const).map(([id, lbl]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setBreakdownMode(id)}
                        className={cn(
                          'h-[28px] rounded-[5px] px-[12px] text-[14px] font-medium leading-[18px] cursor-pointer',
                          breakdownMode === id ? 'bg-white text-[#000000] shadow-[0_1px_2px_rgba(0,0,0,0.06)]' : 'text-[#464646]',
                        )}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                )}

                {(perfTab === 'periodical' || perfTab === 'benchmark') && (
                  <div className="flex items-center h-[34px] rounded-[8px] p-[3px] gap-[3px]" style={{ backgroundColor: 'rgb(242, 242, 242)' }}>
                    {(['D', 'W', 'Q', 'Y'] as const).map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBucketMode(b)}
                        className={cn(
                          'h-[28px] w-[32px] rounded-[5px] text-[14px] font-medium leading-[18px] cursor-pointer',
                          bucketMode === b ? 'bg-white text-[#000000] shadow-[0_1px_2px_rgba(0,0,0,0.06)]' : 'text-[#464646]',
                        )}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Tab 1: Breakdown */}
              {perfTab === 'breakdown' && (() => {
                const buildBar = (label: string, list: TradeRec[]) => {
                  const win = list.filter((t) => t.pnlUsd > 0).reduce((s, t) => s + t.pnlUsd, 0);
                  const loss = Math.abs(list.filter((t) => t.pnlUsd < 0).reduce((s, t) => s + t.pnlUsd, 0));
                  const net = win - loss;
                  const fee = list.length * (capital * 0.0006);
                  const tot = Math.max(1, win + loss + fee);
                  return { label, net, feePct: (fee / tot) * 100, lossPct: (loss / tot) * 100, winPct: (win / tot) * 100 };
                };
                const rows = breakdownMode === 'signals'
                  ? [
                    buildBar('All signals', stats.trades),
                    buildBar('Buy', stats.trades.filter((t) => t.side === 'long')),
                    buildBar('Sell', stats.trades.filter((t) => t.side === 'short')),
                  ]
                  : [
                    buildBar('Both sides', stats.trades),
                    buildBar('↗ Longs', stats.trades.filter((t) => t.side === 'long')),
                    buildBar('↘ Shorts', stats.trades.filter((t) => t.side === 'short')),
                  ];
                return (
                  <div className="space-y-4">
                    <div className="text-[16px] font-semibold text-[#000000]">Profits and losses</div>
                    <div className="divide-y divide-[#f0f0f0]">
                      {rows.map((r) => (
                        <div key={r.label} className="grid grid-cols-[120px_1fr_130px] items-center gap-4 py-3 text-[14px]">
                          <span className="text-[#131722]">{r.label}</span>
                          <div className="flex h-[8px] w-full overflow-hidden rounded-full bg-[#f2f2f2]">
                            <div style={{ width: `${r.feePct}%`, backgroundColor: '#f5c26b' }} />
                            <div style={{ width: `${r.lossPct}%`, backgroundColor: '#f23645' }} />
                            <div style={{ width: `${r.winPct}%`, backgroundColor: '#089981' }} />
                          </div>
                          <span className={cn('text-right font-medium tabular-nums', r.net >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                            {r.net >= 0 ? '+' : ''}{r.net.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                            <span className="text-[11px] font-normal">{currency}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Tab 2 & 3: Periodical & Benchmarking */}
              {(perfTab === 'periodical' || perfTab === 'benchmark') && (() => {
                const bucketMs = bucketMode === 'D' ? 86_400_000 : bucketMode === 'W' ? 7 * 86_400_000 : bucketMode === 'Q' ? 91 * 86_400_000 : 365 * 86_400_000;
                const map = new Map<number, { strat: number; bh: number }>();
                for (const t of stats.trades) {
                  const k = Math.floor(t.exitTime / bucketMs) * bucketMs;
                  const cur = map.get(k) ?? { strat: 0, bh: 0 };
                  cur.strat += t.pnlUsd;
                  map.set(k, cur);
                }
                const rawBars = getBars();
                for (let i = 1; i < rawBars.length; i++) {
                  const k = Math.floor(rawBars[i].time / bucketMs) * bucketMs;
                  const cur = map.get(k);
                  if (cur) cur.bh += ((rawBars[i].close - rawBars[i - 1].close) / Math.max(1e-9, rawBars[i - 1].close)) * capital * 0.25;
                }
                const buckets = [...map.entries()].sort((a, b) => a[0] - b[0]).slice(-14);
                const maxAbs = Math.max(1, ...buckets.flatMap(([, v]) => [Math.abs(v.strat), perfTab === 'benchmark' ? Math.abs(v.bh) : 0]));
                return (
                  <div className="space-y-3">
                    <div className="text-[16px] font-semibold text-[#000000]">
                      {perfTab === 'periodical'
                        ? `${bucketMode === 'D' ? 'Daily' : bucketMode === 'W' ? 'Weekly' : bucketMode === 'Q' ? 'Quarterly' : 'Yearly'} PnL`
                        : 'Strategy vs benchmark'}
                    </div>
                    {buckets.length === 0 ? (
                      <div className="py-12 text-center text-[13px] text-[#787b86]">No completed trades in range.</div>
                    ) : (
                      <>
                        <div className="flex items-stretch h-[200px] gap-2 border-b border-[#e0e3eb] px-2">
                          <div className="relative flex flex-1 items-center gap-2">
                            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-[#b2b5be]" />
                            {buckets.map(([ts, v]) => {
                              const sPct = (Math.abs(v.strat) / maxAbs) * 46;
                              const bPct = (Math.abs(v.bh) / maxAbs) * 46;
                              return (
                                <div key={ts} className="relative flex-1 h-full flex flex-col items-center justify-center" title={`${new Date(ts).toLocaleDateString()}: ${v.strat.toFixed(2)} ${currency}`}>
                                  {perfTab === 'periodical' ? (
                                    <div
                                      className="w-[70%] rounded-[2px] absolute"
                                      style={{
                                        height: `${Math.max(2, sPct)}%`,
                                        backgroundColor: v.strat >= 0 ? '#089981' : '#f23645',
                                        bottom: v.strat >= 0 ? '50%' : undefined,
                                        top: v.strat < 0 ? '50%' : undefined,
                                      }}
                                    />
                                  ) : (
                                    <div className="relative flex w-full h-full items-center justify-center gap-0.5">
                                      <div className="relative h-full w-[42%]">
                                        <div className="absolute inset-x-0 rounded-[2px]" style={{ height: `${Math.max(2, sPct)}%`, backgroundColor: '#2962ff', bottom: v.strat >= 0 ? '50%' : undefined, top: v.strat < 0 ? '50%' : undefined }} />
                                      </div>
                                      <div className="relative h-full w-[42%]">
                                        <div className="absolute inset-x-0 rounded-[2px]" style={{ height: `${Math.max(2, bPct)}%`, backgroundColor: '#c2c5cc', bottom: v.bh >= 0 ? '50%' : undefined, top: v.bh < 0 ? '50%' : undefined }} />
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          <div className="flex flex-col justify-between pl-2 text-[11px] text-[#464646] tabular-nums">
                            <span>{maxAbs.toFixed(0)}</span>
                            <span>0.00</span>
                            <span>-{maxAbs.toFixed(0)}</span>
                          </div>
                        </div>
                        <div className="flex justify-center gap-5 text-[13px] text-[#464646]">
                          {perfTab === 'periodical' ? (
                            <>
                              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#089981]" />Realized profit</span>
                              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f23645]" />Realized loss</span>
                            </>
                          ) : (
                            <>
                              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2962ff]" />Strategy PnL</span>
                              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#c2c5cc]" />Buy and hold PnL</span>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              {/* Tab 4: Margin usage */}
              {perfTab === 'margin' && (() => {
                const pts = stats.equity.slice(-160);
                const mw = 820;
                const mh = 180;
                const mPath = pts.map((p, i) => {
                  const util = Math.min(100, Math.max(0, p.marginUtilPct));
                  const x = pts.length <= 1 ? 0 : (i / (pts.length - 1)) * mw;
                  const y = mh - (util / 100) * mh;
                  return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
                }).join(' ');
                return (
                  <div style={TV_FONT} className="space-y-3">
                    <div className="text-[16px] font-semibold text-[#000000]">Margin utilization</div>
                    <div className="flex items-stretch gap-2 pt-2">
                      <div className="relative flex-1 min-w-0 h-[190px]">
                        <svg viewBox={`0 0 ${mw} ${mh}`} preserveAspectRatio="none" className="w-full h-full block">
                          {[0, 20, 40, 60, 80, 100].map((v) => {
                            const gy = mh - (v / 100) * mh;
                            return <line key={v} x1="0" y1={gy} x2={mw} y2={gy} stroke="#e9ecf2" vectorEffect="non-scaling-stroke" />;
                          })}
                          {mPath && <path d={mPath} fill="none" stroke="#2962ff" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />}
                        </svg>
                      </div>
                      <div className="flex flex-col justify-between h-[190px] w-[58px] shrink-0 text-right text-[11.5px] text-[#464646] tabular-nums -my-2">
                        {[100, 80, 60, 40, 20, 0].map((v) => (
                          <span key={v}>{v.toFixed(2)}%</span>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Tab 5: Growth and decline */}
              {perfTab === 'growth' && (
              <div className="grid gap-8 md:grid-cols-2">
                {/* Alternating growth and decline bar chart */}
                <div>
                  <div className="mb-3 text-[16px] font-semibold text-[#000000]">Alternating growth and decline</div>
                  {(() => {
                    const top = Math.max(1, stats.maxRunupPct, stats.maxDdPct, stats.currentDdPct) * 1.1;
                    const bars3 = [
                      { lbl: 'Drawdown', val: stats.maxDdPct, col: '#f23645' },
                      { lbl: 'Run-up', val: stats.maxRunupPct, col: '#089981' },
                      { lbl: 'Current drawdown', val: stats.currentDdPct, col: '#f77c80' },
                    ];
                    return (
                      <div>
                        <div className="flex items-end gap-4 h-[190px] border-b border-[#b2b5be] px-2">
                          {bars3.map((b) => (
                            <div key={b.lbl} className="flex-1 flex flex-col justify-end h-full">
                              <div
                                title={`${b.lbl}: ${b.val.toFixed(2)}%`}
                                className="w-full rounded-t-[3px]"
                                style={{
                                  height: `${Math.max(b.val > 0 ? 4 : 0, (b.val / top) * 100)}%`,
                                  backgroundColor: b.col,
                                }}
                              />
                            </div>
                          ))}
                          <div className="flex flex-col justify-between h-full pl-1 text-[11.5px] text-[#464646] tabular-nums">
                            <span>{top.toFixed(2)}%</span>
                            <span>{(top * 0.75).toFixed(2)}%</span>
                            <span>{(top * 0.5).toFixed(2)}%</span>
                            <span>{(top * 0.25).toFixed(2)}%</span>
                            <span>0.00%</span>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-[13px] text-[#464646]">
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#089981]" />Run-up</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f23645]" />Drawdown</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f77c80]" />Current drawdown</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Comparison of growth and decline periods */}
                <div className="space-y-4">
                  <div className="text-[16px] font-semibold text-[#000000]">Comparison of growth and decline periods</div>
                  <div>
                    <div className="mb-2.5 text-[14px] font-medium text-[#131722]">Run-up</div>
                    {([['Maximum', stats.maxRunupPct, '#089981'], ['Average', stats.avgRunupPct, '#089981']] as const).map(([lbl, val, col]) => (
                      <div key={lbl} className="mb-2.5 flex items-center gap-3 text-[13px]">
                        <span className="w-[72px] text-[#464646]">{lbl}</span>
                        <div className="h-[18px] flex-1 rounded-[3px] bg-[#f2f2f2] overflow-hidden">
                          <div className="h-full rounded-[3px]" style={{ width: `${Math.min(100, Math.max(2, val * 2))}%`, backgroundColor: col }} />
                        </div>
                        <span className="w-16 text-right font-medium tabular-nums text-[#131722]">{val.toFixed(2)}%</span>
                      </div>
                    ))}
                  </div>
                  <div>
                    <div className="mb-2.5 text-[14px] font-medium text-[#131722]">Drawdown</div>
                    {([
                      ['Maximum', stats.maxDdPct, '#f23645'],
                      ['Average', stats.avgDdPct, '#f23645'],
                      ['Current', stats.currentDdPct, '#f77c80'],
                    ] as const).map(([lbl, val, col]) => (
                      <div key={lbl} className="mb-2.5 flex items-center gap-3 text-[13px]">
                        <span className="w-[72px] text-[#464646]">{lbl}</span>
                        <div className="h-[18px] flex-1 rounded-[3px] bg-[#f2f2f2] overflow-hidden">
                          <div className="h-full rounded-[3px]" style={{ width: `${Math.min(100, Math.max(2, val * 2))}%`, backgroundColor: col }} />
                        </div>
                        <span className="w-16 text-right font-medium tabular-nums text-[#131722]">{val.toFixed(2)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              )}
            </div>
          </div>

          {/* Trades analysis (all 4 TradingView tabs) */}
          <div style={TV_FONT} className="space-y-3 pb-2">
            <div>
              <h3 className="text-[20px] font-semibold leading-[26px] text-[#000000]">Trades analysis</h3>
              <p className="mt-0.5 text-[14px] font-normal text-[#464646]">What wins, what loses, and when.</p>
            </div>
            <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 space-y-5">
              {/* Tab bar + context sub-toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center h-[34px] rounded-[8px] p-[3px] gap-[3px]" style={{ backgroundColor: 'rgb(242, 242, 242)' }}>
                  {([
                    ['distribution', 'Distribution'],
                    ['streaks', 'Streaks'],
                    ['time', 'Time patterns'],
                    ['excursions', 'Excursions'],
                  ] as const).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTradeTab(id)}
                      className={cn(
                        'h-[28px] rounded-[5px] px-[12px] text-[14px] font-medium leading-[18px] cursor-pointer whitespace-nowrap',
                        tradeTab === id ? 'bg-white text-[#000000] shadow-[0_1px_2px_rgba(0,0,0,0.06)]' : 'text-[#464646] hover:text-[#000000]',
                      )}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {tradeTab === 'distribution' && (
                  <div className="flex items-center h-[34px] rounded-[8px] p-[3px] gap-[3px]" style={{ backgroundColor: 'rgb(242, 242, 242)' }}>
                    {(['all', 'long', 'short'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setTradeFilter(f)}
                        className={cn(
                          'h-[28px] rounded-[5px] px-[12px] text-[14px] font-medium capitalize leading-[18px] cursor-pointer',
                          tradeFilter === f ? 'bg-white text-[#000000] shadow-[0_1px_2px_rgba(0,0,0,0.06)]' : 'text-[#464646]',
                        )}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                )}

                {tradeTab === 'streaks' && (
                  <div className="flex items-center h-[34px] rounded-[8px] p-[3px] gap-[3px]" style={{ backgroundColor: 'rgb(242, 242, 242)' }}>
                    {([['count', 'Count'], ['amount', 'Amount']] as const).map(([id, lbl]) => (
                      <button key={id} type="button" onClick={() => setStreakMode(id)} className={cn('h-[28px] rounded-[5px] px-[12px] text-[14px] font-medium cursor-pointer', streakMode === id ? 'bg-white text-[#000000] shadow-[0_1px_2px_rgba(0,0,0,0.06)]' : 'text-[#464646]')}>{lbl}</button>
                    ))}
                  </div>
                )}

                {tradeTab === 'time' && (
                  <div className="flex items-center h-[34px] rounded-[8px] p-[3px] gap-[3px]" style={{ backgroundColor: 'rgb(242, 242, 242)' }}>
                    {([['days', 'Days'], ['months', 'Months']] as const).map(([id, lbl]) => (
                      <button key={id} type="button" onClick={() => setTimeMode(id)} className={cn('h-[28px] rounded-[5px] px-[12px] text-[14px] font-medium cursor-pointer', timeMode === id ? 'bg-white text-[#000000] shadow-[0_1px_2px_rgba(0,0,0,0.06)]' : 'text-[#464646]')}>{lbl}</button>
                    ))}
                  </div>
                )}

                {tradeTab === 'excursions' && (
                  <div className="flex items-center h-[34px] rounded-[8px] p-[3px] gap-[3px]" style={{ backgroundColor: 'rgb(242, 242, 242)' }}>
                    {([['amount', 'Amount'], ['pct', '%']] as const).map(([id, lbl]) => (
                      <button key={id} type="button" onClick={() => setExcMode(id)} className={cn('h-[28px] rounded-[5px] px-[12px] text-[14px] font-medium cursor-pointer', excMode === id ? 'bg-white text-[#000000] shadow-[0_1px_2px_rgba(0,0,0,0.06)]' : 'text-[#464646]')}>{lbl}</button>
                    ))}
                  </div>
                )}
              </div>

              {/* Tab 1: Distribution */}
              {tradeTab === 'distribution' && (
                <div className="grid gap-6 md:grid-cols-[1fr_240px]">
                  <div>
                    <div className="mb-3 text-[16px] font-semibold text-[#000000]">Returns distribution</div>
                    <div className="flex items-stretch gap-2">
                      <div className="relative flex flex-1 h-[170px] items-end gap-1 border-b border-[#b2b5be] pb-0.5">
                        {[0.25, 0.5, 0.75, 1].map((f) => (
                          <div key={f} className="pointer-events-none absolute inset-x-0 h-px bg-[#e9ecf2]" style={{ bottom: `${f * 100}%` }} />
                        ))}
                        {histogram.buckets.map((b, i) => {
                          const pctH = (b.count / histogram.maxCount) * 100;
                          const isGain = b.lo >= 0;
                          return (
                            <div key={i} className="relative z-10 flex flex-1 flex-col items-center justify-end h-full">
                              <div
                                title={`${b.lo.toFixed(1)}% to ${(b.lo + 0.2).toFixed(1)}%: ${b.count} trades`}
                                className="w-full rounded-t-[2px]"
                                style={{
                                  height: `${Math.max(b.count > 0 ? 4 : 0, pctH)}%`,
                                  backgroundColor: isGain ? '#089981' : '#f23645',
                                  opacity: 0.9,
                                }}
                              />
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex flex-col justify-between h-[170px] w-9 text-right text-[11.5px] text-[#464646] tabular-nums">
                        <span>{histogram.maxCount}</span>
                        <span>{Math.round(histogram.maxCount * 0.75)}</span>
                        <span>{Math.round(histogram.maxCount * 0.5)}</span>
                        <span>{Math.round(histogram.maxCount * 0.25)}</span>
                        <span>0</span>
                      </div>
                    </div>
                    <div className="mt-1.5 flex justify-between pr-11 text-[11.5px] text-[#464646] tabular-nums">
                      <span>-2.00%</span>
                      <span>-1.00%</span>
                      <span>0.00%</span>
                      <span>+1.00%</span>
                      <span>+2.00%</span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-[12.5px] text-[#464646]">
                      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f23645]" />Loss</span>
                      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#089981]" />Profit</span>
                      <span>Avg loss <strong className="text-[#f23645]">{stats.avgLossPct.toFixed(2)}%</strong></span>
                      <span>Avg profit <strong className="text-[#089981]">{stats.avgWinPct.toFixed(2)}%</strong></span>
                    </div>
                  </div>
                  <div className="flex flex-col items-center justify-center gap-3">
                    <svg width="132" height="132" viewBox="0 0 116 116">
                      <circle cx="58" cy="58" r={r} fill="none" stroke="#f23645" strokeWidth="11" />
                      <circle cx="58" cy="58" r={r} fill="none" stroke="#089981" strokeWidth="11" strokeDasharray={`${winDash} ${circ}`} transform="rotate(-90 58 58)" />
                      <text x="58" y="54" textAnchor="middle" fontSize="11" fill="#464646">Win rate</text>
                      <text x="58" y="70" textAnchor="middle" fontSize="15" fontWeight="600" fill="#089981">{fWinRate.toFixed(2)}%</text>
                    </svg>
                    <div className="w-full space-y-1.5 text-[13px]">
                      <div className="flex justify-between"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#089981]" />Winning</span><span className="tabular-nums font-medium">{winCount} trades · {fWinRate.toFixed(2)}%</span></div>
                      <div className="flex justify-between"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f23645]" />Losing</span><span className="tabular-nums font-medium">{lossCount} trades · {(filteredTrades.length ? (lossCount / filteredTrades.length) * 100 : 0).toFixed(2)}%</span></div>
                      <div className="flex justify-between"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#ff9800]" />Breakevens</span><span className="tabular-nums font-medium">{beCount} trades</span></div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Streaks */}
              {tradeTab === 'streaks' && (() => {
                const points: Array<{ val: number; isWin: boolean }> = [];
                let run = 0;
                let lastWin: boolean | null = null;
                for (const t of stats.trades.slice(-60)) {
                  const isWin = t.pnlUsd >= 0;
                  const delta = streakMode === 'count' ? 1 : Math.abs(t.pnlUsd);
                  if (lastWin === isWin) run += delta;
                  else { run = delta; lastWin = isWin; }
                  points.push({ val: isWin ? run : -run, isWin });
                }
                const maxV = Math.max(1, ...points.map((p) => Math.abs(p.val)));
                return (
                  <div className="space-y-3">
                    <div className="text-[16px] font-semibold text-[#000000]">Winning and losing streaks</div>
                    {points.length === 0 ? (
                      <div className="py-12 text-center text-[13px] text-[#787b86]">No completed trades in range.</div>
                    ) : (
                      <>
                        <div className="flex items-stretch gap-2">
                          <div className="relative flex flex-1 items-center h-[190px] gap-[3px] px-2">
                            {[0, 0.25, 0.75, 1].map((f) => (
                              <div key={f} className="pointer-events-none absolute inset-x-0 h-px bg-[#e9ecf2]" style={{ top: `${f * 100}%` }} />
                            ))}
                            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-[#b2b5be]" />
                            {points.map((p, i) => {
                              const h = Math.max(3, (Math.abs(p.val) / maxV) * 46);
                              return (
                                <div key={i} className="relative flex-1 h-full" title={`${p.isWin ? 'Win' : 'Loss'} streak: ${streakMode === 'count' ? p.val : p.val.toFixed(2)}`}>
                                  <div
                                    className="absolute inset-x-0 rounded-[2px]"
                                    style={{
                                      height: `${h}%`,
                                      backgroundColor: p.isWin ? '#089981' : '#f23645',
                                      bottom: p.isWin ? '50%' : undefined,
                                      top: !p.isWin ? '50%' : undefined,
                                    }}
                                  />
                                </div>
                              );
                            })}
                          </div>
                          <div className="flex flex-col justify-between h-[190px] w-12 text-right text-[11.5px] text-[#464646] tabular-nums">
                            <span>{streakMode === 'count' ? maxV : maxV.toFixed(0)}</span>
                            <span>0</span>
                            <span>-{streakMode === 'count' ? maxV : maxV.toFixed(0)}</span>
                          </div>
                        </div>
                        <div className="flex justify-center gap-5 text-[13px] text-[#464646]">
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#089981]" />Winners</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f23645]" />Losers</span>
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              {/* Tab 3: Time patterns */}
              {tradeTab === 'time' && (() => {
                const labels = timeMode === 'days'
                  ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
                  : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                const buckets = labels.map((lbl) => ({ lbl, win: 0, loss: 0, be: 0 }));
                for (const t of stats.trades) {
                  const dt = new Date(t.exitTime);
                  const idx = timeMode === 'days' ? dt.getDay() : dt.getMonth();
                  if (t.pnlUsd > 0) buckets[idx].win += 1;
                  else if (t.pnlUsd < 0) buckets[idx].loss += 1;
                  else buckets[idx].be += 1;
                }
                const maxTot = Math.max(1, ...buckets.map((b) => b.win + b.loss + b.be));
                const fullLabels = timeMode === 'days'
                  ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
                  : ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
                return (
                  <div style={TV_FONT} className="space-y-3">
                    <div className="text-[16px] font-semibold text-[#000000]">Results by time</div>
                    <div className="relative flex items-stretch gap-3">
                      <div className="relative flex flex-1 items-end h-[200px] gap-4 border-b border-[#b2b5be] px-3">
                        {/* Subtle horizontal gridlines */}
                        {[0.25, 0.5, 0.75, 1].map((f) => (
                          <div key={f} className="pointer-events-none absolute inset-x-0 h-px bg-[#e9ecf2]" style={{ bottom: `${f * 100}%` }} />
                        ))}
                        {buckets.map((b, idx) => {
                          const tot = b.win + b.loss + b.be;
                          const isHover = hoverTimeIdx === idx;
                          return (
                            <div
                              key={b.lbl}
                              onMouseEnter={() => setHoverTimeIdx(idx)}
                              onMouseLeave={() => setHoverTimeIdx(null)}
                              className={cn(
                                'relative flex flex-1 flex-col justify-end h-full px-1 transition-colors',
                                isHover && 'bg-[#f2f3f5]/80',
                              )}
                            >
                              {isHover && (
                                <div
                                  style={{ ...TV_FONT, boxShadow: '0 6px 20px rgba(0,0,0,0.22)' }}
                                  className="pointer-events-none absolute -top-[88px] left-1/2 z-30 w-[166px] -translate-x-1/2 rounded-[8px] bg-[#1f1f1f] px-3 py-2 text-[12px] text-white"
                                >
                                  <div className="flex items-center justify-between py-0.5"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#089981]" />Winners</span><span className="tabular-nums">{b.win} trades</span></div>
                                  <div className="flex items-center justify-between py-0.5"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#f23645]" />Losers</span><span className="tabular-nums">{b.loss} trades</span></div>
                                  <div className="flex items-center justify-between py-0.5"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#ff9800]" />Breakevens</span><span className="tabular-nums">{b.be} trades</span></div>
                                  <div className="mt-1 border-t border-white/15 pt-1 text-center text-[11px] text-white/75">{fullLabels[idx]}</div>
                                </div>
                              )}
                              <div className="relative z-10 flex flex-col w-full rounded-t-[3px] overflow-hidden" style={{ height: `${tot > 0 ? Math.max(4, (tot / maxTot) * 100) : 0}%` }}>
                                <div style={{ flex: b.loss || 0, backgroundColor: '#f23645' }} />
                                <div style={{ flex: b.be || 0, backgroundColor: '#ff9800' }} />
                                <div style={{ flex: b.win || 0, backgroundColor: '#089981' }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex flex-col justify-between h-[200px] w-10 text-right text-[11.5px] text-[#464646] tabular-nums">
                        <span>{maxTot}</span>
                        <span>{Math.round(maxTot * 0.75)}</span>
                        <span>{Math.round(maxTot * 0.5)}</span>
                        <span>{Math.round(maxTot * 0.25)}</span>
                        <span>0</span>
                      </div>
                    </div>
                    <div className="flex justify-between pr-[52px] px-3 text-[12px] text-[#131722]">
                      {buckets.map((b) => <span key={b.lbl} className="flex-1 text-center">{b.lbl}</span>)}
                    </div>
                    <div className="flex justify-center gap-5 text-[13px] text-[#464646]">
                      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#089981]" />Winners</span>
                      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f23645]" />Losers</span>
                      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#ff9800]" />Breakevens</span>
                    </div>
                  </div>
                );
              })()}

              {/* Tab 4: Excursions */}
              {tradeTab === 'excursions' && (() => {
                const slice = stats.trades.slice(-24);
                const vals = slice.map((t) => (excMode === 'amount' ? t.pnlUsd : t.pnlPct));
                const maxAbs = Math.max(1, ...vals.map((v) => Math.abs(v)));
                return (
                  <div className="space-y-3">
                    <div className="text-[16px] font-semibold text-[#000000]">Trade excursions</div>
                    {slice.length === 0 ? (
                      <div className="py-12 text-center text-[13px] text-[#787b86]">No completed trades in range.</div>
                    ) : (
                      <>
                        <div className="flex items-stretch gap-2">
                          <div className="relative flex flex-1 items-center h-[190px] gap-1.5 px-2">
                            {[0, 0.25, 0.75, 1].map((f) => (
                              <div key={f} className="pointer-events-none absolute inset-x-0 h-px bg-[#e9ecf2]" style={{ top: `${f * 100}%` }} />
                            ))}
                            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-[#b2b5be]" />
                            {slice.map((t, i) => {
                              const v = excMode === 'amount' ? t.pnlUsd : t.pnlPct;
                              const netH = Math.max(2, (Math.abs(v) / maxAbs) * 44);
                              const mfeVal = excMode === 'amount' ? (t.mfePct / 100) * (t.entryPrice * t.qty) : t.mfePct;
                              const maeVal = excMode === 'amount' ? (t.maePct / 100) * (t.entryPrice * t.qty) : t.maePct;
                              const upExcH = Math.min(48, Math.max(0, (Math.abs(mfeVal) / maxAbs) * 44));
                              const dnExcH = Math.min(48, Math.max(0, (Math.abs(maeVal) / maxAbs) * 44));
                              return (
                                <div key={i} className="relative flex-1 h-full" title={`${t.side.toUpperCase()} · Net: ${excMode === 'amount' ? `${v.toFixed(2)} ${currency}` : `${v.toFixed(2)}%`} · MFE: +${t.mfePct.toFixed(2)}% · MAE: ${t.maePct.toFixed(2)}%`}>
                                  <div className="absolute inset-x-0 rounded-t-[2px] bg-[#e5e7eb]" style={{ height: `${upExcH}%`, bottom: '50%' }} />
                                  <div className="absolute inset-x-0 rounded-b-[2px] bg-[#e5e7eb]" style={{ height: `${dnExcH}%`, top: '50%' }} />
                                  <div className="absolute inset-x-0 rounded-[2px]" style={{ height: `${netH}%`, backgroundColor: v >= 0 ? '#089981' : '#f23645', bottom: v >= 0 ? '50%' : undefined, top: v < 0 ? '50%' : undefined }} />
                                </div>
                              );
                            })}
                          </div>
                          <div className="flex flex-col justify-between h-[190px] w-14 text-right text-[11.5px] text-[#464646] tabular-nums">
                            <span>{excMode === 'amount' ? maxAbs.toFixed(0) : `${maxAbs.toFixed(2)}%`}</span>
                            <span>{excMode === 'amount' ? '0.00' : '0.00%'}</span>
                            <span>-{excMode === 'amount' ? maxAbs.toFixed(0) : `${maxAbs.toFixed(2)}%`}</span>
                          </div>
                        </div>
                        <div className="flex justify-center gap-5 text-[13px] text-[#464646]">
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#089981]" />Net profit</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f23645]" />Net loss</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#e5e7eb]" />Trade excursion</span>
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
          </>
      )}
      <TvStrategySettingsModal
        open={settingsOpen}
        title={STRATEGIES.find((s) => s.id === stratId)?.label ?? 'Strategy'}
        value={{
          ...stratSettings,
          initialCapital: capital,
          currency,
          barDetalization: detalization,
        }}
        onClose={() => setSettingsOpen(false)}
        onApply={(next) => {
          setStratSettings(next);
          setCapital(next.initialCapital);
          setCapitalDraft(next.initialCapital.toLocaleString('en-US'));
          setCurrency(next.currency);
          setDetalization(next.barDetalization);
          setExecOpts({
            barClose: next.scriptExecution === 'On bar close',
            orderFill: next.scriptExecution === 'On order fill',
            realtimeTick: next.scriptExecution === 'On realtime bar tick',
          });
          try {
            window.localStorage.setItem(STRATEGY_SETTINGS_KEY, JSON.stringify(next));
          } catch { /* ignore */ }
        }}
      />
      <TvStrategyAlertModal
        open={alertOpen}
        symbol={symbol}
        strategyLabel={`${STRATEGIES.find((s) => s.id === stratId)?.label ?? 'Strategy'} (${stratSettings.targetVol}, ${stratSettings.maxExposure}, ${stratSettings.rebalanceThr})`}
        onClose={() => setAlertOpen(false)}
      />
        </div>
  );
}

export default function TvStrategyTester({ symbol, getBars }: TvStrategyTesterProps) {
  return <TvStrategyTesterBody symbol={symbol} stratId="donchian" getBars={getBars} />;
}
