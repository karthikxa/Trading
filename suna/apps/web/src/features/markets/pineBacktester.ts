export interface BacktestBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface ParsedStrategyConfig {
  name: string;
  initialCapital: number;
  commissionPct: number; // e.g. 0.06 means 0.06%
  slippageTicks: number;
  pyramiding: number;
  mode: 'donchian-ensemble' | 'donchian' | 'ema-cross' | 'rsi';
  ensembleWindows: number[];
  fastLen: number;
  slowLen: number;
  targetVol: number;
  maxLeverage: number;
  rebalanceThr: number;
  barDetalization?: 'default' | 'high';
}

export interface BacktestTrade {
  entryTime: number;
  exitTime: number;
  side: 'long' | 'short';
  entryPrice: number;
  exitPrice: number;
  qty: number;
  pnlPct: number;
  pnlUsd: number;
  feeUsd: number;
  mfePct: number; // max favorable excursion (%)
  maePct: number; // max adverse excursion (%)
}

export interface EquityPoint {
  time: number;
  eq: number;
  pnlPct: number;
  ddPct: number;
  marginUtilPct: number;
  isMarginCall: boolean;
}

export interface StrategyMarker {
  time: number;
  side: 'buy' | 'sell';
  price: number;
  label: string;
}

export interface BacktestResult {
  config: ParsedStrategyConfig;
  equity: EquityPoint[];
  trades: BacktestTrade[];
  markers: StrategyMarker[];
  totalPnlUsd: number;
  totalPnlPct: number;
  totalFeeUsd: number;
  marginCalls: number;
  maxDdUsd: number;
  maxDdPct: number;
  maxRunupPct: number;
  avgRunupPct: number;
  avgDdPct: number;
  currentDdPct: number;
  winRate: number;
  wins: number;
  losses: number;
  breakevens: number;
  profitFactor: number;
  avgWinPct: number;
  avgLossPct: number;
}

