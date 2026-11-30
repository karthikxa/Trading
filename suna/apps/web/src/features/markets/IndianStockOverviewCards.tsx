'use client';

import React, { useEffect, useState } from 'react';
import { Card } from '@kortix-components/card';
import { Badge } from '@kortix-components/badge';
import StockSymbolIcon from './StockSymbolIcon';
import { getLocalTrades } from '../journal/storage';

interface StoryItem {
  id: string;
  title: string;
  source: string;
  time: string;
  sentiment: 'positive' | 'negative' | 'neutral';
}

interface DhanCandle {
  close: number;
  ts: number;
}

async function loadDhanCandles(securityId: string, exchangeSegment: string, instrument: string): Promise<DhanCandle[]> {
  const to = new Date();
  const from = new Date(to.getTime() - 365 * 24 * 60 * 60 * 1000);
  const format = (date: Date) => {
    const day = date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const time = date.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });
    return `${day} ${time}`;
  };
  const response = await fetch('/api/dhan?action=intraday_charts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      securityId,
      exchangeSegment,
      instrument,
      interval: '60',
      oi: false,
      fromDate: format(from),
      toDate: format(to),
    }),
  }).catch(() => null);
  const data = response?.ok ? await response.json().catch(() => null) : null;
  const source = data?.data;
  if (!source?.close || !Array.isArray(source.close)) return [];
  return source.close.map((close: unknown, index: number) => ({
    close: Number(close),
    ts: Number(source.timestamp?.[index] || 0) * (Number(source.timestamp?.[index] || 0) > 1e12 ? 1 : 1000),
  })).filter((c: DhanCandle) => Number.isFinite(c.close) && c.close > 0);
}

export function DhanTopStoriesCard({ symbol = 'NIFTY' }: { symbol?: string }) {
  const clean = symbol.includes(':') ? symbol.split(':')[1] : symbol;
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      try {
        const [ordersRes, posRes] = await Promise.all([
          fetch('/api/dhan?action=orders').then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch('/api/dhan?action=positions').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (!mounted) return;

        const items: StoryItem[] = [];
        const orders = Array.isArray(ordersRes?.data) ? ordersRes.data : [];
        const positions = Array.isArray(posRes?.data) ? posRes.data : [];

        for (const p of positions.slice(0, 3)) {
          const sym = p.tradingSymbol || p.customSymbol || clean;
          const pnl = Number(p.unrealizedProfit ?? p.realizedProfit ?? 0);
          items.push({
            id: `pos-${sym}-${p.securityId || Math.random()}`,
            title: `${sym} active position · Net Qty ${p.netQty ?? 0} @ ₹${Number(p.avgPrice || p.costPrice || 0).toFixed(2)}`,
            source: 'Dhan Live Position',
            time: 'Live',
            sentiment: pnl >= 0 ? 'positive' : 'negative',
          });
        }

        for (const o of orders.slice(0, 4)) {
          const sym = o.tradingSymbol || o.customSymbol || clean;
          items.push({
            id: `ord-${o.orderId || Math.random()}`,
            title: `${o.transactionType || 'ORDER'} ${sym} · ${o.orderStatus || 'UPDATED'} (${o.quantity || 0} qty @ ₹${Number(o.price || o.tradedPrice || 0).toFixed(2)})`,
            source: 'Dhan Order Wire',
            time: String(o.exchangeTime || '').slice(11, 16) || 'Today',
            sentiment: o.orderStatus === 'TRADED' ? 'positive' : o.orderStatus === 'REJECTED' ? 'negative' : 'neutral',
          });
        }

        if (items.length === 0) {
          let localTrades = getLocalTrades().slice(0, 5);
          if (localTrades.length === 0) {
            const sbRes = await fetch('/api/journal/supabase').then((r) => (r.ok ? r.json() : null)).catch(() => null);
            if (Array.isArray(sbRes?.trades)) {
              localTrades = sbRes.trades.slice(0, 5);
            }
          }
          for (const t of localTrades) {
            items.push({
              id: `tr-${t.id}`,
              title: `${t.instrument} ${String(t.direction || 'Buy').toUpperCase()} execution · Entry ₹${Number(t.entryPrice || 0).toFixed(2)} → Exit ₹${Number(t.exitPrice || 0).toFixed(2)}`,
              source: t.planName || 'DhanHQ Execution',
              time: `${t.entryDate || ''} ${t.entryTime || ''}`.trim() || 'Recent',
              sentiment: Number(t.pnl || 0) >= 0 ? 'positive' : 'negative',
            });
          }
        }

        if (items.length === 0) {
          items.push(
            {
              id: 'nse-1',
              title: `${clean} NSE/BSE liquidity & orderflow watch active on DhanHQ gateway`,
              source: 'NSE Market Feed',
              time: 'Today',
              sentiment: 'neutral',
            },
            {
              id: 'nse-2',
              title: 'Connect DhanHQ in Connectors to stream live order executions, holdings & intraday candles',
              source: 'DhanHQ Desk',
              time: 'Live',
              sentiment: 'neutral',
            },
          );
        }

        setStories(items);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [clean]);

  return (
    <Card className="rounded-xl border border-border/70 bg-card shadow-2xs overflow-hidden flex flex-col h-full font-sans">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-border/60">
        <div className="flex items-center gap-2.5">
          <StockSymbolIcon symbol={clean} size="sm" className="shrink-0" />
          <h2 className="text-sm font-semibold text-foreground tracking-tight">
            {clean} Dhan Market Activity
          </h2>
        </div>
        <Badge variant="secondary" className="text-[11px] font-sans rounded-md">
          Dhan Activity
        </Badge>
      </div>

      <div className="p-4 flex-1 flex flex-col gap-2.5 overflow-y-auto max-h-[520px]">
        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-muted/40 animate-pulse" />
            ))}
          </div>
        ) : (
          stories.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-border/60 bg-muted/20 px-3.5 py-2.5 flex flex-col gap-1 hover:bg-muted/35 transition-colors"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="font-medium">{s.source}</span>
                <span className="font-sans tabular-nums">{s.time}</span>
              </div>
              <p className="text-xs font-medium text-foreground leading-snug">
                {s.title}
              </p>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}

