'use client';

/**
 * Automatic HTF (1H), MTF (15m), LTF (1m) Candlestick Snapshot Generator
 *
 * Fetches DhanHQ intraday candles via /api/dhan?action=intraday_charts and
 * renders crisp annotated candlestick snapshots with Entry, Exit, SL, and TP
 * markers directly into compact data URLs for Journal storage (localStorage + Supabase).
 */

export interface SnapshotInput {
  symbol: string;
  securityId: string;
  exchangeSegment?: string;
  direction: 'Buy' | 'Sell';
  entryPrice: number;
  exitPrice?: number;
  stopLoss?: number | null;
  takeProfit?: number | null;
  entryDate: string; // YYYY-MM-DD
  entryTime?: string;
  exitDate?: string;
  isOpen?: boolean;
}

export interface TimeframeSnapshots {
  chartHtf?: string;
  chartMtf?: string;
  chartLtf?: string;
}

type ChartTimeframe = 'htf' | 'mtf' | 'ltf';
const MANUAL_CHART_LOCKS_KEY = 'kortix_trading_journal_manual_chart_locks_v1';

function readManualChartLocks(): Record<string, Partial<Record<ChartTimeframe, true>>> {
  if (typeof window === 'undefined') return {};
  try {
    const parsed = JSON.parse(localStorage.getItem(MANUAL_CHART_LOCKS_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function isManualChartCaptureLocked(tradeId: string, timeframe: ChartTimeframe): boolean {
  return readManualChartLocks()[tradeId]?.[timeframe] === true;
}

export function setManualChartCaptureLock(tradeId: string, timeframe: ChartTimeframe, locked: boolean): void {
  if (typeof window === 'undefined' || !tradeId) return;
  const locks = readManualChartLocks();
  const next = { ...(locks[tradeId] || {}) };
  if (locked) next[timeframe] = true;
  else delete next[timeframe];
  if (Object.keys(next).length > 0) locks[tradeId] = next;
  else delete locks[tradeId];
  localStorage.setItem(MANUAL_CHART_LOCKS_KEY, JSON.stringify(locks));
}

interface Candle {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  ts: number; // epoch ms
}

function resolveDhanInstrument(exchangeSegment: string, symbol: string): string {
  const seg = (exchangeSegment || '').toUpperCase();
  if (seg.includes('FNO')) {
    return symbol.includes('NIFTY') || symbol.includes('SENSEX') ? 'OPTIDX' : 'OPTSTK';
  }
  if (seg.includes('IDX')) return 'INDEX';
  return 'EQUITY';
}

function formatIstDateTime(d: Date): string {
  const datePart = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const timePart = d.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return `${datePart} ${timePart}`;
}

async function fetchDhanCandles(
  securityId: string,
  exchangeSegment: string,
  symbol: string,
  interval: '60' | '15' | '1',
  anchorDate: string,
  lookbackDays: number
): Promise<Candle[]> {
  const baseDate = /^\d{4}-\d{2}-\d{2}$/.test(anchorDate)
    ? new Date(`${anchorDate}T15:30:00+05:30`)
    : new Date();
  const now = new Date();
  const toDateObj = baseDate.getTime() > now.getTime() ? now : baseDate;
  const fromDateObj = new Date(toDateObj.getTime() - lookbackDays * 24 * 60 * 60 * 1000);

  const res = await fetch('/api/dhan?action=intraday_charts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      symbol,
      securityId: String(securityId).replace(/\.0$/, ''),
      exchangeSegment: exchangeSegment || 'NSE_EQ',
      instrument: resolveDhanInstrument(exchangeSegment, symbol),
      interval,
      oi: false,
      fromDate: formatIstDateTime(fromDateObj),
      toDate: formatIstDateTime(toDateObj),
    }),
  });

  const parseCandles = (json: any): Candle[] => {
    const d = json?.data;
    if (!d || !Array.isArray(d.close) || !Array.isArray(d.open)) return [];
    const candles: Candle[] = [];
    const len = Math.min(d.open.length, d.high.length, d.low.length, d.close.length);
    for (let i = 0; i < len; i++) {
      const rawTs = Number(d.timestamp?.[i] || 0);
      const ts = rawTs > 1e12 ? rawTs : rawTs * 1000;
      candles.push({
        open: Number(d.open[i]),
        high: Number(d.high[i]),
        low: Number(d.low[i]),
        close: Number(d.close[i]),
        volume: Number(d.volume?.[i] || 0),
        ts,
      });
    }
    return candles.slice(-75);
  };

  if (res.ok) {
    const json = await res.json().catch(() => null);
    const intraday = parseCandles(json);
    if (intraday.length >= 2) return intraday;
  }

  // Fallback to Dhan historical daily candles for older/previous trades outside intraday retention
  const histFrom = new Date(toDateObj.getTime() - 180 * 24 * 60 * 60 * 1000);
  const histRes = await fetch('/api/dhan?action=historical_charts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      symbol,
      securityId: String(securityId).replace(/\.0$/, ''),
      exchangeSegment: exchangeSegment || 'NSE_EQ',
      instrument: resolveDhanInstrument(exchangeSegment, symbol),
      expiryCode: 0,
      oi: false,
      fromDate: histFrom.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
      toDate: toDateObj.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
    }),
  });
  if (!histRes.ok) return [];
  const histJson = await histRes.json().catch(() => null);
  return parseCandles(histJson);
}

