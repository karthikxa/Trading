import { NextRequest, NextResponse } from 'next/server';

const TF_TO_YAHOO: Record<string, string> = {
  '1': '1m',
  '1m': '1m',
  '5': '5m',
  '5m': '5m',
  '15': '15m',
  '15m': '15m',
  '30': '30m',
  '30m': '30m',
  '60': '60m',
  '1h': '60m',
  'D': '1d',
  '1D': '1d',
  '1d': '1d',
  'W': '1wk',
  '1W': '1wk',
  '1wk': '1wk',
  'M': '1mo',
  '1M': '1mo',
  '1mo': '1mo',
};

const SPECIAL_MAP: Record<string, string> = {
  BTCUSDT: 'BTC-USD',
  BTCUSD: 'BTC-USD',
  ETHUSDT: 'ETH-USD',
  ETHUSD: 'ETH-USD',
  SOLUSDT: 'SOL-USD',
  BNBUSDT: 'BNB-USD',
  XRPUSDT: 'XRP-USD',
  PAXGUSDT: 'GC=F',
  GOLDM1: 'GC=F',
  'GOLDM1!': 'GC=F',
  XAUUSD: 'GC=F',
  XAGUSD: 'SI=F',
  'NQ1!': 'NQ=F',
  'ES1!': 'ES=F',
  'CL1!': 'CL=F',
  NIFTY: '^NSEI',
  NIFTY50: '^NSEI',
  BANKNIFTY: '^NSEBANK',
  SENSEX: '^BSESN',
  CNXIT: '^CNXIT',
  CNX500: '^CRSLDX',
  INDIAVIX: '^INDIAVIX',
  SPX: '^GSPC',
  NDX: '^NDX',
  DJI: '^DJI',
  DXY: 'DX-Y.NYB',
  US10Y: '^TNX',
  ETERNAL: 'ZOMATO.NS',
};

const KNOWN_NSE = new Set([
  'RELIANCE', 'MCX', 'IOB', 'HDFCBANK', 'ICICIBANK', 'SBIN', 'TCS', 'BSE',
  'AXISBANK', 'LAURUSLABS', 'KOTAKBANK', 'COFORGE', 'DIVISLAB', 'YESBANK',
  'JUBLINGREA', 'ZYDUSLIFE', 'WIPRO', 'PAYTM', 'GLENMARK', 'FINEORG',
  'CENTRALBK', 'TOP100CASE', 'INFY', 'ITC', 'LT', 'BHARTIARTL', 'BAJFINANCE',
  'MARUTI', 'TATAMOTORS', 'TATASTEEL', 'SUNPHARMA', 'HCLTECH', 'ASIANPAINT',
]);

function toYahooCandidates(raw: string): string[] {
  const trimmed = raw.trim().toUpperCase();
  const hasExch = trimmed.includes(':');
  const exch = hasExch ? trimmed.split(':')[0] : '';
  const sym = hasExch ? trimmed.slice(trimmed.indexOf(':') + 1) : trimmed;

  if (SPECIAL_MAP[sym]) return [SPECIAL_MAP[sym]];
  if (sym.includes('.') || sym.includes('=') || sym.startsWith('^') || sym.includes('-')) {
    return [sym];
  }
  if (exch === 'NSE') return [`${sym}.NS`, `${sym}.BO`, sym];
  if (exch === 'BSE') return [`${sym}.BO`, `${sym}.NS`, sym];
  if (['FX', 'FX_IDC', 'OANDA', 'FOREXCOM', 'PEPPERSTONE', 'SAXO'].includes(exch) && /^[A-Z]{6}$/.test(sym)) {
    return [`${sym}=X`, sym];
  }
  if (['CRYPTO', 'BINANCE', 'COINBASE', 'BYBIT', 'OKX'].includes(exch)) {
    const base = sym.replace(/(USDT|USDC|USD)$/, '');
    return [`${base}-USD`, sym];
  }
  if (['NASDAQ', 'NYSE', 'AMEX', 'ARCA', 'BATS'].includes(exch)) {
    return [sym];
  }
  if (KNOWN_NSE.has(sym)) return [`${sym}.NS`, `${sym}.BO`, sym];
  if (/^[A-Z]{6}$/.test(sym) && /(USD|EUR|GBP|JPY|INR|AUD|CAD|CHF|NZD)/.test(sym)) {
    return [`${sym}=X`, `${sym}.NS`, sym];
  }
  return [sym, `${sym}.NS`, `${sym}.BO`];
}

async function fetchYahooChart(symbol: string, interval: string, range: string) {
  const useFullPeriod = range === 'max' && ['1d', '1wk', '1mo'].includes(interval);
  const nowSec = Math.floor(Date.now() / 1000);
  const query = useFullPeriod
    ? `period1=0&period2=${nowSec}`
    : `range=${encodeURIComponent(range)}`;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${encodeURIComponent(interval)}&${query}&includePrePost=false&events=div,splits`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const json = await res.json();
  const result = json?.chart?.result?.[0];
  const timestamps: number[] = result?.timestamp ?? [];
  const quote = result?.indicators?.quote?.[0] ?? {};
  const bars = [];
  for (let i = 0; i < timestamps.length; i++) {
    const o = quote.open?.[i];
    const h = quote.high?.[i];
    const l = quote.low?.[i];
    const c = quote.close?.[i];
    if (o == null || h == null || l == null || c == null) continue;
    bars.push({
      time: timestamps[i] * 1000,
      open: Number(o),
      high: Number(h),
      low: Number(l),
      close: Number(c),
      volume: Number(quote.volume?.[i] ?? 0),
    });
  }
  if (bars.length === 0) return null;
  return { bars, meta: result?.meta };
}

/**
 * Proxies Yahoo Finance full-history OHLCV candles (`period1=0..now` for daily+/weekly/monthly).
 * Supports NSE:*, BSE:*, NASDAQ:*, NYSE:*, FX_IDC:*, crypto, futures & indices with auto-fallback.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawSymbol = searchParams.get('symbol') || 'BTC-USD';
  const rawInterval = searchParams.get('interval') || '1d';
  const rawRange = searchParams.get('range') || 'max';

  const candidates = toYahooCandidates(rawSymbol);
  const interval = TF_TO_YAHOO[rawInterval] || '1d';
  // Yahoo limits intraday history (1m: 7d, 5m/15m/30m: 60d, 60m: 730d); daily+ fetches from IPO (period1=0).
  const safeRange =
    rawRange === 'max' && interval === '1m'
      ? '7d'
      : rawRange === 'max' && ['5m', '15m', '30m'].includes(interval)
        ? '60d'
        : rawRange === 'max' && interval === '60m'
          ? '730d'
          : rawRange;

  try {
    for (const candidate of candidates) {
      const hit = await fetchYahooChart(candidate, interval, safeRange);
      if (hit && hit.bars.length > 0) {
        return NextResponse.json({
          ok: true,
          symbol: candidate,
          interval,
          range: safeRange,
          count: hit.bars.length,
          firstTime: hit.bars[0]?.time ?? null,
          lastTime: hit.bars[hit.bars.length - 1]?.time ?? null,
          bars: hit.bars,
        });
      }
    }
    return NextResponse.json(
      { ok: false, error: 'No Yahoo data found', symbol: candidates[0] },
      { status: 404 },
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Yahoo fetch failed', symbol: candidates[0] },
      { status: 500 },
    );
  }
}
