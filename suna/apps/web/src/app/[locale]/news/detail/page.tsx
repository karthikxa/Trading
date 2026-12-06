'use client';

import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Badge } from '@kortix-components/badge';
import { Button } from '@kortix-components/button';
import { Card } from '@kortix-components/card';
import { Separator } from '@kortix-components/separator';
import { Skeleton } from '@kortix-components/skeleton';
import { StockSymbolIcon } from '@/features/markets/StockSymbolIcon';
import { cn } from '@kortix/ui/lib/utils';

interface EventArticle {
  title: string;
  source: string;
  pubdate: string;
  url: string;
}

interface StockSnapshot {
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

function formatCompactCap(cap: number | null): string {
  if (!cap || !Number.isFinite(cap)) return '—';
  if (cap >= 1e12) return `₹${(cap / 1e12).toFixed(2)}T`;
  if (cap >= 1e7) return `₹${(cap / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr`;
  return `₹${cap.toLocaleString('en-IN')}`;
}

function formatPubDate(raw: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function NewsDetailPage() {
  const params = useSearchParams();
  const title = params.get('title') || 'Market Event';
  const date = params.get('date') || '';
  const importance = params.get('importance') || '';
  const previous = params.get('previous') || '-';
  const actual = params.get('actual') || '-';
  const unit = params.get('unit') || '';
  const symbol = params.get('symbol') || '';
  const sector = params.get('sector') || '';
  const initialSummary = params.get('summary') || '';
  const externalUrl = params.get('url') || '';

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(initialSummary);
  const [sourceUrl, setSourceUrl] = useState(externalUrl);
  const [stock, setStock] = useState<StockSnapshot | null>(null);
  const [articles, setArticles] = useState<EventArticle[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const qs = new URLSearchParams();
    qs.set('q', title);
    if (symbol) qs.set('symbol', symbol);
    fetch(`/api/news/event-details?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.summary) setSummary(data.summary);
        if (data.sourceUrl && !externalUrl) setSourceUrl(data.sourceUrl);
        if (data.stock) setStock(data.stock);
        if (Array.isArray(data.articles)) setArticles(data.articles);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [title, symbol, externalUrl]);

  const formattedDate = React.useMemo(() => {
    if (!date) return '—';
    const d = new Date(date);
    if (!Number.isNaN(d.getTime()) && date.includes('T')) {
      return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
    }
    return date;
  }, [date]);

  const isPositive = (stock?.changePct ?? 0) >= 0;

  return (
    <div className="min-h-screen bg-muted/20 text-foreground font-sans">
      {/* Top Kortix-style sticky bar */}
      <header className="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
            <button
              type="button"
              onClick={() => window.close()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              <span>Back to News</span>
            </button>
            <span className="hidden sm:inline text-border">/</span>
            <span className="hidden sm:inline font-medium text-foreground truncate max-w-[320px]">
              {symbol ? `${symbol} · Market Brief` : title}
            </span>
          </div>

          {sourceUrl && (
            <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 rounded-xl text-xs">
              <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
                <span>Open Original</span>
                <ExternalLink className="size-3.5" />
              </a>
            </Button>
          )}
        </div>
      </header>

      <main className="mx-auto flex max-w-4xl flex-col gap-5 px-4 py-7 sm:px-6 lg:py-9">
        {/* Hero Card */}
        <Card className="flex flex-col gap-4 rounded-2xl border-border/70 bg-card p-6 shadow-2xs">
          <div className="flex flex-wrap items-center gap-2">
            {symbol && (
              <div className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-muted/40 px-3 py-1 text-xs font-semibold">
                <StockSymbolIcon symbol={symbol} size="xs" />
                <span>{stock?.symbol || symbol}</span>
                {stock?.exchange && (
                  <span className="text-[10px] font-medium text-muted-foreground">
                    {stock.exchange}
                  </span>
                )}
              </div>
            )}
            {importance && (
              <Badge
                variant={
                  importance === 'High'
                    ? 'destructive'
                    : importance === 'Medium'
                      ? 'warning'
                      : 'success'
                }
                className="px-2.5 py-0.5 text-xs normal-case"
              >
                {importance} Impact
              </Badge>
            )}
            {(stock?.sector || sector) && (
              <Badge variant="secondary" className="px-2.5 py-0.5 text-xs font-medium">
                {stock?.sector || sector}
              </Badge>
            )}
            {date && (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground ml-auto">
                <Calendar className="size-3.5" />
                {formattedDate}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl leading-snug">
              {title}
            </h1>
            {stock?.name && stock.name !== symbol && (
              <p className="text-xs font-medium text-muted-foreground">
                {stock.name}
                {stock.industry ? ` · ${stock.industry}` : ''}
              </p>
            )}
          </div>

          {/* Metrics Grid: Stock Fundamentals or Economic Event Stats */}
          {symbol ? (
            <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-4">
              <div className="rounded-xl border border-border/60 bg-muted/25 px-3.5 py-2.5">
                <span className="text-[11px] font-medium text-muted-foreground">Last Price</span>
                <p className="mt-0.5 text-base font-semibold tabular-nums text-foreground">
                  {stock?.price != null ? `₹${stock.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/25 px-3.5 py-2.5">
                <span className="text-[11px] font-medium text-muted-foreground">Day Change</span>
                <p
                  className={cn(
                    'mt-0.5 inline-flex items-center gap-1 text-base font-semibold tabular-nums',
                    stock?.changePct == null
                      ? 'text-foreground'
                      : isPositive
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400',
                  )}
                >
                  {stock?.changePct != null ? (
                    <>
                      {isPositive ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
                      {isPositive ? '+' : ''}
                      {stock.changePct.toFixed(2)}%
                    </>
                  ) : (
                    '—'
                  )}
                </p>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/25 px-3.5 py-2.5">
                <span className="text-[11px] font-medium text-muted-foreground">Market Cap</span>
                <p className="mt-0.5 text-base font-semibold tabular-nums text-foreground">
                  {formatCompactCap(stock?.marketCap ?? null)}
                </p>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/25 px-3.5 py-2.5">
                <span className="text-[11px] font-medium text-muted-foreground">P/E Ratio</span>
                <p className="mt-0.5 text-base font-semibold tabular-nums text-foreground">
                  {stock?.pe != null ? stock.pe.toFixed(2) : '—'}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-4">
              <div className="rounded-xl border border-border/60 bg-muted/25 px-3.5 py-2.5">
                <span className="text-[11px] font-medium text-muted-foreground">Previous</span>
                <p className="mt-0.5 text-base font-semibold tabular-nums text-foreground">
                  {previous}
                  {unit ? ` ${unit}` : ''}
                </p>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/25 px-3.5 py-2.5">
                <span className="text-[11px] font-medium text-muted-foreground">Actual</span>
                <p className="mt-0.5 text-base font-semibold tabular-nums text-foreground">
                  {actual}
                  {actual !== '-' && unit ? ` ${unit}` : ''}
                </p>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/25 px-3.5 py-2.5">
                <span className="text-[11px] font-medium text-muted-foreground">Unit</span>
                <p className="mt-0.5 text-base font-semibold text-foreground">{unit || '—'}</p>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/25 px-3.5 py-2.5">
                <span className="text-[11px] font-medium text-muted-foreground">Release Date</span>
                <p className="mt-0.5 text-sm font-semibold text-foreground">{formattedDate}</p>
              </div>
            </div>
          )}
        </Card>

        {/* Overview & Market Details */}
        <Card className="flex flex-col gap-3 rounded-2xl border-border/70 bg-card p-6 shadow-2xs">
          <div className="flex items-center gap-2">
            <FileText className="size-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold text-foreground">Overview & Market Details</h2>
          </div>
          <Separator />
          {loading && !summary ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : (
            <p className="text-[14px] leading-relaxed text-muted-foreground whitespace-pre-line">
              {summary || `Live market tracking and release context for ${title}.`}
            </p>
          )}
        </Card>

        {/* Live Web Coverage */}
        <Card className="flex flex-col gap-3 rounded-2xl border-border/70 bg-card p-6 shadow-2xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold text-foreground">Live Web Coverage</h2>
            </div>
            <Badge variant="secondary" className="text-[11px] font-medium">
              {loading ? 'Fetching…' : `${articles.length} sources`}
            </Badge>
          </div>
          <Separator />
          {loading && articles.length === 0 ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </div>
          ) : articles.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No recent external headlines found for this topic.
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-border/50">
              {articles.map((art, i) => (
                <a
                  key={`${art.url}-${i}`}
                  href={art.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start justify-between gap-4 py-3.5 px-2.5 -mx-2.5 rounded-xl transition-colors hover:bg-muted/40"
                >
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <span className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">
                      {art.title.replace(/\s*-\s*[^-]+$/, '').trim()}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-foreground/80">
                        {art.source}
                      </span>
                      {art.pubdate && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3" />
                          {formatPubDate(art.pubdate)}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background text-muted-foreground group-hover:text-foreground group-hover:border-border transition-colors mt-0.5">
                    <ArrowUpRight className="size-3.5" />
                  </span>
                </a>
              ))}
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}
