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

function toYahooSymbol(raw: string): string {
  const s = raw.trim().toUpperCase().replace(/^.*:/, '');
  const map: Record<string, string> = {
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
    EURUSD: 'EURUSD=X',
    'NQ1!': 'NQ=F',
    NIFTY: '^NSEI',
    SPX: '^GSPC',
    RELIANCE: 'RELIANCE.NS',
    MCX: 'MCX.NS',
    IOB: 'IOB.NS',
    HDFCBANK: 'HDFCBANK.NS',
    ICICIBANK: 'ICICIBANK.NS',
    SBIN: 'SBIN.NS',
    TCS: 'TCS.NS',
    BSE: 'BSE.NS',
    AXISBANK: 'AXISBANK.NS',
    LAURUSLABS: 'LAURUSLABS.NS',
    ETERNAL: 'ZOMATO.NS',
    KOTAKBANK: 'KOTAKBANK.NS',
    COFORGE: 'COFORGE.NS',
    DIVISLAB: 'DIVISLAB.NS',
    YESBANK: 'YESBANK.NS',
    JUBLINGREA: 'JUBLINGREA.NS',
    ZYDUSLIFE: 'ZYDUSLIFE.NS',
    WIPRO: 'WIPRO.NS',
    PAYTM: 'PAYTM.NS',
    GLENMARK: 'GLENMARK.NS',
    FINEORG: 'FINEORG.NS',
    CENTRALBK: 'CENTRALBK.NS',
    TOP100CASE: 'TOP100CASE.NS',
    XAUUSD: 'GC=F',
    USDINR: 'USDINR=X',
    AUDUSD: 'AUDUSD=X',
    DXY: 'DX-Y.NYB',
    US10Y: '^TNX',
  };
  return map[s] ?? s;
}

/**
 * Proxies Yahoo Finance full-history OHLCV candles (`range=max` by default).
 * Example: GET /api/markets/yahoo?symbol=RELIANCE&interval=1d&range=max
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawSymbol = searchParams.get('symbol') || 'BTC-USD';
  const rawInterval = searchParams.get('interval') || '1d';
  const rawRange = searchParams.get('range') || 'max';

  const symbol = toYahooSymbol(rawSymbol);
  const interval = TF_TO_YAHOO[rawInterval] || '1d';
  // Yahoo limits intraday history (1m: 7d, 5m/15m/30m: 60d, 60m: 730d); daily+ supports full `max`.
  const safeRange =
    rawRange === 'max' && interval === '1m'
      ? '7d'
      : rawRange === 'max' && ['5m', '15m', '30m'].includes(interval)
        ? '60d'
        : rawRange === 'max' && interval === '60m'
          ? '730d'
          : rawRange;

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${encodeURIComponent(interval)}&range=${encodeURIComponent(safeRange)}&includePrePost=false`;

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      cache: 'no-store',
    });
    if (!res.ok) {
      return NextResponse.json({ ok: false, error: `Yahoo HTTP ${res.status}`, symbol }, { status: res.status });
    }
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
    return NextResponse.json({
      ok: true,
      symbol,
      interval,
      range: safeRange,
      count: bars.length,
      firstTime: bars[0]?.time ?? null,
      lastTime: bars[bars.length - 1]?.time ?? null,
      bars,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Yahoo fetch failed', symbol },
      { status: 500 },
    );
  }
}
