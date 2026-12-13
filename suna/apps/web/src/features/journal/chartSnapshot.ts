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
    return candles.slice(-150);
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
  rawCandles: Candle[],
  tfLabel: string,
  input: SnapshotInput
): string | undefined {
  if (typeof document === 'undefined' || rawCandles.length === 0) return undefined;

  // Locate entry/exit in full history first, then slice a window centered on the trade
  // so both left (prior) and right (subsequent) price action are visible.
  const findClosestIn = (list: Candle[], targetPrice: number) => {
    let idx = list.length - 1;
    let bestDiff = Infinity;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      const diff =
        targetPrice >= c.low && targetPrice <= c.high
          ? 0
          : Math.min(Math.abs(c.close - targetPrice), Math.abs(c.open - targetPrice));
      if (diff <= bestDiff) {
        bestDiff = diff;
        idx = i;
      }
    }
    return idx;
  };

  const rawEntryIdx = findClosestIn(rawCandles, input.entryPrice);
  const rawExitIdx =
    !input.isOpen && input.exitPrice && input.exitPrice > 0
      ? findClosestIn(rawCandles, input.exitPrice)
      : rawEntryIdx;
  const centerIdx = Math.round((rawEntryIdx + rawExitIdx) / 2);
  const windowSize = 60;
  const halfWin = Math.floor(windowSize / 2);
  let startIdx = Math.max(0, centerIdx - halfWin);
  let endIdx = Math.min(rawCandles.length, startIdx + windowSize);
  if (endIdx - startIdx < windowSize && startIdx > 0) {
    startIdx = Math.max(0, endIdx - windowSize);
  }
  const candles = rawCandles.slice(startIdx, endIdx);

  const width = 800;
  const height = 440;
  const dpr = 2; // 1600x880 high-DPI retina snapshot
  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  ctx.scale(dpr, dpr);

  // Clean Kortix white surface + subtle plot panel
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  const padLeft = 18;
  const padRight = 76;
  const padTop = 52;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  ctx.fillStyle = '#fafafa';
  ctx.beginPath();
  ctx.roundRect(padLeft, padTop, plotW, plotH, 10);
  ctx.fill();
  ctx.strokeStyle = '#f4f4f5';
  ctx.lineWidth = 1;
  ctx.stroke();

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

  // Grid lines & right price labels (Kortix font-sans dashed zinc)
  ctx.save();
  ctx.setLineDash([3, 4]);
  ctx.strokeStyle = 'rgba(24, 24, 27, 0.07)';
  ctx.lineWidth = 1;
  ctx.font = '500 11px Geist, Inter, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillStyle = '#71717a';
  for (let i = 0; i <= 4; i++) {
    const p = minP + ((maxP - minP) * i) / 4;
    const y = yOf(p);
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(width - padRight, y);
    ctx.stroke();
    ctx.fillText(`₹${p.toFixed(2)}`, width - padRight + 8, y + 4);
  }
  ctx.restore();

  // Volume bars (subtle monochrome zinc bottom 14% of plot)
  const stepX = plotW / candles.length;
  const barW = Math.max(2, stepX * 0.58);
  if (maxVol > 0) {
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const isUp = c.close >= c.open;
      const vh = (c.volume / maxVol) * (plotH * 0.14);
      const x = padLeft + i * stepX + (stepX - barW) / 2;
      ctx.fillStyle = isUp ? 'rgba(24, 24, 27, 0.10)' : 'rgba(113, 113, 122, 0.08)';
      ctx.beginPath();
      ctx.roundRect(x, padTop + plotH - vh, barW, vh, [2, 2, 0, 0]);
      ctx.fill();
    }
  }

  // Locate entry & exit candles
  const findClosestIdx = (targetPrice: number) => {
    let idx = candles.length - 1;
    let bestDiff = Infinity;
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const diff =
        targetPrice >= c.low && targetPrice <= c.high
          ? 0
          : Math.min(Math.abs(c.close - targetPrice), Math.abs(c.open - targetPrice));
      if (diff <= bestDiff) {
        bestDiff = diff;
        idx = i;
      }
    }
    return idx;
  };
  const entryCandleIdx = findClosestIdx(input.entryPrice);
  const exitCandleIdx =
    !input.isOpen && input.exitPrice && input.exitPrice > 0
      ? findClosestIdx(input.exitPrice)
      : -1;

  // Candlesticks: Bullish = #000000 body & border, Bearish = #9598a1 body & #5d606b border, Wick = #000000
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const isUp = c.close >= c.open;
    const cx = padLeft + i * stepX + stepX / 2;
    const yHigh = yOf(c.high);
    const yLow = yOf(c.low);
    const yOpen = yOf(c.open);
    const yClose = yOf(c.close);

    // Black wick
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, yHigh);
    ctx.lineTo(cx, yLow);
    ctx.stroke();

    // Body + matching border (black for bullish, light gray body + darker gray border for bearish)
    const bodyTop = Math.min(yOpen, yClose);
    const bodyH = Math.max(2, Math.abs(yClose - yOpen));
    ctx.fillStyle = isUp ? '#000000' : '#9598a1';
    ctx.fillRect(cx - barW / 2, bodyTop, barW, bodyH);
    ctx.strokeStyle = isUp ? '#000000' : '#5d606b';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(cx - barW / 2, bodyTop, barW, bodyH);
  }

  // Draw crisp down arrows (blue ↓ for Buy, red ↓ for Sell) above the candle
  const drawArrow = (idx: number, kind: 'buy' | 'sell', xOffset = 0) => {
    if (idx < 0 || idx >= candles.length) return;
    const c = candles[idx];
    const cx = padLeft + idx * stepX + stepX / 2 + xOffset;
    const isBuy = kind === 'buy';
    const color = isBuy ? '#2962ff' : '#f23645';
    const baseTopY = Math.max(padTop + 18, yOf(c.high) - 6);
    const tipY = baseTopY;
    const tailY = baseTopY - 13;
    const wingY = tipY - 5.5;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // White halo so arrow stands out cleanly over black candles/wicks
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(cx, tailY);
    ctx.lineTo(cx, tipY);
    ctx.moveTo(cx - 5, wingY);
    ctx.lineTo(cx, tipY);
    ctx.lineTo(cx + 5, wingY);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, tailY);
    ctx.lineTo(cx, tipY);
    ctx.moveTo(cx - 5, wingY);
    ctx.lineTo(cx, tipY);
    ctx.lineTo(cx + 5, wingY);
    ctx.stroke();
    ctx.restore();
  };

  const sameCandle = exitCandleIdx >= 0 && exitCandleIdx === entryCandleIdx;
  if (input.direction === 'Buy') {
    drawArrow(entryCandleIdx, 'buy', sameCandle ? -7 : 0);
    if (exitCandleIdx >= 0) drawArrow(exitCandleIdx, 'sell', sameCandle ? 7 : 0);
  } else {
    drawArrow(entryCandleIdx, 'sell', sameCandle ? -7 : 0);
    if (exitCandleIdx >= 0) drawArrow(exitCandleIdx, 'buy', sameCandle ? 7 : 0);
  }

  // Kortix rounded pill level tags
  const drawLevel = (price: number | null | undefined, label: string, bgHex: string, lineHex: string) => {
    if (!price || price <= 0 || price < minP || price > maxP) return;
    const y = yOf(price);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = lineHex;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(width - padRight, y);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = bgHex;
    ctx.beginPath();
    ctx.roundRect(width - padRight + 6, y - 10, 64, 20, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 10px Inter, ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(`${label} ${price.toFixed(1)}`, width - padRight + 11, y + 3.5);
  };

  drawLevel(input.entryPrice, 'IN', '#2962ff', 'rgba(41, 98, 255, 0.45)');
  if (!input.isOpen && input.exitPrice && input.exitPrice !== input.entryPrice) {
    drawLevel(input.exitPrice, 'OUT', '#f23645', 'rgba(242, 54, 69, 0.45)');
  }

  // Kortix header bar with vector symbol SVG + symbol name + direction pill
  const symUpper = input.symbol.trim().toUpperCase();
  const isIOB = symUpper.includes('INDIAN OVERSEAS') || symUpper === 'IOB';
  const isVI = symUpper.includes('VODAFONE') || symUpper === 'IDEA';
  const isCB = symUpper.includes('CENTRAL');

  const logoCx = padLeft + 11;
  const logoCy = 24;
  ctx.save();
  if (isCB) {
    // Central Bank of India vector pinwheel SVG
    ctx.fillStyle = '#f4f4f5';
    ctx.beginPath();
    ctx.arc(logoCx, logoCy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#be123c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(logoCx, logoCy - 6);
    ctx.lineTo(logoCx + 6, logoCy);
    ctx.lineTo(logoCx, logoCy + 6);
    ctx.lineTo(logoCx - 6, logoCy);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#be123c';
    ctx.beginPath();
    ctx.arc(logoCx, logoCy, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (isIOB) {
    // Indian Overseas Bank vector chevrons SVG
    ctx.fillStyle = '#0a3d91';
    ctx.beginPath();
    ctx.arc(logoCx, logoCy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(logoCx - 5, logoCy + 2);
    ctx.lineTo(logoCx, logoCy - 4);
    ctx.lineTo(logoCx + 5, logoCy + 2);
    ctx.moveTo(logoCx - 3, logoCy + 5);
    ctx.lineTo(logoCx, logoCy + 1);
    ctx.lineTo(logoCx + 3, logoCy + 5);
    ctx.stroke();
  } else {
    ctx.fillStyle = isVI ? '#e11d48' : '#18181b';
    ctx.beginPath();
    ctx.arc(logoCx, logoCy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 8.5px Geist, Inter, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isVI ? 'VI' : symUpper.slice(0, 2), logoCx, 27);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  const symX = padLeft + 28;
  ctx.fillStyle = '#09090b';
  ctx.font = '600 14px Geist, Inter, -apple-system, sans-serif';
  ctx.fillText(input.symbol, symX, 28);
  const symW = ctx.measureText(input.symbol).width;

  ctx.font = '500 11px Geist, Inter, -apple-system, sans-serif';
  const dirText = `${input.direction} @ ₹${input.entryPrice.toFixed(2)}`;
  const dirW = ctx.measureText(dirText).width + 16;
  const dirX = symX + symW + 10;
  ctx.fillStyle = input.direction === 'Buy' ? 'rgba(41, 98, 255, 0.1)' : 'rgba(242, 54, 69, 0.12)';
  ctx.beginPath();
  ctx.roundRect(dirX, 13, dirW, 22, 6);
  ctx.fill();
  ctx.fillStyle = input.direction === 'Buy' ? '#2962ff' : '#f23645';
  ctx.fillText(dirText, dirX + 8, 28);

  // Bottom time labels (Kortix font-sans)
  ctx.fillStyle = '#71717a';
  ctx.font = '500 10.5px Geist, Inter, -apple-system, BlinkMacSystemFont, sans-serif';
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
    return canvas.toDataURL('image/webp', 0.94);
  } catch {
    return canvas.toDataURL('image/png');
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
