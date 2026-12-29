'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  registerNativeIndicator,
  type CandleBarColor,
  type IndicatorHandle,
  type NativeIndicatorContext,
  type OHLCV,
} from '@luxalgo/vela';

export interface PredictedCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  upper: number;
  lower: number;
  opacity: number;
}

export interface LayaPlan {
  action: 'BUY' | 'SELL' | 'HOLD';
  abstainReason?: string | null;
  entry: number;
  stopLoss: number;
  target1: number;
  target2: number;
  riskRewardRatio: string;
  atr14?: number;
}

export interface ConeStats {
  samples: number;
  upCount: number;
  pKronosUp: number;
  medianMovePct: number;
  spreadPct: number;
}

export interface MacroDerivStats {
  ema200DistPct?: number;
  volPercentile?: number;
  session?: string;
  fundingRatePct?: number | null;
  oiDelta24hPct?: number | null;
}

export interface KronosForecast {
  symbol: string;
  timeframe: string;
  horizon: number;
  historyCount: number;
  direction: 'Bullish' | 'Bearish' | 'Neutral';
  confidence: number;
  targetClose: number;
  anchorTime: number;
  anchorPrice: number;
  source: string;
  laya?: LayaPlan;
  cone?: ConeStats;
  macroDeriv?: MacroDerivStats;
  candles: PredictedCandle[];
}

interface RawBar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v?: number;
}

const FORECAST_INDICATOR_TYPE = 'kronos-laya-forecast';
let indicatorRegistered = false;
let activeForecastRef: KronosForecast | null = null;
let activeForecastLiveRef: boolean | null = null;
let activeEmitRef: (() => void) | null = null;

