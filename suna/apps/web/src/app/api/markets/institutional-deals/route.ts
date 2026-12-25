import { NextRequest, NextResponse } from 'next/server';
import catalogData from '@/features/journal/data/indian-market-catalog.json';

interface CatalogRow {
  symbol: string;
  name: string;
  exchange: string;
}

function normalizeCompanyName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\b(limited|ltd|india|industries|enterprises|corp|corporation|private|pvt)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const COMPANY_TO_SYMBOL = new Map<string, string>();
for (const entry of catalogData as CatalogRow[]) {
  if (!entry?.symbol || !entry?.name) continue;
  const norm = normalizeCompanyName(entry.name);
  if (norm && !COMPANY_TO_SYMBOL.has(norm)) {
    COMPANY_TO_SYMBOL.set(norm, entry.symbol.toUpperCase());
  }
  const exactNorm = entry.name.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (exactNorm && !COMPANY_TO_SYMBOL.has(exactNorm)) {
    COMPANY_TO_SYMBOL.set(exactNorm, entry.symbol.toUpperCase());
  }
}

export interface InstitutionalDealRow {
  id: string;
  dealDate: string;
  executionWindow: string;
  dealType: 'block' | 'bulk' | 'insider' | 'sast';
  exchange: string;
  symbol: string;
  symbolMapped: boolean;
  stockName: string;
  buyerName: string;
  action: 'Buy' | 'Sell';
  quantity: number;
  tradedPrice: number;
  dealValueCr: number;
  lastPrice: number;
  sector: string;
  perTraded: string;
}

type DealTypeParam = 'all' | 'block' | 'bulk' | 'insider' | 'sast';
type SortParam = 'date_desc' | 'date_asc' | 'value_desc' | 'qty_desc';

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { expiresAt: number; payload: unknown }>();

function titleCaseName(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function resolveSymbol(slug: string, stockName: string): { symbol: string; mapped: boolean } {
  const exactKey = stockName.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (exactKey && COMPANY_TO_SYMBOL.has(exactKey)) {
    return { symbol: COMPANY_TO_SYMBOL.get(exactKey)!, mapped: true };
  }
  const normKey = normalizeCompanyName(stockName);
  if (normKey && COMPANY_TO_SYMBOL.has(normKey)) {
    return { symbol: COMPANY_TO_SYMBOL.get(normKey)!, mapped: true };
  }
  if (slug) {
    const parts = slug.split('/').filter(Boolean);
    if (parts.length >= 2) {
      const mid = parts[1].replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
      if (mid && mid.length <= 12) return { symbol: mid, mapped: false };
    }
  }
  return {
    symbol: stockName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 12),
    mapped: false,
  };
}

function executionWindowForType(dealType: string): string {
  if (dealType === 'block') return 'Block window (8:45–9:00 AM or 2:05–2:20 PM IST)';
  if (dealType === 'bulk') return 'Time not disclosed (reported EOD)';
  return 'Filed; time not disclosed';
}

function parseNseCsvDate(raw: string): string {
  const m = raw.trim().match(/^(\d{2})-([A-Za-z]{3})-(\d{4})$/);
  if (!m) return raw.trim();
  const months: Record<string, string> = {
    JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06',
    JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12',
  };
  const mm = months[m[2].toUpperCase()] || '01';
  return `${m[3]}-${mm}-${m[1]}`;
}

