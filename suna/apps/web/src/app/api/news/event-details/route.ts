import { NextRequest, NextResponse } from 'next/server';
import { fetchAggregatedProviderArticles } from '@/lib/news/providers';

export interface EventDetailArticle {
  title: string;
  source: string;
  pubdate: string;
  url: string;
}

export interface StockSnapshot {
  symbol: string;
  name: string;
  exchange: string;
  sector: string;
  industry: string;
  price: number | null;
  changePct: number | null;
  marketCap: number | null;
  pe: number | null;
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

async function fetchWikipediaSummary(query: string): Promise<{ summary: string; url: string } | null> {
  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query,
    )}&format=json&utf8=1&srlimit=3`;
    const searchRes = await fetch(searchUrl, {
      headers: { 'User-Agent': 'KortixTrading/1.0' },
      next: { revalidate: 3600 },
    });
    if (!searchRes.ok) return null;
    const searchData = (await searchRes.json()) as {
      query?: { search?: Array<{ title?: string }> };
    };
    const candidates = searchData?.query?.search || [];
    const topTitle = candidates.find(
      (c) => c.title && c.title.toLowerCase() !== 'india' && c.title.toLowerCase() !== 'economy of india',
    )?.title;
    if (!topTitle) return null;

    // Ensure at least one significant word from query overlaps with Wikipedia title
    const qWords = query
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 2 && w !== 'company' && w !== 'economics');
    const titleLower = topTitle.toLowerCase();
    if (qWords.length > 0 && !qWords.some((w) => titleLower.includes(w))) {
      return null;
    }

    const sumRes = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle.replace(/\s+/g, '_'))}`,
      {
        headers: { 'User-Agent': 'KortixTrading/1.0' },
        next: { revalidate: 3600 },
      },
    );
    if (!sumRes.ok) return null;
    const sumData = (await sumRes.json()) as {
      extract?: string;
      content_urls?: { desktop?: { page?: string } };
    };
    if (!sumData?.extract) return null;
    return {
      summary: sumData.extract,
      url: sumData.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(topTitle)}`,
    };
  } catch {
    return null;
  }
}

async function fetchDuckDuckGoSummary(query: string): Promise<{ summary: string; url: string } | null> {
  try {
    const res = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
      {
        headers: { 'User-Agent': 'KortixTrading/1.0' },
        next: { revalidate: 3600 },
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      AbstractText?: string;
      AbstractURL?: string;
      RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
    };
    const text = data.AbstractText?.trim() || data.RelatedTopics?.[0]?.Text?.trim() || '';
    if (!text) return null;
    return {
      summary: text,
      url: data.AbstractURL || data.RelatedTopics?.[0]?.FirstURL || '',
    };
  } catch {
    return null;
  }
}

async function fetchGoogleNewsRss(query: string): Promise<EventDetailArticle[]> {
  try {
    const providerSites =
      '(site:reuters.com OR site:marketwatch.com OR site:moneycontrol.com OR site:cnbctv18.com OR site:tradingview.com OR site:seekingalpha.com OR site:businesswire.com OR site:sharecast.com)';
    const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
      `${query} ${providerSites}`,
    )}&hl=en-IN&gl=IN&ceid=IN:en`;
    const res = await fetch(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      next: { revalidate: 600 },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    return items.slice(0, 8).map((item) => {
      const titleMatch = item.match(/<title>([\s\S]*?)<\/title>/);
      const linkMatch = item.match(/<link>([\s\S]*?)<\/link>/);
      const pubMatch = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
      const sourceMatch = item.match(/<source[^>]*>([\s\S]*?)<\/source>/);
      return {
        title: decodeXmlEntities(titleMatch?.[1] || ''),
        url: decodeXmlEntities(linkMatch?.[1] || ''),
        pubdate: decodeXmlEntities(pubMatch?.[1] || ''),
        source: decodeXmlEntities(sourceMatch?.[1] || 'Google News'),
      };
    }).filter((a) => Boolean(a.title && a.url));
  } catch {
    return [];
  }
}

