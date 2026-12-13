import { NextRequest, NextResponse } from 'next/server';

const SERVER_CACHE = new Map<string, string | null>();
const MAX_SYMBOL_LOGO_CACHE = 200;

function setSymbolLogoCache(key: string, value: string | null) {
  if (SERVER_CACHE.size >= MAX_SYMBOL_LOGO_CACHE) {
    const oldest = SERVER_CACHE.keys().next().value;
    if (oldest !== undefined) SERVER_CACHE.delete(oldest);
  }
  SERVER_CACHE.set(key, value);
}

export async function GET(req: NextRequest) {
  const raw = (req.nextUrl.searchParams.get('symbol') || '').trim().toUpperCase();
  const clean = raw.replace(/^(NSE|BSE|NASDAQ|NYSE|AMEX|CRYPTO):/i, '').trim();
  if (!clean || clean.length > 40) {
    return NextResponse.json({ logoid: null });
  }

  if (SERVER_CACHE.has(clean)) {
    return NextResponse.json({ logoid: SERVER_CACHE.get(clean) ?? null });
  }

  try {
    const res = await fetch('https://scanner.tradingview.com/global/scan', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0',
      },
      body: JSON.stringify({
        filter: [
          {
            left: 'name,description',
            operation: 'match',
            right: clean,
          },
        ],
        columns: ['name', 'description', 'logoid'],
        sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' },
        range: [0, 8],
      }),
      next: { revalidate: 86400 },
    });

    if (!res.ok) {
      setSymbolLogoCache(clean, null);
      return NextResponse.json({ logoid: null });
    }

    const data = (await res.json()) as {
      data?: Array<{ d?: [string?, string?, string?] }>;
    };
    const rows = Array.isArray(data?.data) ? data.data : [];
    const exact =
      rows.find((r) => String(r.d?.[0] || '').toUpperCase() === clean && r.d?.[2]) ||
      rows.find((r) => Boolean(r.d?.[2]));
    const logoid = typeof exact?.d?.[2] === 'string' && exact.d[2].trim() ? exact.d[2].trim() : null;

    setSymbolLogoCache(clean, logoid);
    return NextResponse.json({ logoid });
  } catch {
    return NextResponse.json({ logoid: null });
  }
}
