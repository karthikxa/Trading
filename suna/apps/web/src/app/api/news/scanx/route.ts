import { NextRequest, NextResponse } from 'next/server';
import { fetchAggregatedProviderArticles } from '@/lib/news/providers';

export interface ScanxArticleItem {
  id: string;
  title: string;
  summary: string;
  pubdate: string;
  category: string;
  subcategory: string;
  symbol: string;
  companyName: string;
  sector: string;
  marketCap: string;
  ltp: number;
  changePct: number;
  url: string;
}

const ALLOWED_CATEGORIES = new Set([
  'latest-news',
  'stocks',
  'corporate-actions',
  'earnings',
  'orders-deals',
  'markets',
  'global',
  'ipo',
  'portfolio-news',
  'news-feeds',
  'connect-the-dots',
]);

function extractArticlesFromNgState(ngState: Record<string, unknown>, targetCategory: string): ScanxArticleItem[] {
  const seen = new Set<string>();
  const results: ScanxArticleItem[] = [];

  const pushArticle = (raw: Record<string, unknown>) => {
    const id = String(raw.id ?? raw.article_id ?? raw.slug ?? '');
    const title = String(raw.articletitle ?? raw.title ?? raw.headline ?? '').trim();
    if (!title || seen.has(id || title)) return;
    seen.add(id || title);

    const meta = (raw.metadata && typeof raw.metadata === 'object'
      ? (raw.metadata as Record<string, unknown>)
      : {}) as Record<string, unknown>;

    const symbol = String(
      meta.sm_symbol ?? raw.symbol ?? raw.sm_symbol ?? meta.nse_symbol ?? '',
    ).trim();
    const companyName = String(
      meta.cm_custom_symbol ?? meta.sm_symbol_name ?? raw.company_name ?? '',
    ).trim();
    const sector = String(meta.sector_name ?? raw.sector ?? '').trim();
    const marketCap = String(meta.marketcap ?? '').trim();
    const slug = String(raw.slug ?? '').trim();
    const cat = String(raw.category ?? 'stocks').trim();
    const subcat = String(raw.subcategory ?? targetCategory).trim();
    const summary = String(raw.summary ?? raw.description ?? '').replace(/\*\*/g, '').trim();
    const pubdate = String(raw.pubdate ?? raw.published_at ?? raw.created_at ?? '').trim();

    const url = slug
      ? `https://scanx.trade/stock-market-news/${subcat || cat}/${slug}-${id}`
      : `https://scanx.trade/stock-market-news/${targetCategory}`;

    results.push({
      id: id || `${results.length}`,
      title,
      summary,
      pubdate,
      category: cat,
      subcategory: subcat,
      symbol,
      companyName,
      sector,
      marketCap,
      ltp: Number(raw.Ltp ?? raw.ltp ?? 0) || 0,
      changePct: Number(raw.PPerchange ?? raw.change_pct ?? 0) || 0,
      url,
    });
  };

  const walk = (node: unknown, depth = 0) => {
    if (!node || depth > 8) return;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (item && typeof item === 'object' && ('articletitle' in item || 'headline' in item)) {
          pushArticle(item as Record<string, unknown>);
        } else {
          walk(item, depth + 1);
        }
      }
      return;
    }
    if (typeof node === 'object') {
      const obj = node as Record<string, unknown>;
      // Prioritize matching section when sections_data is present
      if (Array.isArray(obj.sections_data)) {
        const mappedSection =
          targetCategory === 'corporate-actions'
            ? 'corporate_action'
            : targetCategory === 'orders-deals'
              ? 'order&deals'
              : targetCategory;
        const exact = (obj.sections_data as Array<Record<string, unknown>>).find(
          (s) => s.section === mappedSection || s.section === targetCategory,
        );
        if (exact && Array.isArray(exact.articles)) {
          walk(exact.articles, depth + 1);
        }
        // Fallback: walk all sections if exact wasn't found or was empty
        if (results.length === 0) {
          walk(obj.sections_data, depth + 1);
        }
        return;
      }

      for (const k of Object.keys(obj)) {
        if (k.startsWith('animation-') || k === '__nghData__') continue;
        walk(obj[k], depth + 1);
      }
    }
  };

  walk(ngState);
  return results;
}

