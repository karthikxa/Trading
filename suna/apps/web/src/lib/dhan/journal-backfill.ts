import { createClient } from '@supabase/supabase-js';
import { parseExpiryMs, type DhanSession } from './session';
import { getCachedSession } from './autologin';
import { matchDhanExecutions } from '@/features/journal/dhanSync';
import type { JournalTrade } from '@/features/journal/types';

const DHAN_BASE_URL = 'https://api.dhan.co/v2';
const JOURNAL_CHARTS_BUCKET = 'journal-charts';
const BACKFILL_INTERVAL_MS = 5 * 60_000;
const g = globalThis as unknown as {
  __dhanJournalBackfillStarted?: boolean;
  __dhanJournalBackfillRunning?: boolean;
  __dhanJournalBackfillSession?: DhanSession | null;
  __dhanJournalBackfillExpiryTimer?: ReturnType<typeof setTimeout> | null;
};

function supabase() {
  const url =
    process.env.SUPABASE_SERVER_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function dhanHeaders(session: DhanSession): Record<string, string> {
  return {
    'client-id': session.clientId,
    'access-token': session.accessToken,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

async function fetchAllTrades(session: DhanSession): Promise<any[]> {
  const headers = dhanHeaders(session);
  const from = process.env.DHAN_JOURNAL_FROM_DATE || '2020-01-01';
  const to = new Date().toISOString().slice(0, 10);
  const all: any[] = [];
  const seen = new Set<string>();
  const add = (rows: unknown) => {
    if (!Array.isArray(rows)) return;
    for (const row of rows) {
      const key = `${row.orderId || ''}_${row.exchangeTradeId || ''}_${row.exchangeTime || ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        all.push(row);
      }
    }
  };

  const today = await fetch(`${DHAN_BASE_URL}/trades`, { headers, cache: 'no-store' });
  if (!today.ok) throw new Error(`Dhan trades request failed (${today.status})`);
  add(await today.json().catch(() => []));
  for (let page = 0; page < 50; page += 1) {
    const response = await fetch(`${DHAN_BASE_URL}/trades/${from}/${to}/${page}`, { headers, cache: 'no-store' });
    if (!response.ok) break;
    const rows = await response.json().catch(() => []);
    if (!Array.isArray(rows) || rows.length === 0) break;
    const before = all.length;
    add(rows);
    if (rows.length < 10 || all.length === before) break;
  }
  return all;
}

function formatIstDateTime(date: Date): string {
  const datePart = date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const timePart = date.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });
  return `${datePart} ${timePart}`;
}

async function fetchCandles(session: DhanSession, trade: JournalTrade, interval: '60' | '15' | '1'): Promise<any[]> {
  if (!trade.securityId) return [];
  const anchor = new Date(`${trade.entryDate}T${trade.entryTime || '15:30'}+05:30`);
  const end = Number.isNaN(anchor.getTime()) ? new Date() : new Date(Math.min(anchor.getTime(), Date.now()));
  const start = new Date(end.getTime() - (interval === '1' ? 5 : interval === '15' ? 10 : 30) * 86_400_000);
  const response = await fetch(`${DHAN_BASE_URL}/charts/intraday`, {
    method: 'POST',
    headers: dhanHeaders(session),
    body: JSON.stringify({
      securityId: String(trade.securityId).replace(/\.0$/, ''),
      exchangeSegment: trade.exchangeSegment || 'NSE_EQ',
      instrument: 'EQUITY',
      interval,
      oi: false,
      fromDate: formatIstDateTime(start),
      toDate: formatIstDateTime(end),
    }),
  });
  if (!response.ok) return [];
  const data = await response.json().catch(() => null);
  const source = data?.data;
  if (!source?.open || !source?.close) return [];
  const size = Math.min(source.open.length, source.high.length, source.low.length, source.close.length);
  return Array.from({ length: size }, (_, index) => ({
    open: Number(source.open[index]),
    high: Number(source.high[index]),
    low: Number(source.low[index]),
    close: Number(source.close[index]),
    volume: Number(source.volume?.[index] || 0),
  })).slice(-75);
}

function chartSvg(candles: any[], trade: JournalTrade, label: string): string {
  const width = 1000;
  const height = 560;
  const left = 28;
  const top = 62;
  const right = 92;
  const bottom = 44;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const prices = candles.flatMap((c) => [c.low, c.high]).concat([trade.entryPrice, trade.exitPrice, trade.stopLoss || 0, trade.takeProfit || 0]).filter((p) => p > 0);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = Math.max(0.05, max - min);
  const minPrice = min - range * 0.1;
  const maxPrice = max + range * 0.1;
  const y = (price: number) => top + ((maxPrice - price) / (maxPrice - minPrice)) * plotHeight;
  const step = plotWidth / Math.max(1, candles.length);
  const bodyWidth = Math.max(2, step * 0.6);
  const candlesSvg = candles.map((c, i) => {
    const x = left + i * step + step / 2;
    const color = c.close >= c.open ? '#10b981' : '#f43f5e';
    const bodyTop = Math.min(y(c.open), y(c.close));
    const bodyHeight = Math.max(2, Math.abs(y(c.close) - y(c.open)));
    return `<line x1="${x}" y1="${y(c.high)}" x2="${x}" y2="${y(c.low)}" stroke="${color}" stroke-width="2"/><rect x="${x - bodyWidth / 2}" y="${bodyTop}" width="${bodyWidth}" height="${bodyHeight}" fill="${color}"/>`;
  }).join('');
  const level = (price: number | null | undefined, name: string, color: string) => price && price > 0 ? `<line x1="${left}" y1="${y(price)}" x2="${width - right}" y2="${y(price)}" stroke="${color}" stroke-dasharray="8 6"/><text x="${width - right + 8}" y="${y(price) + 4}" fill="${color}" font-size="14">${name} ${price.toFixed(2)}</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#0b0e14"/><text x="${left}" y="30" fill="#f8fafc" font-family="Arial" font-size="20" font-weight="bold">${trade.instrument} · ${label}</text><text x="${left}" y="50" fill="${trade.direction === 'Buy' ? '#10b981' : '#f43f5e'}" font-family="Arial" font-size="14">${trade.direction.toUpperCase()} · Entry ₹${trade.entryPrice.toFixed(2)}</text>${candlesSvg}${level(trade.entryPrice, 'IN', '#3b82f6')}${level(trade.exitPrice, 'OUT', '#f59e0b')}${level(trade.stopLoss, 'SL', '#f43f5e')}${level(trade.takeProfit, 'TP', '#10b981')}</svg>`;
}

async function svgToPng(svg: string): Promise<Buffer> {
  const { createCanvas, loadImage } = await import('canvas');
  const canvas = createCanvas(1000, 560);
  const context = canvas.getContext('2d');
  const image = await loadImage(Buffer.from(svg));
  context.drawImage(image, 0, 0, 1000, 560);
  return canvas.toBuffer('image/png');
}

async function uploadChart(client: NonNullable<ReturnType<typeof supabase>>, trade: JournalTrade, timeframe: 'htf' | 'mtf' | 'ltf', png: Buffer): Promise<string | null> {
  const path = `background/${trade.id}/${timeframe}-${Date.now()}.png`;
  const result = await client.storage.from(JOURNAL_CHARTS_BUCKET).upload(path, png, { contentType: 'image/png', cacheControl: '31536000', upsert: true });
  if (result.error) throw result.error;
  return client.storage.from(JOURNAL_CHARTS_BUCKET).getPublicUrl(path).data.publicUrl || null;
}

async function runBackfill(sessionOverride?: DhanSession): Promise<void> {
  if (g.__dhanJournalBackfillRunning) return;
  const session = sessionOverride || g.__dhanJournalBackfillSession || getCachedSession();
  if (!session) return;
  const client = supabase();
  if (!client) return;
  g.__dhanJournalBackfillRunning = true;
  try {
    const projectId = session.projectId || 'trading';
    const [{ data: existingRows }, executions] = await Promise.all([
      client.from('journal_trades').select('*').eq('source', 'auto').eq('project_id', projectId),
      fetchAllTrades(session),
    ]);
    const existing = (existingRows || []) as any[];
    const existingTrades: JournalTrade[] = existing.map((row) => ({
      id: row.id, instrument: row.instrument, direction: row.direction, lots: Number(row.lots || 1), entryPrice: Number(row.entry_price || 0), exitPrice: Number(row.exit_price || 0), entryDate: String(row.entry_date).slice(0, 10), entryTime: row.entry_time || '09:30', exitDate: String(row.exit_date || row.entry_date).slice(0, 10), exitTime: row.exit_time || '15:30', pnl: Number(row.pnl || 0), stopLoss: row.stop_loss, takeProfit: row.take_profit, commission: Number(row.commission || 0), swap: Number(row.swap || 0), chartHtf: row.chart_htf, chartMtf: row.chart_mtf, chartLtf: row.chart_ltf, source: 'auto', followedPlan: true, planName: row.plan_name || '', confluences: [], mistakes: [],
    }));
    const matched = matchDhanExecutions(executions, existingTrades, 'trading');
    for (const trade of matched) {
      const existingRow = existing.find((row) => String(row.id) === trade.id);
      trade.chartHtf = existingRow?.chart_htf || trade.chartHtf;
      trade.chartMtf = existingRow?.chart_mtf || trade.chartMtf;
      trade.chartLtf = existingRow?.chart_ltf || trade.chartLtf;
      const specs: Array<{ timeframe: 'htf' | 'mtf' | 'ltf'; interval: '60' | '15' | '1'; label: string; current?: string }> = [
        { timeframe: 'htf', interval: '60', label: '1H (HTF)', current: trade.chartHtf },
        { timeframe: 'mtf', interval: '15', label: '15m (MTF)', current: trade.chartMtf },
        { timeframe: 'ltf', interval: '1', label: '1m (LTF)', current: trade.chartLtf },
      ];
      for (const spec of specs) {
        if (spec.current || !trade.securityId) continue;
        const candles = await fetchCandles(session, trade, spec.interval);
        if (!candles.length) continue;
        const url = await uploadChart(client, trade, spec.timeframe, await svgToPng(chartSvg(candles, trade, spec.label)));
        if (spec.timeframe === 'htf') trade.chartHtf = url || undefined;
        if (spec.timeframe === 'mtf') trade.chartMtf = url || undefined;
        if (spec.timeframe === 'ltf') trade.chartLtf = url || undefined;
      }
    }
    if (matched.length > 0) {
      await client.from('journal_trades').upsert(matched.map((trade) => ({
        id: trade.id,
        project_id: trade.projectId || 'trading',
        instrument: trade.instrument,
        direction: trade.direction,
        lots: trade.lots,
        entry_price: trade.entryPrice,
        exit_price: trade.exitPrice,
        entry_date: trade.entryDate,
        entry_time: trade.entryTime,
        exit_date: trade.exitDate,
        exit_time: trade.exitTime,
        pnl: trade.pnl,
        commission: trade.commission || 0,
        swap: trade.swap || 0,
        stop_loss: trade.stopLoss,
        take_profit: trade.takeProfit,
        risk_r: trade.riskR,
        return_r: trade.returnR,
        followed_plan: trade.followedPlan ?? true,
        plan_name: trade.planName || 'DhanHQ Execution',
        confluences: trade.confluences || [],
        trade_management: trade.tradeManagement || null,
        mistakes: trade.mistakes || [],
        entry_emotion: trade.entryEmotion || null,
        exit_emotion: trade.exitEmotion || null,
        notes: trade.notes || null,
        chart_htf: trade.chartHtf || null,
        chart_mtf: trade.chartMtf || null,
        chart_ltf: trade.chartLtf || null,
        session: trade.session || null,
        duration: trade.duration || null,
        split_orders: trade.splitOrders || [],
        source: 'auto',
        updated_at: new Date().toISOString(),
      })), { onConflict: 'id' });
    }
  } catch (error) {
    console.warn('[dhan/journal-backfill] skipped:', error instanceof Error ? error.message : error);
  } finally {
    g.__dhanJournalBackfillRunning = false;
  }
}

/** Force a complete execution reconciliation (used by order events and logout preparation). */
export function runDhanJournalBackfillNow(session?: DhanSession): Promise<void> {
  return runBackfill(session);
}

function scheduleExpiryReconciliation(session: DhanSession): void {
  if (g.__dhanJournalBackfillExpiryTimer) clearTimeout(g.__dhanJournalBackfillExpiryTimer);
  const expiryMs = parseExpiryMs(session.expiryTime);
  if (expiryMs === null) return;
  const runAt = Math.max(0, expiryMs - Date.now() - 5 * 60_000);
  g.__dhanJournalBackfillExpiryTimer = setTimeout(() => {
    void runBackfill(session);
  }, runAt);
  if (typeof g.__dhanJournalBackfillExpiryTimer === 'object' && g.__dhanJournalBackfillExpiryTimer && 'unref' in g.__dhanJournalBackfillExpiryTimer) {
    (g.__dhanJournalBackfillExpiryTimer as unknown as { unref: () => void }).unref();
  }
}

export function startDhanJournalBackfill(session?: DhanSession): void {
  if (session) {
    g.__dhanJournalBackfillSession = session;
    scheduleExpiryReconciliation(session);
  }
  if (g.__dhanJournalBackfillStarted) {
    if (session) void runBackfill(session);
    return;
  }
  g.__dhanJournalBackfillStarted = true;
  void runBackfill(session);
  const timer = setInterval(() => void runBackfill(), BACKFILL_INTERVAL_MS);
  if (typeof timer === 'object' && timer && 'unref' in timer) {
    (timer as unknown as { unref: () => void }).unref();
  }
}
