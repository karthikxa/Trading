import { NextRequest, NextResponse } from 'next/server';

export interface MostActiveEquityRow {
  symbol: string;
  companyName: string;
  series: string;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  ltp: number;
  changePct: number;
  volume: number;
  valueLakhs: number;
  week52High: number | null;
  week52Low: number | null;
  sector: string;
}

const NIFTY_50_SYMBOLS = new Set([
  'ADANIENT', 'ADANIPORTS', 'APOLLOHOSP', 'ASIANPAINT', 'AXISBANK',
  'BAJAJ-AUTO', 'BAJFINANCE', 'BAJAJFINSV', 'BEL', 'BHARTIARTL',
  'BPCL', 'BRITANNIA', 'CIPLA', 'COALINDIA', 'DRREDDY',
  'EICHERMOT', 'ETERNAL', 'GRASIM', 'HCLTECH', 'HDFCBANK',
  'HDFCLIFE', 'HEROMOTOCO', 'HINDALCO', 'HINDUNILVR', 'ICICIBANK',
  'INDUSINDBK', 'INFY', 'ITC', 'JIOFIN', 'JSWSTEEL',
  'KOTAKBANK', 'LT', 'M&M', 'MARUTI', 'NESTLEIND',
  'NTPC', 'ONGC', 'POWERGRID', 'RELIANCE', 'SBILIFE',
  'SBIN', 'SHRIRAMFIN', 'SUNPHARMA', 'TATACONSUM', 'TATAMOTORS',
  'TATASTEEL', 'TCS', 'TECHM', 'TITAN', 'TRENT',
  'ULTRACEMCO', 'WIPRO',
]);

const NIFTY_NEXT_50_SYMBOLS = new Set([
  'ABB', 'ADANIENSOL', 'ADANIGREEN', 'ADANIPOWER', 'AMBUJACEM',
  'ATGL', 'BAJAJHLDNG', 'BANKBARODA', 'BERGEPAINT', 'BHEL',
  'BOSCHLTD', 'CANBK', 'CGPOWER', 'CHOLAFIN', 'COLPAL',
  'DABUR', 'DIVISLAB', 'DLF', 'DMART', 'GAIL',
  'GODREJCP', 'HAL', 'HAVELLS', 'ICICIGI', 'ICICIPRULI',
  'INDHOTEL', 'INDIGO', 'IOC', 'IRCTC', 'IRFC',
  'JINDALSTEL', 'JSWENERGY', 'LICI', 'LODHA', 'LTIM',
  'MARICO', 'MOTHERSON', 'NAUKRI', 'NHPC', 'PFC',
  'PIDILITIND', 'PNB', 'RECLTD', 'SBICARD', 'SHREECEM',
  'SIEMENS', 'SRF', 'TATAPOWER', 'TORNTPHARM', 'TVSMOTOR',
  'UNIONBANK', 'UNITDSPR', 'VBL', 'VEDL', 'ZYDUSLIFE',
]);

type SortMode = 'volume' | 'value' | 'gainers' | 'losers';
type SegmentMode = 'all' | 'nifty50' | 'nifty_next50' | 'etf' | 'large_cap';

const CACHE_TTL_MS = 20_000;
const responseCache = new Map<string, { expiresAt: number; payload: unknown }>();