function buildNativeSeriesOutput(ctx: NativeIndicatorContext, forecast: KronosForecast | null) {
  const realBars = ctx.bars();
  if (!forecast || realBars.length === 0 || forecast.candles.length === 0) {
    return {
      series: [],
    };
  }

  // Find the EXACT bar index where the user clicked Predict (never slide forward on new ticks / Replay steps!)
  let anchorIdx = realBars.length - 1;
  for (let i = realBars.length - 1; i >= 0; i--) {
    if (realBars[i].time <= forecast.anchorTime) {
      anchorIdx = i;
      break;
    }
  }
  const anchorBar = realBars[anchorIdx];
  const stepMs =
    realBars.length >= 2
      ? Math.max(60_000, realBars[realBars.length - 1].time - realBars[realBars.length - 2].time)
      : Math.max(60_000, forecast.candles[0].time - forecast.anchorTime);

  const count = forecast.candles.length;
  const totalSlots = Math.max(realBars.length, anchorIdx + 1 + count);

  const bars: OHLCV[] = new Array(totalSlots);
  const barColors: Array<CandleBarColor | null> = new Array(totalSlots);

  // Fill every slot before/after the pinned prediction window with empty NaN slots
  for (let i = 0; i < totalSlots; i++) {
    const t = i < realBars.length ? realBars[i].time : realBars[realBars.length - 1].time + (i - (realBars.length - 1)) * stepMs;
    bars[i] = {
      time: t,
      open: Number.NaN,
      high: Number.NaN,
      low: Number.NaN,
      close: Number.NaN,
      volume: 0,
    };
    barColors[i] = null;
  }

  // Pin predicted candle 1 right at anchorIdx + 1 and keep every candle locked in place
  // so future real/replay candles render RIGHT ON TOP / SIDE-BY-SIDE for direct accuracy comparison!
  const firstOpenShift = anchorBar.close - forecast.candles[0].open;
  let prevC = anchorBar.close;
  for (let i = 0; i < count; i++) {
    const slot = anchorIdx + 1 + i;
    const c = forecast.candles[i];
    const fade = Math.max(0.28, 0.72 - (i / Math.max(1, count)) * 0.42);
    const open = i === 0 ? anchorBar.close : prevC;
    const rawBody = c.close - c.open;
    const close = i === 0 ? c.close + firstOpenShift : open + rawBody;
    const upWick = Math.max(0, c.high - Math.max(c.open, c.close));
    const dnWick = Math.max(0, Math.min(c.open, c.close) - c.low);
    const high = Math.max(open, close) + upWick;
    const low = Math.min(open, close) - dnWick;
    prevC = close;
    const up = close >= open;

    bars[slot] = {
      time: slot < realBars.length ? realBars[slot].time : anchorBar.time + (i + 1) * stepMs,
      open,
      high,
      low,
      close,
      volume: 0,
    };
    // Crisp semi-transparent monochrome/slate overlay so BOTH real & predicted candles are clearly visible when aligned
    barColors[slot] = up
      ? {
          color: `rgba(220, 224, 232, ${fade.toFixed(2)})`,
          borderColor: `rgba(93, 96, 107, ${(fade * 0.95).toFixed(2)})`,
          wickColor: `rgba(93, 96, 107, ${(fade * 0.95).toFixed(2)})`,
        }
      : {
          color: `rgba(104, 111, 128, ${fade.toFixed(2)})`,
          borderColor: `rgba(74, 77, 87, ${(fade * 0.95).toFixed(2)})`,
          wickColor: `rgba(74, 77, 87, ${(fade * 0.95).toFixed(2)})`,
        };
  }

  const priceLines =
    forecast.laya && forecast.laya.action !== 'HOLD'
      ? [
          {
            price: forecast.laya.stopLoss,
            color: '#f23645',
            lineWidth: 1,
            style: 'dashed' as const,
            title: `SL ${forecast.laya.stopLoss.toFixed(2)}`,
          },
          {
            price: forecast.laya.target1,
            color: '#089981',
            lineWidth: 1,
            style: 'dashed' as const,
            title: `TP1 ${forecast.laya.target1.toFixed(2)}`,
          },
          {
            price: forecast.laya.target2,
            color: '#089981',
            lineWidth: 1,
            style: 'dotted' as const,
            title: `TP2 ${forecast.laya.target2.toFixed(2)}`,
          },
        ]
      : [];

  return {
    paneHint: 'price' as const,
    priceLines,
    series: [
      {
        id: 'kronos-forecast-candles',
        name: 'Kronos Forecast',
        kind: 'candle' as const,
        overlay: true,
        visible: true,
        display: {
          pane: true,
          statusLine: false,
          priceScale: false,
          dataWindow: false,
        },
        bars,
        barColors,
        style: {
          borderVisible: true,
          wickVisible: true,
          bodyVisible: true,
        },
      },
    ],
  };
}

function ensureForecastIndicatorRegistered() {
  if (indicatorRegistered) return;
  indicatorRegistered = true;
  try {
    registerNativeIndicator({
      type: FORECAST_INDICATOR_TYPE,
      title: 'Kronos + Laya Forecast',
      shortTitle: 'Forecast',
      catalog: false,
      multiInstance: false,
      defaultPane: 'price',
      inputsSchema: () => [],
      defaultInputs: () => ({}),
      create: () => {
        let ctxRef: NativeIndicatorContext | null = null;
        const emitNow = () => {
          if (!ctxRef) return;
          ctxRef.emit(buildNativeSeriesOutput(ctxRef, activeForecastRef));
        };
        return {
          start(ctx) {
            ctxRef = ctx;
            activeEmitRef = emitNow;
            // Clear stale forecast if Vela restarted the indicator across a Live <-> Replay transition
            if (activeForecastRef && activeForecastLiveRef !== null && activeForecastLiveRef !== ctx.live) {
              activeForecastRef = null;
              activeForecastLiveRef = null;
            }
            emitNow();
          },
          onBars() {
            emitNow();
          },
          onViewport() {
            // Native series automatically follows pan/zoom/resize
          },
          setInputs() {
            emitNow();
          },
          suspend() {
            // no-op
          },
          resume() {
            emitNow();
          },
          stop() {
            if (activeEmitRef === emitNow) activeEmitRef = null;
            ctxRef = null;
          },
        };
      },
    });
  } catch {
    // already registered across HMR
  }
}

