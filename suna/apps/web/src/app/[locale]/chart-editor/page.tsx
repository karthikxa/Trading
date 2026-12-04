'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { OpenAlgoChartShell } from '@kortix-components/openalgo-chart-shell';
import {
  generateBars,
  lightTheme,
  type Bar,
  type ChartTheme,
  type DataFeed,
  type SymbolMatch,
} from 'openalgo-charts';
import { createWidget, type Widget } from 'openalgo-charts/widget';
import 'openalgo-charts/indicators';
import { getJournalTrades, getLocalTrades, saveJournalTrade } from '@/features/journal/storage';
import type { JournalTrade } from '@/features/journal/types';

const KORTIX_CHART_THEME: ChartTheme = {
  ...lightTheme,
  background: '#ffffff',
  grid: '#f4f4f5',
  axisText: '#71717a',
  axisLine: '#e4e4e7',
  paneSeparator: '#e4e4e7',
  crosshair: '#71717a',
  crosshairLabelBackground: '#09090b',
  axisFontSize: 11,
  upColor: '#09090b',
  downColor: '#787b86',
  wickUpColor: '#09090b',
  wickDownColor: '#09090b',
  lineColor: '#09090b',
  areaTopColor: 'rgba(9, 9, 11, 0.14)',
  areaBottomColor: 'rgba(9, 9, 11, 0.01)',
  lastPriceUp: '#09090b',
  lastPriceDown: '#787b86',
  lastPriceText: '#ffffff',
  buy: '#2962ff',
  sell: '#f23645',
};

function resolveDhanInstrument(exchangeSegment: string, symbol: string): string {
  const seg = (exchangeSegment || '').toUpperCase();
  if (seg.includes('FNO')) {
    return symbol.includes('NIFTY') || symbol.includes('SENSEX') ? 'OPTIDX' : 'OPTSTK';
  }
  if (seg.includes('IDX')) return 'INDEX';
  return 'EQUITY';
}

function formatIstDateTime(d: Date): string {
  const datePart = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const timePart = d.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return `${datePart} ${timePart}`;
}

function mapIntervalToDhan(interval: string): {
  mode: 'intraday' | 'daily';
  dhanInterval: string;
  stepSec: number;
  lookbackDays: number;
} {
  const norm = interval.toLowerCase();
  if (norm === '1m' || norm === '1') return { mode: 'intraday', dhanInterval: '1', stepSec: 60, lookbackDays: 7 };
  if (norm === '5m' || norm === '5') return { mode: 'intraday', dhanInterval: '5', stepSec: 300, lookbackDays: 14 };
  if (norm === '15m' || norm === '15') return { mode: 'intraday', dhanInterval: '15', stepSec: 900, lookbackDays: 30 };
  if (norm === '25m' || norm === '25') return { mode: 'intraday', dhanInterval: '25', stepSec: 1500, lookbackDays: 30 };
  if (norm === '1h' || norm === '60m' || norm === '60') return { mode: 'intraday', dhanInterval: '60', stepSec: 3600, lookbackDays: 45 };
  return { mode: 'daily', dhanInterval: 'D', stepSec: 86400, lookbackDays: 365 };
}

function parseTradeEpochSec(dateStr?: string, timeStr?: string): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const t = timeStr && /^\d{1,2}:\d{2}/.test(timeStr) ? timeStr.padStart(5, '0').slice(0, 5) : '09:15';
  const ms = Date.parse(`${dateStr}T${t}:00+05:30`);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