function buildDateChunks(fromIso: string, toIso: string, chunkMonths = 6): Array<{ from: string; to: string }> {
  const start = new Date(`${fromIso}T00:00:00Z`);
  const end = new Date(`${toIso}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return [{ from: fromIso, to: toIso }];
  }
  const chunks: Array<{ from: string; to: string }> = [];
  let cursor = new Date(start);
  while (cursor <= end && chunks.length < 10) {
    const next = new Date(cursor);
    next.setUTCMonth(next.getUTCMonth() + chunkMonths);
    next.setUTCDate(next.getUTCDate() - 1);
    const chunkEnd = next < end ? next : end;
    chunks.push({
      from: cursor.toISOString().slice(0, 10),
      to: chunkEnd.toISOString().slice(0, 10),
    });
    const nextStart = new Date(chunkEnd);
    nextStart.setUTCDate(nextStart.getUTCDate() + 1);
    cursor = nextStart;
  }
  return chunks;
}

async function fetchNseArchiveDeals(
  dealType: 'block' | 'bulk',
): Promise<{ ok: boolean; rows: InstitutionalDealRow[] }> {
  const url =
    dealType === 'block'
      ? 'https://archives.nseindia.com/content/equities/block.csv'
      : 'https://archives.nseindia.com/content/equities/bulk.csv';
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/csv,text/plain,*/*',
      },
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });
    if (!res.ok) return { ok: false, rows: [] };
    const text = await res.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return { ok: true, rows: [] };
    const rows: InstitutionalDealRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      if (cols.length < 7) continue;
      const sideRaw = cols[4].toUpperCase();
      if (sideRaw !== 'BUY' && sideRaw !== 'SELL') continue;
      const qty = Number(cols[5].replace(/,/g, '')) || 0;
      const price = Number(cols[6].replace(/,/g, '')) || 0;
      const sym = cols[1].toUpperCase();
      if (!sym) continue;
      rows.push({
        id: `nse-${dealType}-${i}-${sym}`,
        dealDate: parseNseCsvDate(cols[0]),
        executionWindow: executionWindowForType(dealType),
        dealType,
        exchange: 'NSE',
        symbol: sym,
        symbolMapped: true,
        stockName: cols[2] || sym,
        buyerName: titleCaseName(cols[3] || 'Institutional Client'),
        action: sideRaw === 'SELL' ? 'Sell' : 'Buy',
        quantity: qty,
        tradedPrice: price,
        dealValueCr: Number(((qty * price) / 10_000_000).toFixed(2)),
        lastPrice: price,
        sector: 'NSE Equity',
        perTraded: '0',
      });
    }
    return { ok: true, rows };
  } catch {
    return { ok: false, rows: [] };
  }
}

async function fetchDealsByType(
  dealType: 'block' | 'bulk' | 'insider' | 'sast',
  fromDate: string,
  toDate: string,
  sortBy: 'DESC' | 'ASC',
): Promise<{ ok: boolean; rows: InstitutionalDealRow[] }> {
  try {
    const qs = new URLSearchParams({
      deviceType: 'W',
      dealType,
      sortBy,
      from: fromDate,
      to: toDate,
      limit: '500',
    });
    const res = await fetch(
      `https://api.moneycontrol.com/mcapi/v1/deals/list?${qs.toString()}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Referer: 'https://www.moneycontrol.com/',
          Origin: 'https://www.moneycontrol.com',
        },
        signal: AbortSignal.timeout(8000),
        cache: 'no-store',
      },
    );
    if (!res.ok) return { ok: false, rows: [] };
    const json = (await res.json()) as {
      success?: number;
      data?: Array<Record<string, unknown>>;
    };
    if (!Array.isArray(json?.data)) return { ok: false, rows: [] };

    const rows: InstitutionalDealRow[] = [];
    for (let idx = 0; idx < json.data.length; idx++) {
      const raw = json.data[idx];
      const actionRaw = String(raw.action || '').trim().toLowerCase();
      if (actionRaw !== 'buy' && actionRaw !== 'sell') continue;
      const stockName = String(raw.stockName || raw.sc_comp || 'Unknown').trim();
      const slug = String(raw.slug || '');
      const explicitSym = String(raw.symbol || '').trim().toUpperCase();
      const resolved = explicitSym
        ? { symbol: explicitSym, mapped: true }
        : resolveSymbol(slug, stockName);
      const dt = String(raw.deal_type || dealType).toLowerCase() as InstitutionalDealRow['dealType'];

      rows.push({
        id: `${dt}-${String(raw.ds_id || idx)}`,
        dealDate: String(raw.deal_date || ''),
        executionWindow: executionWindowForType(dt),
        dealType: dt,
        exchange: String(raw.exchange || 'NSE').toUpperCase(),
        symbol: resolved.symbol,
        symbolMapped: resolved.mapped,
        stockName,
        buyerName: titleCaseName(String(raw.boughtBy || 'Institutional Client')),
        action: actionRaw === 'sell' ? 'Sell' : 'Buy',
        quantity: Number(raw.quantity || 0),
        tradedPrice: Number(raw.tradedPrice || raw.deal_price || 0),
        dealValueCr: Number(raw.dealValue || 0),
        lastPrice: Number(raw.lastPrice || 0),
        sector: String(raw.sector || 'Equity'),
        perTraded: String(raw.perTraded || '0'),
      });
    }
    return { ok: true, rows };
  } catch {
    return { ok: false, rows: [] };
  }
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const dealType = (['all', 'block', 'bulk', 'insider', 'sast'].includes(sp.get('dealType') || '')
    ? sp.get('dealType')
    : 'all') as DealTypeParam;
  const action = (['all', 'Buy', 'Sell'].includes(sp.get('action') || '')
    ? sp.get('action')
    : 'all') as 'all' | 'Buy' | 'Sell';
  const exchange = (['all', 'NSE', 'BSE'].includes(sp.get('exchange') || '')
    ? sp.get('exchange')
    : 'all') as 'all' | 'NSE' | 'BSE';
  const sort = (['date_desc', 'date_asc', 'value_desc', 'qty_desc'].includes(sp.get('sort') || '')
    ? sp.get('sort')
    : 'date_desc') as SortParam;
  const symbolParam = (sp.get('symbol') || '').trim().toUpperCase();
  const q = (sp.get('q') || '').trim();

  const todayStr = new Date().toISOString().slice(0, 10);
  const fiveYearsAgo = new Date();
  fiveYearsAgo.setFullYear(fiveYearsAgo.getFullYear() - 5);
  const fromDate = sp.get('from') || fiveYearsAgo.toISOString().slice(0, 10);
  const toDate = sp.get('to') || todayStr;

  const cacheKey = `${dealType}:${action}:${exchange}:${sort}:${fromDate}:${toDate}:${symbolParam}:${q.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.payload, { headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const typesToFetch: Array<'block' | 'bulk' | 'insider' | 'sast'> =
      dealType === 'all' ? ['block', 'bulk'] : [dealType];
    const apiSort = sort === 'date_asc' ? 'ASC' : 'DESC';

    const nseTypes = typesToFetch.filter((t): t is 'block' | 'bulk' => t === 'block' || t === 'bulk');
    const chunks = symbolParam ? buildDateChunks(fromDate, toDate, 6) : [{ from: fromDate, to: toDate }];

    const [mcBatches, nseBatches] = await Promise.all([
      Promise.all(
        typesToFetch.flatMap((t) =>
          chunks.map((c) => fetchDealsByType(t, c.from, c.to, apiSort)),
        ),
      ),
      Promise.all(nseTypes.map((t) => fetchNseArchiveDeals(t))),
    ]);

    const allResults = [...nseBatches, ...mcBatches];
    const partial = allResults.some((r) => !r.ok);

    const seen = new Set<string>();
    let items: InstitutionalDealRow[] = [];
    for (const batch of allResults) {
      for (const row of batch.rows) {
        const normClient = row.buyerName.toLowerCase().replace(/[^a-z0-9]/g, '');
        const key = `${row.dealDate}:${row.symbol}:${row.action}:${row.quantity}:${normClient}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push(row);
      }
    }

    if (symbolParam) {
      items = items.filter((r) => r.symbolMapped && r.symbol.toUpperCase() === symbolParam);
    }
    if (action !== 'all') {
      items = items.filter((r) => r.action === action);
    }
    if (exchange !== 'all') {
      items = items.filter((r) => r.exchange === exchange);
    }
    if (q) {
      const needle = q.toLowerCase();
      items = items.filter(
        (r) =>
          r.buyerName.toLowerCase().includes(needle) ||
          r.stockName.toLowerCase().includes(needle) ||
          r.symbol.toLowerCase().includes(needle) ||
          r.sector.toLowerCase().includes(needle),
      );
    }

    items.sort((a, b) => {
      if (sort === 'date_asc') return a.dealDate.localeCompare(b.dealDate);
      if (sort === 'value_desc') return b.dealValueCr - a.dealValueCr;
      if (sort === 'qty_desc') return b.quantity - a.quantity;
      return b.dealDate.localeCompare(a.dealDate) || b.dealValueCr - a.dealValueCr;
    });

    const payload = {
      ok: true,
      partial,
      items: items.slice(0, 250),
      total: items.length,
    };
    if (!partial && items.length > 0) {
      cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
    }
    return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        items: [],
        error: err instanceof Error ? err.message : 'Failed to fetch institutional deals',
      },
      { status: 200 },
    );
  }
}
