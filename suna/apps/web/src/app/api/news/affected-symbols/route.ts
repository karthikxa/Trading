import { NextRequest, NextResponse } from 'next/server';

export interface AffectedSymbolItem {
  symbol: string;
  name: string;
  sector: string;
  price: number | null;
  changePct: number | null;
  marketCap: number | null;
}

function getEventSectorFilter(event: string): {
  sectors?: string[];
  industries?: string[];
} {
  const e = event.toLowerCase();
  if (e.includes('coal')) {
    return { industries: ['Coal', 'Electric Utilities'] };
  }
  if (e.includes('cash reserve ratio') || e.includes('rbi policy rate') || e.includes('repo rate')) {
    return { industries: ['Major Banks', 'Regional Banks', 'Finance/Rental/Leasing'] };
  }
  if (e.includes('fx reserves') || e.includes('foreign exchange')) {
    return { industries: ['Information Technology Services'] };
  }
  if (e.includes('e-way bills') || e.includes('cargo traffic')) {
    return { industries: ['Trucking', 'Marine Shipping', 'Railroads'] };
  }
  if (e.includes('2w sales') || e.includes('passenger vehicle') || e.includes('tractor sales')) {
    return { industries: ['Motor Vehicles', 'Trucks/Construction/Farm Machinery', 'Auto Parts: OEM'] };
  }
  if (e.includes('mutual fund')) {
    return { industries: ['Investment Managers', 'Investment Banks/Brokers', 'Financial Conglomerates'] };
  }
  if (e.includes('life insurance') || e.includes('general insurance') || e.includes('insurance')) {
    return { industries: ['Life/Health Insurance', 'Property/Casualty Insurance', 'Multi-Line Insurance'] };
  }
  if (e.includes('tenders awarded') || e.includes('state government')) {
    return { industries: ['Engineering & Construction', 'Industrial Machinery', 'Aerospace & Defense'] };
  }
  if (e.includes('cpi') || e.includes('inflation')) {
    return { sectors: ['Consumer Non-Durables', 'Finance', 'Retail Trade'] };
  }
  if (e.includes('pmi') || e.includes('iip') || e.includes('gdp') || e.includes('industrial')) {
    return { sectors: ['Industrial Services', 'Producer Manufacturing', 'Finance'] };
  }
  return {};
}

export async function GET(req: NextRequest) {
  const event = (req.nextUrl.searchParams.get('event') || '').trim();
  if (!event) {
    return NextResponse.json({ totalCount: 0, symbols: [] });
  }

  const cfg = getEventSectorFilter(event);
  if (!cfg.industries?.length && !cfg.sectors?.length) {
    return NextResponse.json({ event, totalCount: 0, symbols: [] });
  }
  const filters: Array<Record<string, unknown>> = [
    { left: 'exchange', operation: 'equal', right: 'NSE' },
  ];
  if (cfg.industries?.length) {
    filters.push({ left: 'industry', operation: 'in_range', right: cfg.industries });
  } else if (cfg.sectors?.length) {
    filters.push({ left: 'sector', operation: 'in_range', right: cfg.sectors });
  }

  try {
    const res = await fetch('https://scanner.tradingview.com/india/scan', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0',
      },
      body: JSON.stringify({
        filter: filters,
        columns: ['name', 'description', 'industry', 'close', 'change', 'market_cap_basic'],
        sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' },
        range: [0, 25],
      }),
      next: { revalidate: 300 },
    });

    if (!res.ok) {
      return NextResponse.json({ totalCount: 0, symbols: [] });
    }

    const data = (await res.json()) as {
      totalCount?: number;
      data?: Array<{ d?: Array<unknown> }>;
    };

    const seen = new Set<string>();
    const symbols: AffectedSymbolItem[] = [];
    for (const row of data.data || []) {
      const d = row.d;
      if (!Array.isArray(d)) continue;
      const sym = String(d[0] || '').trim();
      if (!sym || seen.has(sym)) continue;
      seen.add(sym);
      symbols.push({
        symbol: sym,
        name: String(d[1] || sym),
        sector: String(d[2] || ''),
        price: typeof d[3] === 'number' ? d[3] : null,
        changePct: typeof d[4] === 'number' ? d[4] : null,
        marketCap: typeof d[5] === 'number' ? d[5] : null,
      });
    }

    return NextResponse.json({
      event,
      totalCount: symbols.length,
      tvTotalCount: typeof data.totalCount === 'number' ? data.totalCount : symbols.length,
      symbols,
    });
  } catch {
    return NextResponse.json({ totalCount: 0, symbols: [] });
  }
}