function tfToMs(tf: string): number {
  const m = tf.toUpperCase();
  if (m === '1' || m === '1M') return 60_000;
  if (m === '3' || m === '3M') return 180_000;
  if (m === '5' || m === '5M') return 300_000;
  if (m === '15' || m === '15M') return 900_000;
  if (m === '30' || m === '30M') return 1_800_000;
  if (m === '60' || m === '1H') return 3_600_000;
  if (m === '240' || m === '4H') return 14_400_000;
  if (m === 'D' || m === '1D') return 86_400_000;
  if (m === 'W' || m === '1W') return 604_800_000;
  if (m === 'M' || m === '1MO') return 2_592_000_000;
  return 900_000;
}

function ema(values: number[], period: number): number[] {
  const out: number[] = [];
  if (values.length === 0) return out;
  const k = 2 / (period + 1);
  let prev = values[0];
  out.push(prev);
  for (let i = 1; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out.push(prev);
  }
  return out;
}

function rsi(closes: number[], period = 14): number {
  if (closes.length < period + 1) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

/**
 * Computes a multi-candle Kronos + Laya forecast from the symbol's full historical OHLCV
 * series (strictly respecting Bar Replay cutoff so zero look-ahead bias).
 */
async function buildForecast(
  symbol: string,
  timeframe: string,
  horizon: number,
  replayCutoffMs: number | null,
): Promise<KronosForecast | null> {
  const rawUp = symbol.trim().toUpperCase();
  const isBinance =
    !rawUp.includes('.NS') &&
    !rawUp.includes('.BO') &&
    !rawUp.includes('=X') &&
    !rawUp.startsWith('^') &&
    (rawUp.endsWith('USDT') || rawUp.endsWith('USDC') || rawUp.startsWith('BINANCE:'));

  let bars: RawBar[] = [];
  const cached = (window as unknown as { __tvLastBars?: RawBar[] }).__tvLastBars ?? [];
  if (Array.isArray(cached) && cached.length >= 25) {
    bars = cached.filter(
      (b) =>
        Number.isFinite(b.t) &&
        Number.isFinite(b.o) &&
        Number.isFinite(b.h) &&
        Number.isFinite(b.l) &&
        Number.isFinite(b.c),
    );
  }

  if (bars.length < 150) {
    try {
      if (isBinance) {
        const clean = rawUp.replace(/^.*:/, '').replace(/\.P$/, '');
        const tfMap: Record<string, string> = {
          '1': '1m',
          '5': '5m',
          '15': '15m',
          '30': '30m',
          '60': '1h',
          '240': '4h',
          D: '1d',
          '1D': '1d',
          W: '1w',
          '1W': '1w',
        };
        const iv = tfMap[timeframe] || '15m';
        const res = await fetch(
          `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(clean)}&interval=${iv}&limit=1000`,
        );
        if (res.ok) {
          const rows = (await res.json()) as Array<(string | number)[]>;
          if (Array.isArray(rows) && rows.length > bars.length) {
            bars = rows.map((k) => ({
              t: Number(k[0]),
              o: Number(k[1]),
              h: Number(k[2]),
              l: Number(k[3]),
              c: Number(k[4]),
              v: Number(k[5]),
            }));
          }
        }
      } else {
        const res = await fetch(
          `/api/markets/yahoo?symbol=${encodeURIComponent(rawUp)}&interval=${encodeURIComponent(timeframe)}&range=max`,
          { cache: 'no-store' },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            bars?: Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>;
          };
          if (data?.ok && Array.isArray(data.bars) && data.bars.length > bars.length) {
            bars = data.bars.map((b) => ({ t: b.time, o: b.open, h: b.high, l: b.low, c: b.close, v: b.volume }));
          }
        }
      }
    } catch {
      /* keep cached bars */
    }
  }

  // Strictly slice at Replay cutoff (zero look-ahead)
  if (replayCutoffMs != null && Number.isFinite(replayCutoffMs)) {
    const sliced = bars.filter((b) => b.t <= replayCutoffMs);
    if (sliced.length >= 20) bars = sliced;
  }

  if (bars.length < 20) return null;

  const closes = bars.map((b) => b.c);
  const lastBar = bars[bars.length - 1];
  const anchorPrice = lastBar.c;
  const anchorTime = lastBar.t;
  const stepMs =
    bars.length >= 2
      ? Math.max(60_000, Math.min(tfToMs(timeframe) * 2, lastBar.t - bars[bars.length - 2].t))
      : tfToMs(timeframe);

  const rets: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    if (closes[i - 1] > 0 && closes[i] > 0) rets.push(Math.log(closes[i] / closes[i - 1]));
  }
  const meanRet = rets.reduce((s, r) => s + r, 0) / Math.max(1, rets.length);
  const variance = rets.reduce((s, r) => s + (r - meanRet) ** 2, 0) / Math.max(1, rets.length);
  const sigma = Math.max(0.0005, Math.min(0.08, Math.sqrt(variance)));

  let acNum = 0;
  let acDen = 0;
  for (let i = 1; i < rets.length; i++) {
    acNum += (rets[i] - meanRet) * (rets[i - 1] - meanRet);
    acDen += (rets[i - 1] - meanRet) ** 2;
  }
  const ac1 = acDen > 0 ? Math.max(-0.35, Math.min(0.35, acNum / acDen)) : 0;

  const e20 = ema(closes, Math.min(20, closes.length));
  const e50 = ema(closes, Math.min(50, closes.length));
  const e200 = ema(closes, Math.min(200, closes.length));
  const trendScore =
    ((anchorPrice - e20[e20.length - 1]) / anchorPrice) * 0.45 +
    ((e20[e20.length - 1] - e50[e50.length - 1]) / anchorPrice) * 0.35 +
    ((e50[e50.length - 1] - e200[e200.length - 1]) / anchorPrice) * 0.2;
  const curRsi = rsi(closes, 14);
  const rsiDamp = curRsi > 72 ? -0.35 : curRsi < 28 ? 0.35 : 0;

  let source = replayCutoffMs != null ? 'Laya · Replay' : 'Laya · Full History';
  let qlBias = trendScore >= 0 ? 1 : -1;
  let qlConf = Math.min(92, Math.max(52, Math.round(54 + Math.abs(trendScore) * 420)));
  let pythonCandles: PredictedCandle[] | null = null;
  let historyCount = bars.length;
  let layaPlan: LayaPlan | undefined;
  let coneStats: ConeStats | undefined;
  let macroDeriv: MacroDerivStats | undefined;

  try {
    const cutoffQuery = replayCutoffMs != null ? `&cutoffMs=${encodeURIComponent(String(Math.round(replayCutoffMs)))}` : '';
    const qRes = await fetch(
      `/api/quantum/predict?symbol=${encodeURIComponent(rawUp)}&timeframe=${encodeURIComponent(timeframe)}&price=${encodeURIComponent(String(anchorPrice))}&horizon=${horizon}&samples=30&lookback=480${cutoffQuery}`,
      { cache: 'no-store', signal: AbortSignal.timeout(120000) },
    );
    if (qRes.ok) {
      const q = (await qRes.json()) as {
        historyCount?: number;
        quantumAnalysis?: { confidence?: number; probabilities?: { bullish?: number; bearish?: number } };
        kronos?: { loaded?: boolean; predictorLoaded?: boolean };
        cone?: ConeStats;
        macro?: { ema200DistPct?: number; volPercentile?: number; session?: string };
        derivatives?: { fundingRatePct?: number | null; oiDelta24hPct?: number | null };
        laya?: {
          action?: 'BUY' | 'SELL' | 'HOLD';
          abstainReason?: string | null;
          entry?: number;
          stopLoss?: number;
          target1?: number;
          target2?: number;
          riskRewardRatio?: string;
          atr14?: number;
        };
        predictedCandles?: Array<{ open: number; high: number; low: number; close: number }>;
      };
      if (q?.cone) coneStats = q.cone;
      if (q?.macro || q?.derivatives) {
        macroDeriv = {
          ema200DistPct: q.macro?.ema200DistPct,
          volPercentile: q.macro?.volPercentile,
          session: q.macro?.session,
          fundingRatePct: q.derivatives?.fundingRatePct,
          oiDelta24hPct: q.derivatives?.oiDelta24hPct,
        };
      }
      if (q?.laya && typeof q.laya.stopLoss === 'number' && typeof q.laya.target1 === 'number') {
        layaPlan = {
          action: q.laya.action ?? 'HOLD',
          abstainReason: q.laya.abstainReason ?? null,
          entry: typeof q.laya.entry === 'number' ? q.laya.entry : anchorPrice,
          stopLoss: q.laya.stopLoss,
          target1: q.laya.target1,
          target2: typeof q.laya.target2 === 'number' ? q.laya.target2 : q.laya.target1,
          riskRewardRatio: q.laya.riskRewardRatio ?? '—',
          atr14: q.laya.atr14,
        };
      }
      const bullP = q?.quantumAnalysis?.probabilities?.bullish ?? 50;
      const bearP = q?.quantumAnalysis?.probabilities?.bearish ?? 50;
      if (Math.abs(bullP - bearP) > 2) {
        qlBias = bullP >= bearP ? 1 : -1;
        qlConf = Math.round(
          Math.min(94, Math.max(50, (q?.quantumAnalysis?.confidence ?? qlConf) * 0.55 + qlConf * 0.45)),
        );
      }
      const suffix = replayCutoffMs != null ? ' · Replay' : '';
      source = q?.kronos?.predictorLoaded
        ? `Kronos-small + Laya${suffix}`
        : q?.kronos?.loaded
          ? `Kronos Tokenizer + Laya${suffix}`
          : `Laya · Full History${suffix}`;
      if (typeof q?.historyCount === 'number' && q.historyCount > historyCount) {
        historyCount = q.historyCount;
      }
      // Adopt real autoregressive Kronos-small candles when scale matches anchor (within 20%)
      if (
        q?.kronos?.predictorLoaded &&
        Array.isArray(q.predictedCandles) &&
        q.predictedCandles.length === horizon &&
        Math.abs(q.predictedCandles[0].open - anchorPrice) / Math.max(1e-9, anchorPrice) < 0.2
      ) {
        pythonCandles = q.predictedCandles.map((c, idx) => ({
          time: anchorTime + (idx + 1) * stepMs,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
          upper: c.high,
          lower: c.low,
          opacity: Math.max(0.32, 0.88 - (idx / Math.max(1, horizon)) * 0.52),
        }));
      }
    }
  } catch {
    /* fallback purely to full-history statistical model */
  }

  let candles: PredictedCandle[];
  if (pythonCandles) {
    candles = pythonCandles;
  } else {
    const recent = bars.slice(-Math.min(60, bars.length));
    const avgAtr = recent.reduce((s, b) => s + Math.max(0, b.h - b.l), 0) / Math.max(1, recent.length);
    const driftPerBar =
      qlBias * Math.abs(meanRet * 0.4 + trendScore * 0.08) + rsiDamp * sigma * 0.15 + qlBias * sigma * 0.18;

    let prevClose = anchorPrice;
    let prevRet = rets[rets.length - 1] ?? 0;
    candles = [];
    for (let i = 1; i <= horizon; i++) {
      const wave = Math.sin(i * 0.95 + bars.length * 0.07) * 0.45 + Math.cos(i * 0.5) * 0.25;
      const decay = Math.pow(0.95, i - 1);
      const stepRet = driftPerBar * decay + prevRet * ac1 * 0.4 + wave * sigma * 0.55;
      const open = prevClose;
      const close = Math.max(anchorPrice * 0.2, open * Math.exp(stepRet));
      const wickSpread = Math.max(avgAtr * 0.35, Math.abs(close - open) * 0.55);
      const high = Math.max(open, close) + wickSpread * (0.45 + Math.abs(Math.sin(i * 1.7)) * 0.5);
      const low = Math.min(open, close) - wickSpread * (0.45 + Math.abs(Math.cos(i * 1.3)) * 0.5);
      const cone = anchorPrice * sigma * Math.sqrt(i) * 1.15;
      candles.push({
        time: anchorTime + i * stepMs,
        open,
        high,
        low,
        close,
        upper: Math.max(high, close + cone * 0.65),
        lower: Math.min(low, close - cone * 0.65),
        opacity: Math.max(0.32, 0.88 - ((i - 1) / Math.max(1, horizon)) * 0.52),
      });
      prevClose = close;
      prevRet = stepRet;
    }
  }

  const targetClose = candles[candles.length - 1].close;
  const pctMove = ((targetClose - anchorPrice) / anchorPrice) * 100;
  const direction: KronosForecast['direction'] =
    pctMove > 0.05 ? 'Bullish' : pctMove < -0.05 ? 'Bearish' : 'Neutral';

  return {
    symbol: rawUp,
    timeframe,
    horizon,
    historyCount,
    direction,
    confidence: qlConf,
    targetClose,
    anchorTime,
    anchorPrice,
    source,
    laya: layaPlan,
    cone: coneStats,
    macroDeriv,
    candles,
  };
}