async function tryFetchNseDirect(sort: SortMode): Promise<MostActiveEquityRow[] | null> {
  const indexParam = sort === 'value' ? 'value' : 'volume';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const headers: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'application/json, text/plain, */*',
      'Accept-Language': 'en-US,en;q=0.9',
      Referer: 'https://www.nseindia.com/market-data/most-active-equities',
    };
    const warmup = await fetch('https://www.nseindia.com/market-data/most-active-equities', {
      headers,
      signal: controller.signal,
    });
    const setCookies =
      typeof warmup.headers.getSetCookie === 'function' ? warmup.headers.getSetCookie() : [];
    const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');
    const res = await fetch(
      `https://www.nseindia.com/api/live-analysis-most-active-securities?index=${indexParam}`,
      {
        headers: { ...headers, ...(cookieHeader ? { Cookie: cookieHeader } : {}) },
        signal: controller.signal,
      },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: Array<Record<string, unknown>> };
    if (!Array.isArray(json?.data) || json.data.length === 0) return null;

    return json.data.map((row) => {
      const symbol = String(row.symbol || '').trim();
      const ltp = Number(row.lastPrice || row.ltp || 0);
      const prevClose = Number(row.previousClose || row.prevClose || ltp);
      const changePct = Number(
        row.pChange ?? (prevClose > 0 ? ((ltp - prevClose) / prevClose) * 100 : 0),
      );
      return {
        symbol,
        companyName: String(row.companyName || row.symbol || symbol),
        series: String(row.series || 'EQ'),
        open: Number(row.open || ltp),
        high: Number(row.dayHigh || row.high || ltp),
        low: Number(row.dayLow || row.low || ltp),
        prevClose,
        ltp,
        changePct: Number(changePct.toFixed(2)),
        volume: Number(row.totalTradedVolume || row.quantityTraded || 0),
        valueLakhs: Number(
          (Number(row.totalTradedValue || 0) / 100_000).toFixed(2),
        ),
        week52High: row.yearHigh != null ? Number(row.yearHigh) : null,
        week52Low: row.yearLow != null ? Number(row.yearLow) : null,
        sector: String(row.industry || 'NSE Equity'),
      };
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchNseFromScanner(
  sort: SortMode,
  segment: SegmentMode,
  q: string,
): Promise<MostActiveEquityRow[]> {
  const filters: Array<Record<string, unknown>> = [
    { left: 'exchange', operation: 'equal', right: 'NSE' },
    { left: 'type', operation: 'equal', right: segment === 'etf' ? 'fund' : 'stock' },
  ];

  if (segment === 'large_cap') {
    filters.push({ left: 'market_cap_basic', operation: 'greater', right: 200_000_000_000 });
  }
  if (sort === 'gainers') {
    filters.push({ left: 'change', operation: 'greater', right: 0 });
  } else if (sort === 'losers') {
    filters.push({ left: 'change', operation: 'less', right: 0 });
  }

  let sortBy = 'volume';
  let sortOrder: 'asc' | 'desc' = 'desc';
  if (sort === 'value') sortBy = 'Value.Traded';
  else if (sort === 'gainers') sortBy = 'change';
  else if (sort === 'losers') {
    sortBy = 'change';
    sortOrder = 'asc';
  }

  const tickers =
    segment === 'nifty50'
      ? Array.from(NIFTY_50_SYMBOLS).map((s) => `NSE:${s}`)
      : segment === 'nifty_next50'
        ? Array.from(NIFTY_NEXT_50_SYMBOLS).map((s) => `NSE:${s}`)
        : [];

  const body: Record<string, unknown> = {
    filter: filters,
    options: { lang: 'en' },
    symbols: tickers.length > 0 ? { tickers } : { query: { types: [] }, tickers: [] },
    columns: [
      'name',
      'description',
      'open',
      'high',
      'low',
      'close',
      'change',
      'volume',
      'Value.Traded',
      'price_52_week_high',
      'price_52_week_low',
      'sector',
    ],
    sort: { sortBy, sortOrder },
    range: q ? [0, 300] : [0, 200],
  };

  const res = await fetch('https://scanner.tradingview.com/india/scan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Scanner returned ${res.status}`);
  }
  const json = (await res.json()) as {
    data?: Array<{ s: string; d: Array<string | number | null> }>;
  };

  const rows: MostActiveEquityRow[] = (json.data || []).map((entry) => {
    const d = entry.d || [];
    const symbol = String(d[0] || entry.s.replace(/^NSE:/, '')).trim();
    const companyName = String(d[1] || symbol).trim();
    const open = Number(d[2] ?? 0);
    const high = Number(d[3] ?? 0);
    const low = Number(d[4] ?? 0);
    const ltp = Number(d[5] ?? 0);
    const rawChange = d[6] != null ? Number(d[6]) : 0;
    const changePct = Number(rawChange.toFixed(2));
    const prevClose =
      1 + rawChange / 100 !== 0 ? Number((ltp / (1 + rawChange / 100)).toFixed(2)) : ltp;
    const volume = Number(d[7] ?? 0);
    const valueTraded = Number(d[8] ?? volume * ltp);
    const valueLakhs = Number((valueTraded / 100_000).toFixed(2));
    const week52High = d[9] != null ? Number(d[9]) : null;
    const week52Low = d[10] != null ? Number(d[10]) : null;
    const sector = String(d[11] || (segment === 'etf' ? 'ETF' : 'NSE Equity'));

    return {
      symbol,
      companyName,
      series: segment === 'etf' ? 'ETF' : 'EQ',
      open,
      high,
      low,
      prevClose,
      ltp,
      changePct,
      volume,
      valueLakhs,
      week52High,
      week52Low,
      sector,
    };
  });

  if (!q) return rows.slice(0, 200);
  const needle = q.toLowerCase();
  return rows
    .filter(
      (r) =>
        r.symbol.toLowerCase().includes(needle) ||
        r.companyName.toLowerCase().includes(needle) ||
        r.sector.toLowerCase().includes(needle),
    )
    .slice(0, 200);
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const sort = (['volume', 'value', 'gainers', 'losers'].includes(sp.get('sort') || '')
    ? sp.get('sort')
    : 'volume') as SortMode;
  const segment = (['all', 'nifty50', 'nifty_next50', 'etf', 'large_cap'].includes(
    sp.get('segment') || '',
  )
    ? sp.get('segment')
    : 'all') as SegmentMode;
  const q = (sp.get('q') || '').trim();

  const cacheKey = `${sort}:${segment}:${q.toLowerCase()}`;
  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.payload, { headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    let source = 'NSE India (Live Feed)';
    let items: MostActiveEquityRow[] | null = null;

    if (segment === 'all' && !q && (sort === 'volume' || sort === 'value')) {
      items = await tryFetchNseDirect(sort);
    }

    if (!items || items.length === 0) {
      source = 'NSE Equities (TradingView India Feed)';
      items = await fetchNseFromScanner(sort, segment, q);
    }

    const payload = {
      ok: true,
      source,
      sort,
      segment,
      updatedAt: new Date().toISOString(),
      items,
    };
    responseCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
    return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        source: 'unavailable',
        updatedAt: new Date().toISOString(),
        items: [],
        error: err instanceof Error ? err.message : 'Failed to fetch NSE most active equities',
      },
      { status: 200 },
    );
  }
}
