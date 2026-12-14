export interface ProviderArticleItem {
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

export const PROVIDER_FEEDS: Record<string, { label: string; url: string; marketCap: string }> = {
  reuters: {
    label: 'Reuters',
    url: 'https://news.google.com/rss/search?q=when:24h+site:reuters.com&ceid=US:en&hl=en-US&gl=US',
    marketCap: 'Global',
  },
  marketwatch: {
    label: 'MarketWatch',
    url: 'https://feeds.marketwatch.com/marketwatch/topstories',
    marketCap: 'US',
  },
  'dow-jones': {
    label: 'Dow Jones Newswires',
    url: 'https://news.google.com/rss/search?q=when:24h+%22Dow+Jones+Newswires%22&ceid=US:en&hl=en-US&gl=US',
    marketCap: 'Global',
  },
  sharecast: {
    label: 'ShareCast',
    url: 'https://news.google.com/rss/search?q=site:sharecast.com+OR+%22ShareCast%22&ceid=GB:en&hl=en-GB&gl=GB',
    marketCap: 'UK',
  },
  'dpa-afx': {
    label: 'dpa-AFX',
    url: 'https://news.google.com/rss/search?q=%22dpa-AFX%22&ceid=DE:en&hl=en-US&gl=US',
    marketCap: 'EU',
  },
  businesswire: {
    label: 'BusinessWire',
    url: 'https://feed.businesswire.com/rss/home/?rss=G1QFDERJXkJeEFpRXEMGSQ5SVFJVGUVeEEdaVVBDFUkQUhFUUFlVEkQ=',
    marketCap: 'Global',
  },
  moneycontrol: {
    label: 'Moneycontrol',
    url: 'https://www.moneycontrol.com/rss/latestnews.xml',
    marketCap: 'India',
  },
  'cnbc-tv18': {
    label: 'CNBC TV18',
    url: 'https://news.google.com/rss/search?q=site:cnbctv18.com&hl=en-IN&gl=IN&ceid=IN:en',
    marketCap: 'India',
  },
  tradingview: {
    label: 'TradingView',
    url: 'https://news-mediator.tradingview.com/news-flow/v2/news?filter=lang%3Aen&client=screener',
    marketCap: 'Global',
  },
  'seeking-alpha': {
    label: 'Seeking Alpha',
    url: 'https://seekingalpha.com/feed.xml',
    marketCap: 'US',
  },
  nse: {
    label: 'NSE India',
    url: 'https://nsearchives.nseindia.com/content/RSS/Online_announcements.xml',
    marketCap: 'India',
  },
  bse: {
    label: 'BSE India',
    url: 'https://news.google.com/rss/search?q=site:bseindia.com+OR+%22BSE%22+corporate+announcement&hl=en-IN&gl=IN&ceid=IN:en',
    marketCap: 'India',
  },
  rbi: {
    label: 'RBI',
    url: 'https://rbi.org.in/pressreleases_rss.xml',
    marketCap: 'India Policy',
  },
  sebi: {
    label: 'SEBI',
    url: 'https://www.sebi.gov.in/sebirss.xml',
    marketCap: 'India Policy',
  },
  mospi: {
    label: 'MoSPI',
    url: 'https://news.google.com/rss/search?q=site:mospi.gov.in+OR+%22MoSPI%22+CPI+IIP+GDP&hl=en-IN&gl=IN&ceid=IN:en',
    marketCap: 'India Macro',
  },
  overview: {
    label: 'Overview',
    url: 'https://news.google.com/rss/search?q=stock+market+today+India+OR+global&hl=en-IN&gl=IN&ceid=IN:en',
    marketCap: 'Global',
  },
  'corporate-activity': {
    label: 'Corporate activity',
    url: 'https://news.google.com/rss/search?q=corporate+actions+dividend+merger+NSE+OR+BSE&hl=en-IN&gl=IN&ceid=IN:en',
    marketCap: 'India',
  },
  crypto: {
    label: 'Crypto',
    url: 'https://news-mediator.tradingview.com/news-flow/v2/news?filter=lang%3Aen&filter=market%3Acrypto&client=screener',
    marketCap: 'Crypto',
  },
  economics: {
    label: 'Economics',
    url: 'https://news.google.com/rss/search?q=RBI+OR+Fed+OR+inflation+OR+GDP+economy&hl=en-IN&gl=IN&ceid=IN:en',
    marketCap: 'Macro',
  },
};

export const CATEGORY_PROVIDER_MAP: Record<string, string[]> = {
  overview: ['nse', 'rbi', 'sebi', 'moneycontrol', 'cnbc-tv18', 'reuters', 'marketwatch', 'tradingview'],
  'corporate-activity': ['nse', 'bse', 'businesswire', 'dow-jones', 'sharecast', 'moneycontrol'],
  crypto: ['crypto', 'tradingview'],
  economics: ['rbi', 'sebi', 'mospi', 'economics', 'reuters', 'marketwatch', 'cnbc-tv18'],
  'latest-news': ['nse', 'rbi', 'sebi', 'moneycontrol', 'cnbc-tv18', 'reuters', 'tradingview'],
  stocks: ['nse', 'bse', 'moneycontrol', 'cnbc-tv18', 'tradingview', 'seeking-alpha'],
  'corporate-actions': ['nse', 'bse', 'businesswire', 'moneycontrol', 'cnbc-tv18'],
  earnings: ['nse', 'bse', 'seeking-alpha', 'businesswire', 'moneycontrol', 'cnbc-tv18'],
  'orders-deals': ['nse', 'bse', 'businesswire', 'reuters', 'moneycontrol', 'cnbc-tv18'],
  markets: ['nse', 'bse', 'rbi', 'reuters', 'marketwatch', 'moneycontrol', 'cnbc-tv18', 'tradingview'],
  global: ['reuters', 'marketwatch', 'dow-jones', 'sharecast', 'dpa-afx', 'seeking-alpha'],
  ipo: ['sebi', 'nse', 'bse', 'moneycontrol', 'cnbc-tv18'],
  'portfolio-news': ['nse', 'bse', 'moneycontrol', 'cnbc-tv18', 'tradingview'],
  'news-feeds': ['nse', 'rbi', 'sebi', 'mospi', 'reuters', 'moneycontrol', 'cnbc-tv18', 'tradingview'],
  'connect-the-dots': ['nse', 'rbi', 'sebi', 'reuters', 'seeking-alpha', 'moneycontrol'],
};

function decodeXml(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssXml(xml: string, providerId: string, label: string, marketCap: string): ProviderArticleItem[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) || xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  return items
    .slice(0, 30)
    .map((item, idx) => {
      const titleRaw = item.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
      const linkMatch =
        item.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] ||
        item.match(/<link[^>]+href="([^"]+)"/i)?.[1] ||
        '';
      const descRaw =
        item.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] ||
        item.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i)?.[1] ||
        '';
      const pubRaw =
        item.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ||
        item.match(/<published[^>]*>([\s\S]*?)<\/published>/i)?.[1] ||
        item.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i)?.[1] ||
        '';
      const sourceRaw = item.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] || '';

      const title = decodeXml(titleRaw).replace(/\s*-\s*[^-]+$/, '').trim() || decodeXml(titleRaw);
      const summary = decodeXml(descRaw) || title;
      const url = decodeXml(linkMatch);
      const parsedDate = pubRaw ? new Date(decodeXml(pubRaw)) : null;
      const pubdate =
        parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : decodeXml(pubRaw);

      return {
        id: `prov-${providerId}-${idx}`,
        title,
        summary,
        pubdate,
        category: label,
        subcategory: providerId,
        symbol: label,
        companyName: decodeXml(sourceRaw) || label,
        sector: decodeXml(sourceRaw) || label,
        marketCap,
        ltp: 0,
        changePct: 0,
        url,
      };
    })
    .filter((a) => Boolean(a.title));
}