interface TvKronosBeamOverlayProps {
  symbol: string;
  timeframe: string;
  container: HTMLDivElement | null;
  getChart: () => unknown;
  getPriceToY?: () => ((price: number) => number) | null;
  getPriceScale?: () => { min: number; max: number; height: number } | null;
}

export default function TvKronosBeamOverlay({
  symbol,
  timeframe,
  getChart,
}: TvKronosBeamOverlayProps) {
  const [forecast, setForecast] = useState<KronosForecast | null>(null);
  const [loading, setLoading] = useState(false);
  const handleRef = useRef<IndicatorHandle | null>(null);

  const clearNativeSeries = () => {
    activeForecastRef = null;
    activeForecastLiveRef = null;
    if (handleRef.current) {
      try {
        handleRef.current.remove();
      } catch {
        /* already removed */
      }
      handleRef.current = null;
    } else if (activeEmitRef) {
      activeEmitRef();
    }
  };

  useEffect(() => {
    ensureForecastIndicatorRegistered();

    const onRequest = async (e: Event) => {
      const detail = (e as CustomEvent<{ horizon?: number; clear?: boolean }>).detail;
      if (detail?.clear) {
        clearNativeSeries();
        setForecast(null);
        return;
      }

      const horizon = Math.max(3, Math.min(60, Number(detail?.horizon ?? 15)));
      let replayCutoff: number | null = null;
      const ch = getChart() as {
        addNativeIndicator?: (type: string) => IndicatorHandle;
        getVisibleRange?: () => { to?: number } | null;
        replay?: { state?: { active?: boolean; cursor?: number | null } };
      } | null;

      try {
        if (ch?.replay?.state?.active) {
          const cursor = ch.replay.state.cursor;
          const to = ch.getVisibleRange?.()?.to;
          const picked = typeof cursor === 'number' && Number.isFinite(cursor) ? cursor : to;
          if (typeof picked === 'number' && Number.isFinite(picked)) {
            replayCutoff = picked < 1e11 ? picked * 1000 : picked;
          }
        }
      } catch {
        /* ignore */
      }

      setLoading(true);
      let result: KronosForecast | null = null;
      try {
        result = await buildForecast(symbol, timeframe, horizon, replayCutoff);
      } finally {
        setLoading(false);
      }
      if (!result) return;

      activeForecastRef = result;
      activeForecastLiveRef = replayCutoff == null;
      setForecast(result);

      if (activeEmitRef) {
        activeEmitRef();
      } else if (ch?.addNativeIndicator) {
        try {
          handleRef.current = ch.addNativeIndicator(FORECAST_INDICATOR_TYPE);
        } catch {
          /* ignore */
        }
      }
    };

    window.addEventListener('tv-kronos-predict', onRequest);
    return () => {
      window.removeEventListener('tv-kronos-predict', onRequest);
    };
  }, [symbol, timeframe, getChart]);

  // Clean up native series on symbol/timeframe switch
  useEffect(() => {
    return () => {
      clearNativeSeries();
      setForecast(null);
    };
  }, [symbol, timeframe]);

  if (loading && !forecast) {
    return (
      <div
        className="pointer-events-none absolute right-[76px] top-2.5 text-[11px] font-medium text-[#5d606b]"
        style={{
          zIndex: 28,
          fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
        }}
      >
        Running Kronos-small + Laya…
      </div>
    );
  }

  if (!forecast) return null;

  const accent =
    forecast.laya?.action === 'BUY'
      ? '#089981'
      : forecast.laya?.action === 'SELL'
        ? '#f23645'
        : forecast.direction === 'Bearish'
          ? '#f23645'
          : '#089981';
  const pctMove = ((forecast.targetClose - forecast.anchorPrice) / forecast.anchorPrice) * 100;
  const actionLabel = forecast.laya?.action ?? (forecast.direction === 'Bullish' ? 'BUY' : forecast.direction === 'Bearish' ? 'SELL' : 'HOLD');

  return (
    <div
      className="pointer-events-auto absolute right-[76px] top-2.5 flex flex-col items-end gap-0.5 whitespace-nowrap text-[11px] font-medium"
      style={{
        zIndex: 28,
        fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
        textTransform: 'none',
        fontVariant: 'normal',
      }}
    >
      <div className="flex items-center gap-1.5" style={{ color: accent }}>
        <span className="text-[#5d606b] opacity-85">{forecast.source}</span>
        <span className="font-semibold tabular-nums">
          {actionLabel}
          {forecast.cone ? ` · ${forecast.cone.upCount}/${forecast.cone.samples} up (${forecast.cone.pKronosUp.toFixed(0)}%)` : ` · ${forecast.confidence}%`}
          {' '}({pctMove >= 0 ? '+' : ''}{pctMove.toFixed(2)}%)
        </span>
        <span className="font-normal text-[#787b86] tabular-nums">
          +{forecast.horizon} · {forecast.historyCount} bars
        </span>
        <button
          type="button"
          title="Clear prediction"
          onClick={() => {
            clearNativeSeries();
            setForecast(null);
          }}
          className="ml-0.5 cursor-pointer leading-none text-[#787b86] hover:text-[#131722]"
        >
          ×
        </button>
      </div>
      {forecast.laya && (
        <div className="flex items-center gap-2 text-[10.5px] font-normal text-[#5d606b] tabular-nums">
          <span>Entry {forecast.laya.entry.toFixed(2)}</span>
          <span className="text-[#f23645]">SL {forecast.laya.stopLoss.toFixed(2)}</span>
          <span className="text-[#089981]">TP1 {forecast.laya.target1.toFixed(2)}</span>
          <span className="text-[#089981]">TP2 {forecast.laya.target2.toFixed(2)}</span>
          <span className="text-[#787b86]">R:R {forecast.laya.riskRewardRatio} · est.</span>
        </div>
      )}
      {forecast.macroDeriv && (
        <div className="flex items-center gap-2 text-[10px] font-normal text-[#787b86] tabular-nums">
          {typeof forecast.macroDeriv.ema200DistPct === 'number' && (
            <span>EMA200 {forecast.macroDeriv.ema200DistPct >= 0 ? '+' : ''}{forecast.macroDeriv.ema200DistPct.toFixed(1)}%</span>
          )}
          {typeof forecast.macroDeriv.fundingRatePct === 'number' && (
            <span>Fund {forecast.macroDeriv.fundingRatePct >= 0 ? '+' : ''}{forecast.macroDeriv.fundingRatePct.toFixed(4)}%</span>
          )}
          {typeof forecast.macroDeriv.oiDelta24hPct === 'number' && (
            <span>OI24h {forecast.macroDeriv.oiDelta24hPct >= 0 ? '+' : ''}{forecast.macroDeriv.oiDelta24hPct.toFixed(2)}%</span>
          )}
          {typeof forecast.macroDeriv.volPercentile === 'number' && (
            <span>VolP {forecast.macroDeriv.volPercentile.toFixed(0)}%</span>
          )}
          {forecast.macroDeriv.session && <span>{forecast.macroDeriv.session}</span>}
          {forecast.laya?.abstainReason && (
            <span className="text-[#f59e0b]">· {forecast.laya.abstainReason}</span>
          )}
        </div>
      )}
    </div>
  );
}