function matchNum(src: string, re: RegExp, fallback: number): number {
  const m = src.match(re);
  if (!m) return fallback;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Parse Pine v5/v6 `strategy(...)` header and `input.*(...)` declarations.
 * Defaults to realistic Binance perp costs: 0.06% taker fee, 1 tick slippage.
 */
export function parsePineStrategy(code: string, fallbackName = 'Strategy'): ParsedStrategyConfig {
  const src = code || '';
  const nameMatch = src.match(/strategy\s*\(\s*["']([^"']+)["']/i);
  const initialCapital = matchNum(src, /initial_capital\s*=\s*([0-9.]+)/i, 100_000);
  const commissionPct = matchNum(src, /commission_value\s*=\s*([0-9.]+)/i, 0.06);
  const slippageTicks = matchNum(src, /slippage\s*=\s*([0-9.]+)/i, 1);
  const pyramiding = Math.max(1, Math.round(matchNum(src, /pyramiding\s*=\s*([0-9]+)/i, 1)));

  const targetVol = matchNum(src, /target\s*=\s*input(?:\.float)?\s*\(\s*([0-9.]+)/i, 0.25);
  const maxLeverage = Math.max(0.1, matchNum(src, /maxLev\s*=\s*input(?:\.float)?\s*\(\s*([0-9.]+)/i, 2));
  const rebalanceThr = matchNum(src, /thr\s*=\s*input(?:\.float)?\s*\(\s*([0-9.]+)/i, 0.2);

  // Extract Donchian ensemble windows `model(10)`, `model(20)`, ...
  const modelWins = [...src.matchAll(/model\s*\(\s*(\d+)\s*\)/g)]
    .map((m) => Number(m[1]))
    .filter((n) => Number.isFinite(n) && n >= 2 && n <= 400);

  let mode: ParsedStrategyConfig['mode'] = 'donchian';
  if (modelWins.length >= 2) mode = 'donchian-ensemble';
  else if (/ta\.ema|ta\.crossover/i.test(src)) mode = 'ema-cross';
  else if (/ta\.rsi/i.test(src)) mode = 'rsi';

  const fastLen = Math.max(2, Math.round(matchNum(src, /fast(?:Len|Length)?\s*=\s*input(?:\.int)?\s*\(\s*(\d+)/i, 9)));
  const slowLen = Math.max(fastLen + 1, Math.round(matchNum(src, /slow(?:Len|Length)?\s*=\s*input(?:\.int)?\s*\(\s*(\d+)/i, 21)));

  return {
    name: nameMatch?.[1] || fallbackName,
    initialCapital,
    commissionPct,
    slippageTicks,
    pyramiding,
    mode,
    ensembleWindows: modelWins.length >= 2 ? modelWins : [10, 20, 30, 60, 90, 120, 180, 250],
    fastLen,
    slowLen,
    targetVol,
    maxLeverage,
    rebalanceThr,
  };
}

function estimateTickSize(bars: BacktestBar[]): number {
  const sample = bars[bars.length - 1]?.close ?? 1;
  if (sample >= 1000) return 0.1;
  if (sample >= 10) return 0.01;
  if (sample >= 1) return 0.0001;
  return 0.00001;
}

export function runPineBacktest(
  bars: BacktestBar[],
  code: string,
  capitalOverride?: number,
  fallbackName = 'BTC Donchian Ensemble',
  configOverrides?: Partial<ParsedStrategyConfig>,
): BacktestResult {
  const baseConfig = parsePineStrategy(code, fallbackName);
  const config: ParsedStrategyConfig = { ...baseConfig, ...(configOverrides ?? {}) };
  const capital = capitalOverride && capitalOverride > 0 ? capitalOverride : config.initialCapital;
  const empty: BacktestResult = {
    config,
    equity: [],
    trades: [],
    markers: [],
    totalPnlUsd: 0,
    totalPnlPct: 0,
    totalFeeUsd: 0,
    marginCalls: 0,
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
  if (bars.length < 30) return empty;

  const feeRate = Math.max(0, config.commissionPct) / 100;
  const tick = estimateTickSize(bars);
  const slip = config.slippageTicks * tick;

  let eq = capital;
  let peak = capital;
  let trough = capital;
  let totalFeeUsd = 0;
  let marginCalls = 0;
  let maxDdUsd = 0;
  let maxDdPct = 0;
  let maxRunupPct = 0;

  let pos: {
    side: 'long' | 'short';
    entryPrice: number;
    entryTime: number;
    qty: number;
    feeUsd: number;
    mfePct: number;
    maePct: number;
  } | null = null;

  const trades: BacktestTrade[] = [];
  const markers: StrategyMarker[] = [];
  const equity: EquityPoint[] = [];
  const runups: number[] = [];
  const drawdowns: number[] = [];

  // Rolling helpers
  const kFast = 2 / (config.fastLen + 1);
  const kSlow = 2 / (config.slowLen + 1);
  let eFast = bars[0].close;
  let eSlow = bars[0].close;
  const rets: number[] = [0];
  for (let i = 1; i < bars.length; i++) {
    rets.push(bars[i - 1].close > 0 ? (bars[i].close - bars[i - 1].close) / bars[i - 1].close : 0);
  }

  // Per-model Donchian state for ensemble mode
  const modelState = config.ensembleWindows.map(() => 0);

  const startIdx = Math.min(20, Math.floor(bars.length / 4));
  for (let i = startIdx; i < bars.length; i++) {
    const b = bars[i];
    let targetWeight = 0; // -maxLeverage .. +maxLeverage

    if (config.mode === 'donchian-ensemble') {
      let sum = 0;
      for (let m = 0; m < config.ensembleWindows.length; m++) {
        const win = Math.min(config.ensembleWindows[m], i);
        let hi = -Infinity;
        let lo = Infinity;
        for (let j = i - win; j < i; j++) {
          if (bars[j].high > hi) hi = bars[j].high;
          if (bars[j].low < lo) lo = bars[j].low;
        }
        const mid = (hi + lo) * 0.5;
        if (b.close > hi) modelState[m] = 1;
        else if (b.close < lo) modelState[m] = 0;
        else if (b.close < mid) modelState[m] = 0;
        sum += modelState[m];
      }
      const sig = sum / config.ensembleWindows.length;
      const volLook = Math.min(90, i);
      let mean = 0;
      for (let j = i - volLook + 1; j <= i; j++) mean += rets[j];
      mean /= volLook;
      let variance = 0;
      for (let j = i - volLook + 1; j <= i; j++) variance += (rets[j] - mean) ** 2;
      const vol = Math.sqrt(variance / Math.max(1, volLook)) * Math.sqrt(365);
      const lev = vol > 0 ? Math.min(config.targetVol / vol, config.maxLeverage) : 1;
      targetWeight = sig * lev;
    } else if (config.mode === 'ema-cross') {
      eFast = b.close * kFast + eFast * (1 - kFast);
      eSlow = b.close * kSlow + eSlow * (1 - kSlow);
      targetWeight = eFast > eSlow ? 1 : -1;
    } else if (config.mode === 'rsi') {
      let gain = 0;
      let loss = 0;
      for (let j = i - 13; j <= i; j++) {
        const d = bars[j].close - bars[j - 1].close;
        if (d > 0) gain += d;
        else loss -= d;
      }
      const rs = loss > 0 ? gain / loss : 100;
      const rsi = 100 - 100 / (1 + rs);
      targetWeight = rsi < 35 ? 1 : rsi > 65 ? -1 : pos ? (pos.side === 'long' ? 1 : -1) : 0;
    } else {
      const look = Math.min(20, i);
      let hi = -Infinity;
      let lo = Infinity;
      for (let j = i - look; j < i; j++) {
        if (bars[j].high > hi) hi = bars[j].high;
        if (bars[j].low < lo) lo = bars[j].low;
      }
      if (b.close > hi) targetWeight = 1;
      else if (b.close < lo) targetWeight = -1;
      else targetWeight = pos ? (pos.side === 'long' ? 1 : -1) : 0;
    }

    // Build real TradingView intrabar tick path (4 ticks = Default, 24 ticks = High / Bar Magnifier)
    const closeNearHigh = Math.abs(b.close - b.high) < Math.abs(b.close - b.low);
    const pivots = closeNearHigh
      ? [b.open, b.low, b.high, b.close]
      : [b.open, b.high, b.low, b.close];
    const ticks: number[] = [];
    if (config.barDetalization === 'high') {
      const stepsPerLeg = 8; // 3 legs * 8 = 24 intrabar ticks
      for (let leg = 0; leg < 3; leg++) {
        const a = pivots[leg];
        const c = pivots[leg + 1];
        for (let s = 0; s < stepsPerLeg; s++) {
          ticks.push(a + ((c - a) * s) / stepsPerLeg);
        }
      }
      ticks.push(pivots[3]);
    } else {
      ticks.push(...pivots);
    }

    // Track real intrabar MFE / MAE & margin stress across the simulated tick path
    if (pos) {
      for (const px of ticks) {
        const fav = pos.side === 'long'
          ? ((px - pos.entryPrice) / pos.entryPrice) * 100
          : ((pos.entryPrice - px) / pos.entryPrice) * 100;
        if (fav > pos.mfePct) pos.mfePct = fav;
        if (fav < pos.maePct) pos.maePct = fav;
        const intraEq = eq + (pos.side === 'long' ? (px - pos.entryPrice) : (pos.entryPrice - px)) * pos.qty;
        if (intraEq < peak) {
          const ddUsd = peak - intraEq;
          const ddPct = peak > 0 ? (ddUsd / peak) * 100 : 0;
          if (ddUsd > maxDdUsd) maxDdUsd = ddUsd;
          if (ddPct > maxDdPct) maxDdPct = ddPct;
        }
      }
    }

    const desiredSide: 'long' | 'short' | null =
      targetWeight > 0.05 ? 'long' : targetWeight < -0.05 ? 'short' : null;

    // Close or reverse when signal flips
    if (pos && pos.side !== desiredSide) {
      const exitPrice = pos.side === 'long' ? b.close - slip : b.close + slip;
      const grossUsd = pos.side === 'long'
        ? (exitPrice - pos.entryPrice) * pos.qty
        : (pos.entryPrice - exitPrice) * pos.qty;
      const exitFee = Math.abs(exitPrice * pos.qty) * feeRate;
      const totalTradeFee = pos.feeUsd + exitFee;
      const netUsd = grossUsd - totalTradeFee;
      const notional = Math.max(1e-9, pos.entryPrice * pos.qty);
      const pnlPct = (netUsd / notional) * 100;
      eq += netUsd;
      totalFeeUsd += totalTradeFee;
      trades.push({
        entryTime: pos.entryTime,
        exitTime: b.time,
        side: pos.side,
        entryPrice: pos.entryPrice,
        exitPrice,
        qty: pos.qty,
        pnlPct,
        pnlUsd: netUsd,
        feeUsd: totalTradeFee,
        mfePct: pos.mfePct,
        maePct: pos.maePct,
      });
      markers.push({
        time: b.time,
        side: pos.side === 'long' ? 'sell' : 'buy',
        price: exitPrice,
        label: pos.side === 'long' ? 'Exit Long' : 'Exit Short',
      });
      pos = null;
    }

    // Open new position if desiredSide is set and we're flat
    if (!pos && desiredSide && eq > 0) {
      const entryPrice = desiredSide === 'long' ? b.close + slip : b.close - slip;
      const weight = Math.min(config.maxLeverage, Math.abs(targetWeight));
      const qty = (eq * weight) / Math.max(1e-9, entryPrice);
      const entryFee = Math.abs(entryPrice * qty) * feeRate;
      pos = {
        side: desiredSide,
        entryPrice,
        entryTime: b.time,
        qty,
        feeUsd: entryFee,
        mfePct: 0,
        maePct: 0,
      };
      markers.push({
        time: b.time,
        side: desiredSide === 'long' ? 'buy' : 'sell',
        price: entryPrice,
        label: desiredSide === 'long' ? 'Buy' : 'Sell',
      });
    }

    // Real mark-to-market equity & margin utilization
    const unrealUsd = pos
      ? (pos.side === 'long' ? (b.close - pos.entryPrice) * pos.qty : (pos.entryPrice - b.close) * pos.qty)
      : 0;
    const mtmEq = Math.max(0, eq + unrealUsd);
    const notional = pos ? Math.abs(pos.qty * b.close) : 0;
    const marginUtilPct = mtmEq > 0 ? Math.min(100, (notional / (mtmEq * config.maxLeverage)) * 100) : 100;
    const isMarginCall = mtmEq <= capital * 0.25 || marginUtilPct >= 98;
    if (isMarginCall && pos) marginCalls += 1;

    if (mtmEq > peak) {
      if (peak > trough) drawdowns.push(((peak - trough) / peak) * 100);
      peak = mtmEq;
      trough = mtmEq;
    } else if (mtmEq < trough) {
      trough = mtmEq;
    }
    const ddUsd = peak - mtmEq;
    const ddPct = peak > 0 ? (ddUsd / peak) * 100 : 0;
    const ruPct = trough > 0 ? ((mtmEq - trough) / trough) * 100 : 0;
    if (ddUsd > maxDdUsd) maxDdUsd = ddUsd;
    if (ddPct > maxDdPct) maxDdPct = ddPct;
    if (ruPct > maxRunupPct) maxRunupPct = ruPct;
    if (ruPct > 0.2) runups.push(ruPct);

    equity.push({
      time: b.time,
      eq: mtmEq,
      pnlPct: ((mtmEq - capital) / capital) * 100,
      ddPct: -ddPct,
      marginUtilPct,
      isMarginCall,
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
  const lastEq = equity.length ? equity[equity.length - 1].eq : eq;

  return {
    config,
    equity,
    trades,
    markers,
    totalPnlUsd: lastEq - capital,
    totalPnlPct: ((lastEq - capital) / capital) * 100,
    totalFeeUsd,
    marginCalls,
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