async function fetchStockSnapshot(symbol: string): Promise<StockSnapshot | null> {
  const clean = symbol.trim().replace(/^(NSE|BSE|NASDAQ|NYSE|AMEX):/i, '').toUpperCase();
  if (!clean) return null;
  const cols = [
    'name',
    'description',
    'exchange',
    'sector',
    'industry',
    'close',
    'change',
    'market_cap_basic',
    'price_earnings_ttm',
  ];
  const queryScanner = async (market: 'india' | 'global') => {
    const res = await fetch(`https://scanner.tradingview.com/${market}/scan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0',
      },
      body: JSON.stringify({
        filter: [{ left: 'name', operation: 'equal', right: clean }],
        columns: cols,
        sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' },
        range: [0, 5],
      }),
      next: { revalidate: 120 },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: Array<{ d?: Array<unknown> }> };
    return Array.isArray(data?.data) ? data.data : [];
  };

  try {
    const [indiaRows, globalRows] = await Promise.all([queryScanner('india'), queryScanner('global')]);
    const rows = indiaRows.length > 0 ? indiaRows : globalRows;
    const match =
      rows.find((r) => String(r.d?.[0] || '').toUpperCase() === clean && String(r.d?.[2] || '').toUpperCase() === 'NSE') ||
      rows.find((r) => String(r.d?.[0] || '').toUpperCase() === clean) ||
      rows[0];
    if (!match?.d) return null;
    const d = match.d;
    return {
      symbol: String(d[0] || clean),
      name: String(d[1] || clean),
      exchange: String(d[2] || 'NSE'),
      sector: String(d[3] || ''),
      industry: String(d[4] || ''),
      price: typeof d[5] === 'number' ? d[5] : null,
      changePct: typeof d[6] === 'number' ? d[6] : null,
      marketCap: typeof d[7] === 'number' ? d[7] : null,
      pe: typeof d[8] === 'number' ? d[8] : null,
    };
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || '').trim();
  const symbol = (req.nextUrl.searchParams.get('symbol') || '').trim();
  const query = q || symbol;
  if (!query) {
    return NextResponse.json({ summary: '', sourceUrl: '', stock: null, articles: [] });
  }

  const [wiki, ddg, news, stock, providerBatch] = await Promise.all([
    symbol ? fetchWikipediaSummary(`${symbol} bank OR company`) : Promise.resolve(null),
    symbol ? fetchDuckDuckGoSummary(`${symbol} stock`) : Promise.resolve(null),
    fetchGoogleNewsRss(symbol ? `${symbol} ${q !== symbol ? q : 'stock'}` : query),
    symbol ? fetchStockSnapshot(symbol) : Promise.resolve(null),
    fetchAggregatedProviderArticles([
      'reuters',
      'marketwatch',
      'dow-jones',
      'sharecast',
      'dpa-afx',
      'businesswire',
      'moneycontrol',
      'cnbc-tv18',
      'tradingview',
      'seeking-alpha',
    ]),
  ]);

  const queryWords = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);
  const matchingProviderArticles: EventDetailArticle[] = providerBatch
    .filter((p) => {
      const hay = `${p.title} ${p.summary}`.toLowerCase();
      return symbol
        ? hay.includes(symbol.toLowerCase()) || p.symbol.toLowerCase() === symbol.toLowerCase()
        : queryWords.some((w) => hay.includes(w));
    })
    .slice(0, 6)
    .map((p) => ({
      title: p.title,
      source: p.sector || p.category,
      pubdate: p.pubdate,
      url: p.url,
    }));

  const seenUrls = new Set<string>();
  const combinedArticles: EventDetailArticle[] = [];
  for (const a of [...matchingProviderArticles, ...news]) {
    if (!a.title || seenUrls.has(a.title.toLowerCase())) continue;
    seenUrls.add(a.title.toLowerCase());
    combinedArticles.push(a);
  }

  const rawNewsSummary =
    combinedArticles.length > 0
      ? combinedArticles
          .slice(0, 3)
          .map((n) => n.title.replace(/\s*-\s*[^-]+$/, '').trim())
          .join('. ') + '.'
      : '';

  const summary =
    (symbol ? ddg?.summary || wiki?.summary || rawNewsSummary : rawNewsSummary || ddg?.summary || wiki?.summary) || '';

  const sourceUrl =
    (symbol
      ? ddg?.url || wiki?.url || combinedArticles[0]?.url
      : combinedArticles[0]?.url || ddg?.url || wiki?.url) || '';

  return NextResponse.json({
    query,
    summary,
    sourceUrl,
    stock,
    articles: combinedArticles.slice(0, 10),
  });
}
