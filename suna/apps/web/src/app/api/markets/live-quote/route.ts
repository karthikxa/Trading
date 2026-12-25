import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const rawSym = (sp.get('symbol') || 'RELIANCE').trim().toUpperCase();
  const exchange = (sp.get('exchange') || 'NSE').trim().toUpperCase();
  const cleanSym = rawSym.replace(/^(NSE|BSE|MCX|NFO):/, '');
  const ticker = rawSym.includes(':') ? rawSym : `${exchange}:${cleanSym}`;

  try {
    const res = await fetch('https://scanner.tradingview.com/india/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        symbols: { tickers: [ticker] },
        columns: ['name', 'open', 'high', 'low', 'close', 'change', 'volume'],
      }),
      signal: AbortSignal.timeout(4000),
      cache: 'no-store',
    });
    if (!res.ok) {
      return NextResponse.json({ ok: false, error: `Upstream ${res.status}` }, { status: 200 });
    }
    const json = (await res.json()) as {
      data?: Array<{ s: string; d: Array<string | number | null> }>;
    };
    const row = json.data?.[0]?.d;
    if (!row) {
      return NextResponse.json({ ok: false, error: 'Symbol not found' }, { status: 200 });
    }
    return NextResponse.json(
      {
        ok: true,
        symbol: cleanSym,
        exchange,
        open: Number(row[1] ?? 0),
        high: Number(row[2] ?? 0),
        low: Number(row[3] ?? 0),
        ltp: Number(row[4] ?? 0),
        changePct: Number(Number(row[5] ?? 0).toFixed(2)),
        volume: Number(row[6] ?? 0),
        timestamp: Date.now(),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Quote fetch failed' },
      { status: 200 },
    );
  }
}