function renderCandlestickToDataUrl(
  candles: Candle[],
  tfLabel: string,
  input: SnapshotInput
): string | undefined {
  if (typeof document === 'undefined' || candles.length === 0) return undefined;

  const width = 800;
  const height = 440;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  // Clean white Kortix background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  const padLeft = 18;
  const padRight = 74;
  const padTop = 48;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  // Price bounds including entry/exit/SL/TP
  let minP = Infinity;
  let maxP = -Infinity;
  let maxVol = 0;
  for (const c of candles) {
    if (c.low < minP) minP = c.low;
    if (c.high > maxP) maxP = c.high;
    if (c.volume > maxVol) maxVol = c.volume;
  }
  const refPrices = [input.entryPrice];
  if (input.exitPrice && input.exitPrice > 0) refPrices.push(input.exitPrice);
  if (input.stopLoss && input.stopLoss > 0) refPrices.push(input.stopLoss);
  if (input.takeProfit && input.takeProfit > 0) refPrices.push(input.takeProfit);
  for (const rp of refPrices) {
    if (rp > 0 && Math.abs(rp - (minP + maxP) / 2) / Math.max(1, maxP) < 0.2) {
      if (rp < minP) minP = rp;
      if (rp > maxP) maxP = rp;
    }
  }

  const range = Math.max(0.05, maxP - minP);
  minP -= range * 0.1;
  maxP += range * 0.1;
  const yOf = (p: number) => padTop + ((maxP - p) / (maxP - minP)) * plotH;

  // Grid lines & right price labels
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.07)';
  ctx.lineWidth = 1;
  ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#64748b';
  for (let i = 0; i <= 4; i++) {
    const p = minP + ((maxP - minP) * i) / 4;
    const y = yOf(p);
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(width - padRight, y);
    ctx.stroke();
    ctx.fillText(`₹${p.toFixed(2)}`, width - padRight + 8, y + 4);
  }

  // Volume bars (subtle bottom 18% of plot)
  const stepX = plotW / candles.length;
  const barW = Math.max(2, stepX * 0.62);
  if (maxVol > 0) {
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const isUp = c.close >= c.open;
      const vh = (c.volume / maxVol) * (plotH * 0.16);
      const x = padLeft + i * stepX + (stepX - barW) / 2;
      ctx.fillStyle = isUp ? 'rgba(16, 185, 129, 0.18)' : 'rgba(244, 63, 94, 0.18)';
      ctx.fillRect(x, padTop + plotH - vh, barW, vh);
    }
  }

  // Candlesticks
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const isUp = c.close >= c.open;
    const color = isUp ? '#10b981' : '#f43f5e';
    const cx = padLeft + i * stepX + stepX / 2;
    const yHigh = yOf(c.high);
    const yLow = yOf(c.low);
    const yOpen = yOf(c.open);
    const yClose = yOf(c.close);

    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, yHigh);
    ctx.lineTo(cx, yLow);
    ctx.stroke();

    ctx.fillStyle = color;
    const bodyTop = Math.min(yOpen, yClose);
    const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
    ctx.fillRect(cx - barW / 2, bodyTop, barW, bodyH);
  }

  // Helper to draw horizontal level line + tag
  const drawLevel = (price: number | null | undefined, label: string, color: string) => {
    if (!price || price <= 0 || price < minP || price > maxP) return;
    const y = yOf(price);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(width - padRight, y);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = color;
    ctx.fillRect(width - padRight + 4, y - 9, 66, 18);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(`${label} ${price.toFixed(1)}`, width - padRight + 7, y + 3.5);
  };

  drawLevel(input.entryPrice, 'IN', '#2563eb');
  if (!input.isOpen && input.exitPrice && input.exitPrice !== input.entryPrice) {
    drawLevel(input.exitPrice, 'OUT', '#d97706');
  }

  // Header bar
  ctx.fillStyle = '#09090b';
  ctx.font = '600 14px Inter, system-ui, sans-serif';
  ctx.fillText(`${input.symbol}  ·  ${tfLabel}`, padLeft, 26);

  ctx.fillStyle = input.direction === 'Buy' ? '#059669' : '#e11d48';
  ctx.font = '600 12px Inter, system-ui, sans-serif';
  const dirText = `${input.direction.toUpperCase()} @ ₹${input.entryPrice.toFixed(2)}`;
  ctx.fillText(dirText, 240, 26);

  if (input.isOpen) {
    ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
    ctx.fillRect(width - 130, 11, 56, 20);
    ctx.fillStyle = '#059669';
    ctx.font = '600 10px Inter, system-ui, sans-serif';
    ctx.fillText('● LIVE', width - 120, 25);
  }

  // Bottom time labels
  ctx.fillStyle = '#71717a';
  ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
  const timeIndices = [0, Math.floor(candles.length / 2), candles.length - 1];
  for (const idx of timeIndices) {
    const c = candles[idx];
    if (!c?.ts) continue;
    const tStr = new Date(c.ts).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const x = Math.min(width - padRight - 36, Math.max(padLeft, padLeft + idx * stepX));
    ctx.fillText(tStr, x, height - 10);
  }

  try {
    return canvas.toDataURL('image/webp', 0.84);
  } catch {
    return canvas.toDataURL('image/jpeg', 0.82);
  }
}

export async function captureTradeTimeframeSnapshots(
  input: SnapshotInput
): Promise<TimeframeSnapshots> {
  if (typeof window === 'undefined' || !input.securityId) return {};
  try {
    const [htfCandles, mtfCandles, ltfCandles] = await Promise.all([
      fetchDhanCandles(input.securityId, input.exchangeSegment || 'NSE_EQ', input.symbol, '60', input.entryDate, 30),
      fetchDhanCandles(input.securityId, input.exchangeSegment || 'NSE_EQ', input.symbol, '15', input.entryDate, 10),
      fetchDhanCandles(input.securityId, input.exchangeSegment || 'NSE_EQ', input.symbol, '1', input.entryDate, 5),
    ]);

    return {
      chartHtf: renderCandlestickToDataUrl(htfCandles, '1H (HTF)', input),
      chartMtf: renderCandlestickToDataUrl(mtfCandles, '15m (MTF)', input),
      chartLtf: renderCandlestickToDataUrl(ltfCandles, '1m (LTF)', input),
    };
  } catch {
    return {};
  }
}
