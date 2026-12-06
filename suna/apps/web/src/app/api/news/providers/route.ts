import { NextRequest, NextResponse } from 'next/server';
import { fetchAggregatedProviderArticles } from '@/lib/news/providers';

export async function GET(req: NextRequest) {
  const raw = (req.nextUrl.searchParams.get('provider') || '').trim().toLowerCase();
  const requested = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const articles = await fetchAggregatedProviderArticles(requested);

  return NextResponse.json({
    providers: requested,
    count: articles.length,
    articles,
  });
}