export default function OpenAlgoKortixChartPage() {
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId') || 'trading';
  const tradeId = searchParams.get('tradeId') || '';
  const slot = (searchParams.get('slot') || 'HTF').toUpperCase() as 'HTF' | 'MTF' | 'LTF';

  const [trade, setTrade] = useState<JournalTrade | null>(null);
  const [tradeLoaded, setTradeLoaded] = useState(!tradeId);
  const [savedNotice, setSavedNotice] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetRef = useRef<Widget | null>(null);
  const tradeRef = useRef<JournalTrade | null>(null);

  useEffect(() => {
    tradeRef.current = trade;
  }, [trade]);

  useEffect(() => {
    if (!tradeId) {
      setTradeLoaded(true);
      return;
    }
    let active = true;
    const pick = (list: JournalTrade[]) => {
      const found = list.find((t) => t.id === tradeId);
      if (found && active) {
        setTrade(found);
        setTradeLoaded(true);
      }
    };
    pick(getLocalTrades());
    void getJournalTrades(projectId).then((list) => {
      pick(list);
      if (active) setTradeLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [tradeId, projectId]);

  useEffect(() => {
    if (!tradeLoaded || !containerRef.current) return;

    const container = containerRef.current;
    container.innerHTML = '';

    const currentTrade = tradeRef.current;
    const initialSymbol = (currentTrade?.instrument || 'NIFTY').replace(/\.(NS|BO)$/i, '').toUpperCase();
    const initialExchange = currentTrade?.exchangeSegment?.includes('BSE') ? 'BSE' : 'NSE';
    const initialInterval = slot === 'LTF' ? '1m' : slot === 'MTF' ? '15m' : '1h';

    const feed: DataFeed = {
      async getBars(req) {
        const t = tradeRef.current;
        const { mode, dhanInterval, stepSec, lookbackDays } = mapIntervalToDhan(req.interval);
        const sym = (req.symbol || initialSymbol).toUpperCase();
        const anchorDate = t?.exitDate || t?.entryDate || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

        const toMs = req.to
          ? req.to * 1000
          : /^\d{4}-\d{2}-\d{2}$/.test(anchorDate)
            ? Math.min(Date.now(), Date.parse(`${anchorDate}T15:30:00+05:30`))
            : Date.now();
        const fromMs = req.from ? req.from * 1000 : toMs - lookbackDays * 86_400_000;

        if (t?.securityId && sym === initialSymbol) {
          try {
            const action = mode === 'intraday' ? 'intraday_charts' : 'historical_charts';
            const body =
              mode === 'intraday'
                ? {
                    symbol: sym,
                    securityId: String(t.securityId).replace(/\.0$/, ''),
                    exchangeSegment: t.exchangeSegment || 'NSE_EQ',
                    instrument: resolveDhanInstrument(t.exchangeSegment || 'NSE_EQ', sym),
                    interval: dhanInterval,
                    oi: false,
                    fromDate: formatIstDateTime(new Date(fromMs)),
                    toDate: formatIstDateTime(new Date(toMs)),
                  }
                : {
                    symbol: sym,
                    securityId: String(t.securityId).replace(/\.0$/, ''),
                    exchangeSegment: t.exchangeSegment || 'NSE_EQ',
                    instrument: resolveDhanInstrument(t.exchangeSegment || 'NSE_EQ', sym),
                    expiryCode: 0,
                    oi: false,
                    fromDate: new Date(fromMs).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
                    toDate: new Date(toMs).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
                  };

            const res = await fetch(`/api/dhan?action=${action}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            });

            if (res.ok) {
              const json = await res.json().catch(() => null);
              const d = json?.data;
              if (d && Array.isArray(d.close) && Array.isArray(d.open)) {
                const seen = new Set<number>();
                const bars: Bar[] = [];
                const len = Math.min(d.open.length, d.high.length, d.low.length, d.close.length);
                for (let i = 0; i < len; i++) {
                  const rawTs = Number(d.timestamp?.[i] || 0);
                  const sec = rawTs > 1e12 ? Math.floor(rawTs / 1000) : Math.floor(rawTs);
                  if (!sec || seen.has(sec)) continue;
                  seen.add(sec);
                  bars.push({
                    time: sec as Bar['time'],
                    open: Number(d.open[i]),
                    high: Number(d.high[i]),
                    low: Number(d.low[i]),
                    close: Number(d.close[i]),
                    volume: Number(d.volume?.[i] || 0),
                  });
                }
                bars.sort((a, b) => Number(a.time) - Number(b.time));
                if (bars.length > 0) return bars;
              }
            }
          } catch {}
        }

        const endSec = Math.floor(toMs / 1000);
        const count = 240;
        const startSec = endSec - count * stepSec;
        const raw = generateBars(startSec, count, stepSec);
        const anchorPrice = t?.entryPrice && t.entryPrice > 0 ? t.entryPrice : 100;
        const lastClose = raw[raw.length - 1]?.close || 100;
        const scale = anchorPrice / Math.max(1, lastClose);
        return raw.map((b) => ({
          ...b,
          open: Number((b.open * scale).toFixed(2)),
          high: Number((b.high * scale).toFixed(2)),
          low: Number((b.low * scale).toFixed(2)),
          close: Number((b.close * scale).toFixed(2)),
        }));
      },

      async searchSymbols(request) {
        try {
          const res = await fetch(`/api/tradingview/search?q=${encodeURIComponent(request.query || '')}`, {
            signal: request.signal,
          });
          if (!res.ok) return [];
          const json = await res.json().catch(() => null);
          const list = Array.isArray(json?.symbols) ? json.symbols : Array.isArray(json) ? json : [];
          return list.slice(0, 20).map((item: any): SymbolMatch => ({
            symbol: String(item.symbol || item.ticker || '').replace(/^NSE:|^BSE:/i, ''),
            exchange: String(item.exchange || 'NSE'),
            name: String(item.description || item.name || item.symbol || ''),
            assetClass: String(item.type || 'stock'),
          }));
        } catch {
          return [];
        }
      },
    };

    const widget = createWidget(container, {
      feed,
      symbol: initialSymbol,
      exchange: initialExchange,
      interval: initialInterval,
      theme: KORTIX_CHART_THEME,
      branding: false,
      timezone: 'Asia/Kolkata',
      topbar: true,
      rail: true,
      panels: true,
      bottombar: true,
      statusline: true,
      drawingToolbar: true,
      fullscreen: true,
      persist: 'kortix-openalgo-widget-v3',
      intervals: ['1m', '5m', '15m', '25m', '1h', '1d'],
    });

    widgetRef.current = widget;

    const attachTradeOverlays = () => {
      const t = tradeRef.current;
      const series = widget.series as any;
      if (!series) return;

      try {
        if (typeof series.applyOptions === 'function') {
          series.applyOptions({
            upColor: '#09090b',
            downColor: '#787b86',
            borderUpColor: '#09090b',
            borderDownColor: '#09090b',
            wickUpColor: '#09090b',
            wickDownColor: '#09090b',
          });
        }
      } catch {}

      if (!t) return;

      const entrySec = parseTradeEpochSec(t.entryDate, t.entryTime);
      const exitSec = parseTradeEpochSec(t.exitDate || t.entryDate, t.exitTime);
      const isBuy = t.direction === 'Buy';

      try {
        const markers: any[] = [];
        if (entrySec) {
          markers.push({
            time: entrySec,
            position: isBuy ? 'belowBar' : 'aboveBar',
            shape: isBuy ? 'arrowUp' : 'arrowDown',
            color: isBuy ? '#2962ff' : '#f23645',
            text: `IN ₹${t.entryPrice.toFixed(2)}`,
          });
        }
        if (exitSec && !t.isOpen && t.exitPrice > 0) {
          markers.push({
            time: exitSec,
            position: isBuy ? 'aboveBar' : 'belowBar',
            shape: isBuy ? 'arrowDown' : 'arrowUp',
            color: isBuy ? '#f23645' : '#2962ff',
            text: `OUT ₹${t.exitPrice.toFixed(2)}`,
          });
        }
        if (markers.length > 0 && typeof series.setMarkers === 'function') {
          series.setMarkers(markers);
        }
        if (t.entryPrice > 0 && typeof series.createPriceLine === 'function') {
          series.createPriceLine({
            price: t.entryPrice,
            color: isBuy ? '#2962ff' : '#f23645',
            lineWidth: 1,
            lineStyle: 2,
            title: `IN ₹${t.entryPrice.toFixed(2)}`,
          });
        }
        if (!t.isOpen && t.exitPrice > 0 && typeof series.createPriceLine === 'function') {
          series.createPriceLine({
            price: t.exitPrice,
            color: isBuy ? '#f23645' : '#2962ff',
            lineWidth: 1,
            lineStyle: 2,
            title: `OUT ₹${t.exitPrice.toFixed(2)}`,
          });
        }
      } catch {}
    };

    const timer = window.setTimeout(attachTradeOverlays, 900);

    return () => {
      window.clearTimeout(timer);
      try {
        widget.destroy();
      } catch {}
      widgetRef.current = null;
    };
  }, [tradeLoaded, slot]);

  const handleDownload = () => {
    const chart = widgetRef.current?.chart as any;
    if (!chart || typeof chart.takeScreenshot !== 'function') return;
    const canvas: HTMLCanvasElement = chart.takeScreenshot();
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${trade?.instrument || 'chart'}_${slot}.png`;
    a.click();
  };

  const handleSaveToTrade = async () => {
    const chart = widgetRef.current?.chart as any;
    if (!chart || !trade || typeof chart.takeScreenshot !== 'function') return;
    const canvas: HTMLCanvasElement = chart.takeScreenshot();
    const url = canvas.toDataURL('image/webp', 0.94);
    const field = slot === 'MTF' ? 'chartMtf' : slot === 'LTF' ? 'chartLtf' : 'chartHtf';
    const updated = { ...trade, [field]: url };
    setTrade(updated);
    await saveJournalTrade(updated, projectId);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <OpenAlgoChartShell
      title={trade ? `${trade.instrument} · ${trade.entryDate}` : 'Chart'}
      slotLabel={slot}
      canSave={Boolean(trade)}
      savedNotice={savedNotice}
      onBack={() => window.close()}
      onDownload={handleDownload}
      onSave={handleSaveToTrade}
      containerRef={containerRef}
    />
  );
}