export function DhanIndianStockInsights({ symbol = 'RELIANCE' }: { symbol?: string }) {
  const clean = symbol.includes(':') ? symbol.split(':')[1] : symbol;
  const [holdingInfo, setHoldingInfo] = useState<any>(null);
  const [monthlyPerf, setMonthlyPerf] = useState<{ month: string; pnl: number }[]>([]);
  const [stockSeries, setStockSeries] = useState<DhanCandle[]>([]);
  const [benchmarkSeries, setBenchmarkSeries] = useState<DhanCandle[]>([]);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [holdingsRes, positionsRes] = await Promise.all([
          fetch('/api/dhan?action=holdings').then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch('/api/dhan?action=positions').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (!mounted) return;
        const list = [
          ...(Array.isArray(holdingsRes?.data) ? holdingsRes.data : []),
          ...(Array.isArray(positionsRes?.data) ? positionsRes.data : []),
        ];
        const match = list.find(
          (h: any) =>
            String(h.tradingSymbol || '').toUpperCase() === clean.toUpperCase() ||
            String(h.customSymbol || '').toUpperCase().includes(clean.toUpperCase()),
        );
        setHoldingInfo(match || list[0] || null);

        const securityId = String(match?.securityId || '').replace(/\.0$/, '');
        if (securityId) {
          const segment = match?.exchangeSegment || 'NSE_EQ';
          const [stock, benchmark] = await Promise.all([
            loadDhanCandles(securityId, segment, segment.includes('IDX') ? 'INDEX' : 'EQUITY'),
            // Dhan's NSE index security id for NIFTY 50 is 13.
            loadDhanCandles('13', 'NSE_IDX', 'INDEX'),
          ]);
          if (mounted) {
            setStockSeries(stock);
            setBenchmarkSeries(benchmark);
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const monthMap = new Map<string, { first: number; last: number }>();
            for (const candle of stock) {
              const month = months[new Date(candle.ts).getMonth()];
              const previous = monthMap.get(month);
              monthMap.set(month, { first: previous?.first ?? candle.close, last: candle.close });
            }
            setMonthlyPerf(months.map((month) => {
              const value = monthMap.get(month);
              return { month, pnl: value ? Number((((value.last - value.first) / value.first) * 100).toFixed(2)) : 0 };
            }));
          }
        }
      } catch {}

    }
    load();
    return () => {
      mounted = false;
    };
  }, [clean]);

  const maxAbs = Math.max(1, ...monthlyPerf.map((m) => Math.abs(m.pnl)));
  const chartPath = (series: DhanCandle[]) => {
    const points = series.slice(-60);
    if (points.length < 2) return '';
    const base = points[0].close || 1;
    return points.map((point, index) => {
      const x = 10 + (index / (points.length - 1)) * 300;
      const y = 104 - (((point.close / base) - 0.9) / 0.2) * 84;
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${Math.max(8, Math.min(112, y)).toFixed(1)}`;
    }).join(' ');
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* Dhan Symbol Profile */}
      <Card className="rounded-xl border border-border/70 bg-card p-5 shadow-2xs flex flex-col gap-4 font-sans">
        <div className="flex items-center justify-between border-b border-border/60 pb-3">
          <div className="inline-flex items-center gap-2 rounded-full bg-muted/60 px-3 py-1">
            <StockSymbolIcon symbol={clean} size="xs" className="shrink-0" />
            <span className="text-xs font-semibold text-foreground">{clean}</span>
          </div>
          <span className="text-sm font-semibold text-foreground">Profile</span>
        </div>

        <div className="divide-y divide-border/50 text-xs">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">Exchange / Segment</span>
            <span className="font-medium text-foreground">{holdingInfo?.exchange || 'NSE_EQ'}</span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">Security ID</span>
            <span className="font-sans tabular-nums font-medium text-foreground">
              {holdingInfo?.securityId || '—'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">ISIN</span>
            <span className="font-sans tabular-nums font-medium text-foreground">
              {holdingInfo?.isin || 'NSE Listed Equity'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">Avg Cost / LTP</span>
            <span className="font-sans tabular-nums font-medium text-foreground">
              {holdingInfo?.avgCostPrice
                ? `₹${Number(holdingInfo.avgCostPrice).toFixed(2)} / ₹${Number(holdingInfo.lastTradedPrice || holdingInfo.avgCostPrice).toFixed(2)}`
                : 'Live via DhanHQ'}
            </span>
          </div>
        </div>
      </Card>

      {/* Dhan Comparison (Symbol vs NIFTY 50) */}
      <Card className="rounded-xl border border-border/70 bg-card p-5 shadow-2xs flex flex-col gap-4 font-sans">
        <div className="flex items-center justify-between border-b border-border/60 pb-3">
          <div className="flex items-center gap-2">
            <StockSymbolIcon symbol={clean} size="xs" className="shrink-0" />
            <span className="text-sm font-semibold text-foreground">{clean} vs NIFTY 50</span>
          </div>
          <Badge variant="secondary" className="text-[11px] font-sans rounded-md">
            Comparison
          </Badge>
        </div>

        <div className="w-full h-36 flex items-center justify-center">
          <svg viewBox="0 0 320 120" className="w-full h-full">
            <line x1="8" x2="312" y1="60" y2="60" stroke="currentColor" strokeOpacity="0.14" strokeDasharray="3 3" />
            <path
              d={chartPath(stockSeries)}
              fill="none"
              stroke="#2563eb"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d={chartPath(benchmarkSeries)}
              fill="none"
              stroke="currentColor"
              className="text-muted-foreground"
              strokeOpacity="0.55"
              strokeWidth="1.8"
              strokeDasharray="4 3"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-blue-600" />
            {clean} (Dhan)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-muted-foreground/60" />
            NIFTY 50 (Dhan)
          </span>
        </div>
      </Card>

      {/* Dhan Seasonality / Monthly Returns */}
      <Card className="rounded-xl border border-border/70 bg-card p-5 shadow-2xs flex flex-col gap-4 font-sans">
        <div className="flex items-center justify-between border-b border-border/60 pb-3">
          <div className="flex items-center gap-2">
            <StockSymbolIcon symbol={clean} size="xs" className="shrink-0" />
            <span className="text-sm font-semibold text-foreground">Seasonality &amp; Monthly Returns</span>
          </div>
          <Badge variant="secondary" className="text-[11px] font-sans rounded-md">
            Dhan Historical Candles
          </Badge>
        </div>

        <div className="flex items-end justify-between gap-1.5 h-36 px-1 border-b border-border/60 pb-1">
          {monthlyPerf.map((m) => {
            const pct = m.pnl !== 0 ? Math.max(14, Math.round((Math.abs(m.pnl) / maxAbs) * 100)) : 8;
            return (
              <div key={m.month} className="flex-1 flex flex-col items-center gap-1 h-full justify-end" title={`${m.month}: ${m.pnl.toFixed(2)}%`}>
                <div
                  style={{ height: `${pct}%` }}
                  className={`w-full rounded-t-sm ${
                    m.pnl > 0
                      ? 'bg-emerald-500/85'
                      : m.pnl < 0
                        ? 'bg-rose-500/85'
                        : 'bg-muted/70'
                  }`}
                />
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between gap-1.5 px-1 text-[10px] font-sans text-muted-foreground">
          {monthlyPerf.map((m) => (
            <span key={m.month} className="flex-1 text-center">
              {m.month}
            </span>
          ))}
        </div>
      </Card>
    </div>
  );
}
