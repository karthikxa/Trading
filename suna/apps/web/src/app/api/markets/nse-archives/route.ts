import { NextRequest, NextResponse } from 'next/server';

export interface DeliveryRow {
  symbol: string;
  series: string;
  date: string;
  prevClose: number;
  open: number;
  high: number;
  low: number;
  close: number;
  tradedQty: number;
  turnoverLacs: number;
  trades: number;
  deliveryQty: number;
  deliveryPct: number;
}

export interface ParticipantOiRow {
  clientType: string;
  futureIndexLong: number;
  futureIndexShort: number;
  futureStockLong: number;
  futureStockShort: number;
  optionIndexCallLong: number;
  optionIndexPutLong: number;
  optionIndexCallShort: number;
  optionIndexPutShort: number;
  optionStockCallLong: number;
  optionStockPutLong: number;
  optionStockCallShort: number;
  optionStockPutShort: number;
  totalLong: number;
  totalShort: number;
}

const CACHE_TTL_MS = 120_000;
const archiveCache = new Map<string, { expiresAt: number; payload: unknown }>();

function toDdmmyyyy(date: Date): string {
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = date.getUTCFullYear();
  return `${dd}${mm}${yyyy}`;
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

async function fetchArchiveWithFallback(
  buildUrl: (ddmmyyyy: string) => string,
  requestedDateIso?: string,
): Promise<{ text: string; resolvedDate: string } | null> {
  const base = requestedDateIso ? new Date(`${requestedDateIso}T12:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) return null;

  for (let offset = 0; offset <= 6; offset++) {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() - offset);
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
    const url = buildUrl(toDdmmyyyy(d));
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/csv,text/plain,*/*',
        },
        signal: AbortSignal.timeout(6000),
        cache: 'no-store',
      });
      if (res.ok) {
        const text = await res.text();
        if (text && text.includes(',')) {
          return { text, resolvedDate: toIsoDate(d) };
        }
      }
    } catch {
      // Try previous trading day
    }
  }
  return null;
}

function parseNum(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.trim().replace(/,/g, '');
  if (!cleaned || cleaned === '-') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseDeliveryCsv(csv: string): DeliveryRow[] {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const rows: DeliveryRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length < 15) continue;
    const series = cols[1];
    if (series !== 'EQ' && series !== 'BE') continue;
    rows.push({
      symbol: cols[0],
      series,
      date: cols[2],
      prevClose: parseNum(cols[3]),
      open: parseNum(cols[4]),
      high: parseNum(cols[5]),
      low: parseNum(cols[6]),
      close: parseNum(cols[8]),
      tradedQty: parseNum(cols[10]),
      turnoverLacs: parseNum(cols[11]),
      trades: parseNum(cols[12]),
      deliveryQty: parseNum(cols[13]),
      deliveryPct: parseNum(cols[14]),
    });
  }
  return rows;
}

function parseFaoOiCsv(csv: string): ParticipantOiRow[] {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const headerIdx = lines.findIndex((l) => l.toLowerCase().startsWith('client type'));
  if (headerIdx === -1) return [];

  const rows: ParticipantOiRow[] = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length < 15 || !cols[0]) continue;
    rows.push({
      clientType: cols[0],
      futureIndexLong: parseNum(cols[1]),
      futureIndexShort: parseNum(cols[2]),
      futureStockLong: parseNum(cols[3]),
      futureStockShort: parseNum(cols[4]),
      optionIndexCallLong: parseNum(cols[5]),
      optionIndexPutLong: parseNum(cols[6]),
      optionIndexCallShort: parseNum(cols[7]),
      optionIndexPutShort: parseNum(cols[8]),
      optionStockCallLong: parseNum(cols[9]),
      optionStockPutLong: parseNum(cols[10]),
      optionStockCallShort: parseNum(cols[11]),
      optionStockPutShort: parseNum(cols[12]),
      totalLong: parseNum(cols[13]),
      totalShort: parseNum(cols[14]),
    });
  }
  return rows;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const type = sp.get('type') === 'fao_oi' ? 'fao_oi' : 'delivery';
  const dateParam = (sp.get('date') || '').trim() || undefined;
  const sort = sp.get('sort') || 'turnover';
  const q = (sp.get('q') || '').trim().toLowerCase();

  const cacheKey = `${type}:${dateParam || 'latest'}:${sort}:${q}`;
  const cached = archiveCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.payload, { headers: { 'Cache-Control': 'no-store' } });
  }

  if (type === 'fao_oi') {
    const fetched = await fetchArchiveWithFallback(
      (d) => `https://archives.nseindia.com/content/nsccl/fao_participant_oi_${d}.csv`,
      dateParam,
    );
    if (!fetched) {
      return NextResponse.json({
        ok: false,
        date: dateParam || null,
        items: [],
        error: 'No NSE participant OI file found for recent trading days.',
      });
    }
    const items = parseFaoOiCsv(fetched.text);
    const payload = { ok: true, date: fetched.resolvedDate, items };
    archiveCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
    return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } });
  }

  const fetched = await fetchArchiveWithFallback(
    (d) => `https://archives.nseindia.com/products/content/sec_bhavdata_full_${d}.csv`,
    dateParam,
  );
  if (!fetched) {
    return NextResponse.json({
      ok: false,
      date: dateParam || null,
      items: [],
      error: 'No NSE delivery bhavdata file found for recent trading days.',
    });
  }

  let items = parseDeliveryCsv(fetched.text);
  if (q) {
    items = items.filter((r) => r.symbol.toLowerCase().includes(q));
  }

  items.sort((a, b) => {
    if (sort === 'deliv_per') return b.deliveryPct - a.deliveryPct;
    if (sort === 'deliv_qty') return b.deliveryQty - a.deliveryQty;
    return b.turnoverLacs - a.turnoverLacs;
  });

  const payload = {
    ok: true,
    date: fetched.resolvedDate,
    total: items.length,
    items: items.slice(0, 200),
  };
  archiveCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
  return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } });
}