async function fetchCategoryArticles(category: string): Promise<ScanxArticleItem[]> {
  const res = await fetch(`https://scanx.trade/stock-market-news/${category}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      Accept: 'text/html,application/xhtml+xml',
    },
    next: { revalidate: 120 },
  });
  if (!res.ok) return [];

  const html = await res.text();
  const startTag = '<script id="ng-state" type="application/json">';
  const i = html.indexOf(startTag);
  if (i === -1) return [];
  const j = html.indexOf('</script>', i);
  if (j === -1) return [];

  const ngState = JSON.parse(html.slice(i + startTag.length, j)) as Record<string, unknown>;
  return extractArticlesFromNgState(ngState, category);
}

async function fetchTradingViewSymbolNews(symbolQuery: string): Promise<ScanxArticleItem[]> {
  const cleanSym = symbolQuery.trim().replace(/^NSE:/i, '').toUpperCase();
  if (!cleanSym || !/^[A-Z0-9._-]{1,24}$/.test(cleanSym)) return [];

  try {
    const tvUrl = `https://news-mediator.tradingview.com/news-flow/v2/news?filter=lang%3Aen&filter=symbol%3ANSE%3A${encodeURIComponent(cleanSym)}&client=screener`;
    const res = await fetch(tvUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json',
        Referer: `https://in.tradingview.com/news-flow/?symbol=NSE:${encodeURIComponent(cleanSym)}&market_country=in`,
      },
      next: { revalidate: 120 },
    });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      items?: Array<{
        id?: string;
        title?: string;
        published?: number;
        storyPath?: string;
        provider?: { name?: string; id?: string };
        relatedSymbols?: Array<{ symbol?: string; logoid?: string }>;
      }>;
    };

    const items = Array.isArray(data?.items) ? data.items : [];
    return items.slice(0, 40).map((item, idx) => {
      const firstRel = item.relatedSymbols?.find((s) => s.symbol?.toUpperCase().includes(cleanSym)) || item.relatedSymbols?.[0];
      const sym = (firstRel?.symbol || `NSE:${cleanSym}`).replace(/^NSE:/i, '');
      const publishedIso = item.published
        ? new Date(item.published * 1000).toISOString()
        : '';
      const providerName = item.provider?.name || 'TradingView';
      const url = item.storyPath
        ? `https://in.tradingview.com${item.storyPath}`
        : `https://in.tradingview.com/news-flow/?symbol=NSE:${encodeURIComponent(cleanSym)}&market_country=in`;

      return {
        id: `tv-${item.id || idx}`,
        title: String(item.title || '').trim(),
        summary: String(item.title || '').trim(),
        pubdate: publishedIso,
        category: 'TradingView',
        subcategory: 'news-flow',
        symbol: sym,
        companyName: sym,
        sector: providerName,
        marketCap: 'NSE',
        ltp: 0,
        changePct: 0,
        url,
      };
    }).filter((a) => Boolean(a.title));
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  const rawCategory = (req.nextUrl.searchParams.get('category') || 'latest-news').trim();
  const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : 'latest-news';
  const symbolFilter = (req.nextUrl.searchParams.get('symbol') || '').trim().toLowerCase();

  try {
    // When filtering by symbol, aggregate across all major ScanX categories + TradingView news-flow
    const categoriesToFetch = symbolFilter
      ? [
          'latest-news',
          'stocks',
          'corporate-actions',
          'earnings',
          'orders-deals',
          'markets',
          'global',
          'ipo',
        ]
      : [category];

    const [batches, tvArticles, providerArticles] = await Promise.all([
      Promise.all(categoriesToFetch.map((cat) => fetchCategoryArticles(cat))),
      symbolFilter ? fetchTradingViewSymbolNews(symbolFilter) : Promise.resolve([]),
      fetchAggregatedProviderArticles(
        symbolFilter
          ? ['reuters', 'marketwatch', 'dow-jones', 'sharecast', 'dpa-afx', 'businesswire', 'moneycontrol', 'cnbc-tv18', 'tradingview', 'seeking-alpha']
          : [category],
      ),
    ]);
    const seen = new Set<string>();
    const merged: ScanxArticleItem[] = [];
    for (const list of batches) {
      for (const item of list) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        merged.push(item);
      }
    }

    const escapedFilter = symbolFilter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const wordBoundaryRegex = symbolFilter ? new RegExp(`\\b${escapedFilter}\\b`, 'i') : null;

    const scanxFiltered = symbolFilter
      ? merged.filter(
          (a) =>
            a.symbol.toLowerCase() === symbolFilter ||
            Boolean(wordBoundaryRegex?.test(a.companyName)) ||
            Boolean(wordBoundaryRegex?.test(a.title)),
        )
      : merged;

    const tvExact = symbolFilter
      ? tvArticles.filter((tv) => tv.symbol.toLowerCase() === symbolFilter)
      : tvArticles;

    const providerFiltered = symbolFilter
      ? providerArticles.filter(
          (p) =>
            p.symbol.toLowerCase() === symbolFilter ||
            Boolean(wordBoundaryRegex?.test(p.title)) ||
            Boolean(wordBoundaryRegex?.test(p.summary)),
        )
      : providerArticles;

    const titleSeen = new Set<string>(scanxFiltered.map((a) => a.title.toLowerCase()));
    const combined = [...scanxFiltered];
    for (const item of [...tvExact, ...providerFiltered]) {
      const key = item.title.toLowerCase();
      if (titleSeen.has(key)) continue;
      titleSeen.add(key);
      combined.push(item);
    }

    combined.sort((a, b) => {
      const ta = Date.parse(a.pubdate || '') || 0;
      const tb = Date.parse(b.pubdate || '') || 0;
      return tb - ta;
    });

    return NextResponse.json({
      source: symbolFilter
        ? `scanx.trade + in.tradingview.com/news-flow/?symbol=NSE:${symbolFilter.toUpperCase()}&market_country=in`
        : `scanx.trade/stock-market-news/${category}`,
      category,
      count: combined.length,
      articles: combined,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch ScanX news', articles: [] },
      { status: 500 },
    );
  }
}