export async function fetchProviderFeed(providerId: string): Promise<ProviderArticleItem[]> {
  const cfg = PROVIDER_FEEDS[providerId];
  if (!cfg) return [];

  try {
    const res = await fetch(cfg.url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json, application/xml, text/xml, application/rss+xml, */*',
      },
      next: { revalidate: 180 },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];

    if (cfg.url.includes('news-mediator.tradingview.com')) {
      const data = (await res.json()) as {
        items?: Array<{
          id?: string;
          title?: string;
          published?: number;
          storyPath?: string;
          provider?: { name?: string };
          relatedSymbols?: Array<{ symbol?: string }>;
        }>;
      };
      return (data.items || [])
        .slice(0, 30)
        .map((item, idx) => {
          const sym = (item.relatedSymbols?.[0]?.symbol || cfg.label).replace(
            /^(NSE|BSE|NASDAQ|NYSE|CRYPTO):/i,
            '',
          );
          return {
            id: `prov-${providerId}-${item.id || idx}`,
            title: String(item.title || '').trim(),
            summary: String(item.title || '').trim(),
            pubdate: item.published ? new Date(item.published * 1000).toISOString() : '',
            category: cfg.label,
            subcategory: providerId,
            symbol: sym,
            companyName: item.provider?.name || cfg.label,
            sector: item.provider?.name || cfg.label,
            marketCap: cfg.marketCap,
            ltp: 0,
            changePct: 0,
            url: item.storyPath ? `https://in.tradingview.com${item.storyPath}` : 'https://in.tradingview.com/news/',
          };
        })
        .filter((a) => Boolean(a.title));
    }

    const xml = await res.text();
    return parseRssXml(xml, providerId, cfg.label, cfg.marketCap);
  } catch {
    return [];
  }
}

export async function fetchAggregatedProviderArticles(keys: string[]): Promise<ProviderArticleItem[]> {
  const expanded = new Set<string>();
  for (const key of keys) {
    const mapped = CATEGORY_PROVIDER_MAP[key];
    if (mapped) {
      for (const m of mapped) expanded.add(m);
    } else if (PROVIDER_FEEDS[key]) {
      expanded.add(key);
    }
  }
  const list = Array.from(expanded).filter((id) => Boolean(PROVIDER_FEEDS[id]));
  if (list.length === 0) return [];

  const batches = await Promise.all(list.map((id) => fetchProviderFeed(id)));
  const seenTitles = new Set<string>();
  const merged: ProviderArticleItem[] = [];
  for (const batch of batches) {
    for (const item of batch) {
      const k = item.title.toLowerCase();
      if (seenTitles.has(k)) continue;
      seenTitles.add(k);
      merged.push(item);
    }
  }
  return merged.sort((a, b) => {
    const ta = Date.parse(a.pubdate || '') || 0;
    const tb = Date.parse(b.pubdate || '') || 0;
    return tb - ta;
  });
}
