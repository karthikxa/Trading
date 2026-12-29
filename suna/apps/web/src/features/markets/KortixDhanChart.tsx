'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Calendar,
  ChevronDown,
  ExternalLink,
  Layers,
  Pause,
  Play,
  Plus,
  RotateCcw,
  StepForward,
  X,
} from 'lucide-react';
import { Button } from '@kortix-components/button';
import { ButtonGroup } from '@kortix-components/button-group';
import { Badge } from '@kortix-components/badge';
import { Card } from '@kortix-components/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@kortix-components/dialog';
import { Input } from '@kortix-components/input';
import { Popover, PopoverContent, PopoverTrigger } from '@kortix-components/popover';
import { Separator } from '@kortix-components/separator';
import {
  createChart,
  lightTheme,
  type Bar,
  type Chart,
  type ChartTheme,
  type SeriesApi,
} from 'openalgo-charts';
import {
  DrawingController,
  drawingToolIcon,
  getDrawingTool,
  iconSvg,
  registerBuiltinDrawingTools,
} from 'openalgo-charts/draw';
import { BUILTIN_INDICATORS, registerBuiltinIndicators } from 'openalgo-charts/indicators';
import {
  TvAlertIcon,
  TvBrushIcon,
  TvCandlesIcon,
  TvCompareIcon,
  TvCrosshairIcon,
  TvEmojiIcon,
  TvFibRetracementIcon,
  TvHideDrawingsIcon,
  TvIndicatorsIcon,
  TvLockIcon,
  TvMagnetIcon,
  TvMeasureIcon,
  TvPatternsIcon,
  TvPositionIcon,
  TvRangeIcon,
  TvRedoIcon,
  TvReplayIcon,
  TvStayInDrawingIcon,
  TvTextIcon,
  TvTrashIcon,
  TvTrendLineIcon,
  TvUndoIcon,
  TvZoomInIcon,
} from '@/features/journal/TradingViewToolIcons';
import { TradingPairIcon } from '@/features/journal/TradingPairIcon';
import { dhanMarketFeed } from './dhanMarketFeedWs';

registerBuiltinDrawingTools();
registerBuiltinIndicators();

const KORTIX_CHART_THEME: ChartTheme = {
  ...lightTheme,
  background: '#ffffff',
  grid: '#f0f3fa',
  gridStyle: 'dotted',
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

const INTERVALS = [
  { code: '1m', label: '1m' },
  { code: '5m', label: '5m' },
  { code: '15m', label: '15m' },
  { code: '25m', label: '25m' },
  { code: '1h', label: '1h' },
  { code: '1d', label: 'D' },
] as const;

const RANGE_PRESETS = [
  { label: '1D', bars: 24 },
  { label: '5D', bars: 60 },
  { label: '1M', bars: 120 },
  { label: '3M', bars: 180 },
  { label: '6M', bars: 220 },
  { label: 'YTD', bars: 220 },
  { label: '1Y', bars: 240 },
  { label: '5Y', bars: 9999 },
  { label: 'All', bars: 9999 },
] as const;

const DEFAULT_WATCHLIST = [
  { symbol: 'NIFTY', name: 'Nifty 50 Index', exchange: 'NSE', securityId: '13', segment: 'IDX_I' },
  { symbol: 'BANKNIFTY', name: 'Nifty Bank Index', exchange: 'NSE', securityId: '25', segment: 'IDX_I' },
  { symbol: 'RELIANCE', name: 'Reliance Industries Ltd', exchange: 'NSE', securityId: '2885', segment: 'NSE_EQ' },
  { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd', exchange: 'NSE', securityId: '1333', segment: 'NSE_EQ' },
  { symbol: 'TCS', name: 'Tata Consultancy Services', exchange: 'NSE', securityId: '11536', segment: 'NSE_EQ' },
  { symbol: 'INFY', name: 'Infosys Ltd', exchange: 'NSE', securityId: '1594', segment: 'NSE_EQ' },
  { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd', exchange: 'NSE', securityId: '4963', segment: 'NSE_EQ' },
  { symbol: 'SBIN', name: 'State Bank of India', exchange: 'NSE', securityId: '3045', segment: 'NSE_EQ' },
  { symbol: 'CENTRALBK', name: 'Central Bank of India', exchange: 'NSE', securityId: '14894', segment: 'NSE_EQ' },
];

type ToolFlyoutItem = { head: string } | { tool: string; label?: string; shortcut?: string };

const DRAWING_PRIMARY_TOOLS: {
  id: string | null;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  flyout?: ToolFlyoutItem[];
}[] = [
  { id: null, label: 'Crosshair', icon: TvCrosshairIcon },
  {
    id: 'trend-line',
    label: 'Trend Line',
    icon: TvTrendLineIcon,
    flyout: [
      { head: 'LINES' },
      { tool: 'trend-line', label: 'Trendline', shortcut: 'Alt + T' },
      { tool: 'ray', label: 'Ray' },
      { tool: 'info-line', label: 'Info line' },
      { tool: 'extended-line', label: 'Extended line' },
      { tool: 'trend-angle', label: 'Trend angle' },
      { tool: 'horizontal-line', label: 'Horizontal line', shortcut: 'Alt + H' },
      { tool: 'horizontal-ray', label: 'Horizontal ray', shortcut: 'Alt + J' },
      { tool: 'vertical-line', label: 'Vertical line', shortcut: 'Alt + V' },
      { tool: 'cross-line', label: 'Crossline', shortcut: 'Alt + C' },
      { head: 'CHANNELS' },
      { tool: 'parallel-channel', label: 'Parallel channel' },
      { tool: 'regression-channel', label: 'Regression trend' },
      { tool: 'flat-top-bottom', label: 'Flat top/bottom' },
      { tool: 'disjoint-channel', label: 'Disjoint channel' },
      { head: 'PITCHFORKS' },
      { tool: 'pitchfork', label: 'Pitchfork' },
      { tool: 'schiff-pitchfork', label: 'Schiff pitchfork' },
      { tool: 'modified-schiff-pitchfork', label: 'Modified Schiff pitchfork' },
      { tool: 'inside-pitchfork', label: 'Inside pitchfork' },
    ],
  },
  {
    id: 'fib-retracement',
    label: 'Fib Retracement',
    icon: TvFibRetracementIcon,
    flyout: [
      { head: 'FIBONACCI' },
      { tool: 'fib-retracement', shortcut: 'Alt + F' },
      { tool: 'fib-extension' },
      { tool: 'fib-time-zone' },
      { tool: 'fib-fan' },
      { tool: 'fib-extension-two-point' },
      { tool: 'fib-speed-resistance-fan' },
      { tool: 'trend-fib-time' },
      { tool: 'fib-circles' },
      { tool: 'fib-speed-resistance-arcs' },
      { tool: 'fib-wedge' },
      { tool: 'fib-spiral' },
      { head: 'GANN' },
      { tool: 'gann-fan' },
      { tool: 'gann-box' },
      { tool: 'gann-square' },
    ],
  },
  {
    id: 'xabcd-pattern',
    label: 'XABCD Pattern',
    icon: TvPatternsIcon,
    flyout: [
      { head: 'PATTERNS' },
      { tool: 'xabcd-pattern' },
      { tool: 'abcd-pattern' },
      { tool: 'head-shoulders' },
      { head: 'ELLIOTT WAVES' },
      { tool: 'elliott-impulse' },
      { tool: 'elliott-correction' },
      { tool: 'elliott-triangle' },
      { tool: 'elliott-double-combo' },
      { tool: 'elliott-triple-combo' },
      { head: 'HARMONIC PATTERNS' },
      { tool: 'gartley' },
      { tool: 'bat' },
      { tool: 'butterfly' },
      { tool: 'crab' },
      { tool: 'shark' },
      { tool: 'cypher' },
    ],
  },
  {
    id: 'long-position',
    label: 'Long Position',
    icon: TvPositionIcon,
    flyout: [
      { head: 'FORECASTING' },
      { tool: 'long-position' },
      { tool: 'short-position' },
      { tool: 'forecast' },
      { head: 'VOLUME STUDIES' },
      { tool: 'anchored-vwap' },
      { tool: 'fixed-range-volume-profile' },
    ],
  },
  {
    id: 'brush',
    label: 'Brush & Shapes',
    icon: TvBrushIcon,
    flyout: [
      { head: 'BRUSHES' },
      { tool: 'brush' },
      { tool: 'highlighter' },
      { head: 'SHAPES' },
      { tool: 'rectangle' },
      { tool: 'rotated-rectangle' },
      { tool: 'ellipse' },
      { tool: 'circle' },
      { tool: 'triangle' },
      { head: 'PATHS' },
      { tool: 'path' },
      { tool: 'polyline' },
      { tool: 'arc' },
      { tool: 'curve' },
      { tool: 'double-curve' },
    ],
  },
  {
    id: 'text',
    label: 'Text & Notes',
    icon: TvTextIcon,
    flyout: [
      { head: 'TEXT & NOTES' },
      { tool: 'text' },
      { tool: 'note' },
      { tool: 'callout' },
      { tool: 'balloon' },
      { tool: 'comment' },
      { tool: 'price-note' },
      { tool: 'table' },
    ],
  },
  {
    id: 'flag-mark',
    label: 'Arrows & Marks',
    icon: TvEmojiIcon,
    flyout: [
      { head: 'ARROWS' },
      { tool: 'arrow-up' },
      { tool: 'arrow-down' },
      { tool: 'arrow-left' },
      { tool: 'arrow-right' },
      { head: 'MARKS' },
      { tool: 'flag-mark' },
      { tool: 'icon-stamp' },
      { tool: 'price-label' },
      { tool: 'signpost' },
    ],
  },
];

const DRAWING_UTILITY_TOOLS: {
  id: string | null;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  flyout?: ToolFlyoutItem[];
}[] = [
  {
    id: 'date-range',
    label: 'Date & Price Range',
    icon: TvRangeIcon,
    flyout: [
      { head: 'RANGES' },
      { tool: 'date-range' },
      { tool: 'price-range' },
    ],
  },
  { id: 'measure', label: 'Measure', icon: TvMeasureIcon },
];

type RightTab = 'watchlist' | 'data' | 'objects' | null;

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

function mapIntervalToDhan(interval: string) {
  const norm = interval.toLowerCase();
  if (norm === '1m') return { mode: 'intraday' as const, dhanInterval: '1', stepSec: 60, lookbackDays: 7 };
  if (norm === '5m') return { mode: 'intraday' as const, dhanInterval: '5', stepSec: 300, lookbackDays: 14 };
  if (norm === '15m') return { mode: 'intraday' as const, dhanInterval: '15', stepSec: 900, lookbackDays: 30 };
  if (norm === '25m') return { mode: 'intraday' as const, dhanInterval: '25', stepSec: 1500, lookbackDays: 30 };
  if (norm === '1h') return { mode: 'intraday' as const, dhanInterval: '60', stepSec: 3600, lookbackDays: 45 };
  return { mode: 'daily' as const, dhanInterval: 'D', stepSec: 86400, lookbackDays: 365 };
}

async function fetchDhanChartBars(symbol: string, exchange: string, interval: string): Promise<Bar[]> {
  const { mode, dhanInterval, lookbackDays } = mapIntervalToDhan(interval);
  const now = new Date();
  const from = new Date(now.getTime() - lookbackDays * 86_400_000);
  const wl = DEFAULT_WATCHLIST.find((w) => w.symbol === symbol);
  const body = mode === 'intraday'
    ? {
        symbol,
        securityId: wl?.securityId,
        exchangeSegment: wl?.segment || (exchange === 'BSE' ? 'BSE_EQ' : 'NSE_EQ'),
        instrument: wl?.segment === 'IDX_I' ? 'INDEX' : 'EQUITY',
        interval: dhanInterval,
        oi: false,
        fromDate: formatIstDateTime(from),
        toDate: formatIstDateTime(now),
      }
    : {
        symbol,
        securityId: wl?.securityId,
        exchangeSegment: wl?.segment || (exchange === 'BSE' ? 'BSE_EQ' : 'NSE_EQ'),
        instrument: wl?.segment === 'IDX_I' ? 'INDEX' : 'EQUITY',
        expiryCode: 0,
        oi: false,
        fromDate: from.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
        toDate: now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
      };
  const res = await fetch(`/api/dhan?action=${mode === 'intraday' ? 'intraday_charts' : 'historical_charts'}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Dhan chart request failed (${res.status})`);
  const json = await res.json().catch(() => null);
  const data = json?.data;
  if (!data || !Array.isArray(data.open) || !Array.isArray(data.high) || !Array.isArray(data.low) || !Array.isArray(data.close)) {
    throw new Error('Dhan returned no candle arrays');
  }
  const bars: Bar[] = [];
  const seen = new Set<number>();
  const len = Math.min(data.open.length, data.high.length, data.low.length, data.close.length);
  for (let i = 0; i < len; i += 1) {
    const rawTs = Number(data.timestamp?.[i] || 0);
    const sec = rawTs > 1e12 ? Math.floor(rawTs / 1000) : Math.floor(rawTs);
    const values = [data.open[i], data.high[i], data.low[i], data.close[i]].map(Number);
    if (!sec || seen.has(sec) || values.some((value) => !Number.isFinite(value))) continue;
    seen.add(sec);
    bars.push({ time: sec as Bar['time'], open: values[0], high: values[1], low: values[2], close: values[3], volume: Number(data.volume?.[i] || 0) });
  }
  return bars.sort((a, b) => Number(a.time) - Number(b.time));
}

function fmtTimeIst(sec: number): string {
  return new Date(sec * 1000).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export default function KortixDhanChart({
  initialSymbol = 'RELIANCE',
  onSymbolChange,
}: {
  initialSymbol?: string;
  onSymbolChange?: (sym: string) => void;
}) {
  const cleanInitial = initialSymbol.replace(/^(NSE|BSE|NASDAQ|NYSE):/i, '').toUpperCase() || 'RELIANCE';
  const [symbol, setSymbol] = useState(cleanInitial);
  const [symbolFullName, setSymbolFullName] = useState('');
  const [exchange, setExchange] = useState('NSE');
  const [interval, setIntervalCode] = useState<string>('1h');
  const [chartType, setChartType] = useState<'candlestick' | 'line' | 'area'>('candlestick');

  const [allBars, setAllBars] = useState<Bar[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hoveredBar, setHoveredBar] = useState<Bar | null>(null);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [magnet, setMagnet] = useState(false);
  const [stayInDrawing, setStayInDrawing] = useState(true);
  const [locked, setLocked] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [openFlyout, setOpenFlyout] = useState<string | null>(null);
  const [selectedSlotTools, setSelectedSlotTools] = useState<Record<string, string>>({});
  const [rightTab, setRightTab] = useState<RightTab>('watchlist');

  const [indicatorModalOpen, setIndicatorModalOpen] = useState(false);
  const [indicatorQuery, setIndicatorQuery] = useState('');
  const [activeIndicators, setActiveIndicators] = useState<{ id: string; name: string; handle: any }[]>([]);
  const [alertPrice, setAlertPrice] = useState('');
  const [alerts, setAlerts] = useState<{ id: string; price: number }[]>([]);

  const [symbolSearchOpen, setSymbolSearchOpen] = useState(false);
  const [symbolQuery, setSymbolQuery] = useState('');
  const [symbolResults, setSymbolResults] = useState<{ symbol: string; exchange: string; name: string }[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareSymbol, setCompareSymbol] = useState<string | null>(null);

  const [replayMode, setReplayMode] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [clockIst, setClockIst] = useState('');
  const [browserStreamUrl, setBrowserStreamUrl] = useState<string>(() => {
    const envUrl = process.env.NEXT_PUBLIC_DHAN_BROWSER_URL || '';
    if (typeof window === 'undefined') return envUrl;
    return localStorage.getItem('kortix_dhan_browser_url') || envUrl;
  });
  const [browserDraftUrl, setBrowserDraftUrl] = useState<string>('');
  const [useBrowserIframe, setUseBrowserIframe] = useState(false);
  const [tvWebhookUrl, setTvWebhookUrl] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem('kortix_dhan_tv_webhook_url') || '';
  });
  const [webhookQty, setWebhookQty] = useState<string>('1');
  const [webhookProduct, setWebhookProduct] = useState<'I' | 'C'>('I');
  const [webhookCustomJson, setWebhookCustomJson] = useState<string>('');
  const [webhookSending, setWebhookSending] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);
  const [streamMode, setStreamMode] = useState<'ws' | 'quote' | 'idle'>('idle');
  const [symbolDeals, setSymbolDeals] = useState<Array<{
    id: string;
    dealDate: string;
    executionWindow: string;
    dealType: string;
    symbol: string;
    buyerName: string;
    action: 'Buy' | 'Sell';
    quantity: number;
    tradedPrice: number;
    dealValueCr: number;
  }>>([]);

  const chartHostRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<Chart | null>(null);
  const seriesRef = useRef<SeriesApi | null>(null);
  const latestBarRef = useRef<Bar | null>(null);
  const compareSeriesRef = useRef<SeriesApi | null>(null);
  const drawRef = useRef<DrawingController | null>(null);

  useEffect(() => {
    const tick = () => {
      setClockIst(
        new Date().toLocaleTimeString('en-GB', {
          timeZone: 'Asia/Kolkata',
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      );
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    const loadBars = async () => {
      let loaded: Bar[] = [];

      try {
        loaded = await fetchDhanChartBars(symbol, exchange, interval);
      } catch (error) {
        if (!active) return;
        setLoadError(error instanceof Error ? error.message : 'Unable to load Dhan candles');
      }

      if (!active) return;
      if (loaded.length === 0) {
        setAllBars([]);
        setLoadError('Dhan returned no candles for this symbol and timeframe.');
        return;
      }
      setLoadError(null);
      setAllBars(loaded);
      setReplayIndex(loaded.length);
      setReplayMode(false);
      setReplayPlaying(false);
    };
    void loadBars();
    return () => {
      active = false;
    };
  }, [symbol, exchange, interval]);

  useEffect(() => {
    const host = chartHostRef.current;
    if (!host) return;
    host.innerHTML = '';

    const chart = createChart(host, {
      theme: KORTIX_CHART_THEME,
      timezone: 'Asia/Kolkata',
      branding: false,
    });
    chartRef.current = chart;

    const series = chart.addSeries(chartType) as any;
    seriesRef.current = series;
    if (typeof series.applyOptions === 'function') {
      series.applyOptions({
        upColor: '#09090b',
        downColor: '#787b86',
        borderUpColor: '#09090b',
        borderDownColor: '#09090b',
        wickUpColor: '#09090b',
        wickDownColor: '#09090b',
        lineColor: '#09090b',
      });
    }

    const draw = new DrawingController(chart as any, { stayInDrawingMode: true });
    drawRef.current = draw;

    const offCrosshair = chart.on('crosshairMove', (ev: any) => {
      if (ev?.bar) setHoveredBar(ev.bar);
    });
    const offTool = (chart as any).on('draw:tool', (ev: any) => {
      setActiveTool(ev?.tool ?? null);
    });

    return () => {
      try {
        offCrosshair?.();
        offTool?.();
        draw.destroy();
        chart.destroy();
      } catch {}
      chartRef.current = null;
      seriesRef.current = null;
      compareSeriesRef.current = null;
      drawRef.current = null;
    };
  }, [chartType]);

  useEffect(() => {
    let active = true;
    fetch(`/api/tradingview/search?q=${encodeURIComponent(symbol)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active) return;
        const list = Array.isArray(json?.symbols) ? json.symbols : Array.isArray(json) ? json : [];
        const match = list.find(
          (item: any) =>
            String(item.symbol || item.ticker || '').replace(/^NSE:|^BSE:/i, '').toUpperCase() === symbol.toUpperCase(),
        );
        setSymbolFullName(match?.description || match?.name ? String(match.description || match.name) : '');
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [symbol]);

  useEffect(() => {
    const cleanSym = symbol.replace(/^(NSE|BSE):/i, '').trim().toUpperCase();
    if (!cleanSym) {
      setSymbolDeals([]);
      return;
    }
    let active = true;
    fetch(`/api/markets/institutional-deals?action=all&symbol=${encodeURIComponent(cleanSym)}`, {
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !Array.isArray(json?.items)) return;
        const matched = json.items.filter(
          (d: { symbol?: string; symbolMapped?: boolean }) =>
            d.symbolMapped !== false && String(d.symbol || '').toUpperCase() === cleanSym,
        );
        setSymbolDeals(matched);
      })
      .catch(() => {
        if (active) setSymbolDeals([]);
      });
    return () => {
      active = false;
    };
  }, [symbol]);

  useEffect(() => {
    const series = seriesRef.current as any;
    const chart = chartRef.current;
    if (!series || !chart || allBars.length === 0) return;

    const visible = replayMode ? allBars.slice(0, Math.max(2, replayIndex)) : allBars;
    series.setData(visible);
    if (typeof series.setMarkers === 'function') {
      if (symbolDeals.length > 0) {
        const markers = symbolDeals
          .map((deal) => {
            const dateOnly = String(deal.dealDate || '').trim();
            const timeOnly = String(deal.executionWindow || '').match(/\b([01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b/)?.[0] || '15:30:00';
            const dealDate = /^\d{4}-\d{2}-\d{2}$/.test(dateOnly)
              ? dateOnly
              : dateOnly.replace(/^(\d{2})[/-](\d{2})[/-](\d{4})$/, '$3-$2-$1');
            const dealSec = Date.parse(`${dealDate}T${timeOnly}+05:30`) / 1000;
            if (!Number.isFinite(dealSec)) return null;
            const targetBar = visible.reduce<Bar | null>((best, bar) => {
              if (!best) return bar;
              return Math.abs(Number(bar.time) - dealSec) < Math.abs(Number(best.time) - dealSec) ? bar : best;
            }, null);
            if (!targetBar) return null;
            const isBuy = deal.action === 'Buy';
            return {
              time: targetBar.time,
              position: isBuy ? 'belowBar' : 'aboveBar',
              color: isBuy ? '#16a34a' : '#dc2626',
              shape: isBuy ? 'arrowUp' : 'arrowDown',
              text: `${isBuy ? 'B' : 'S'} ₹${deal.dealValueCr}Cr`,
            };
          })
          .filter(Boolean)
          .reduce((groups: any[], marker: any) => {
            const existing = groups.find((item) => item.time === marker.time && item.position === marker.position);
            if (existing) {
              existing.text = `${existing.text} · ${marker.text}`;
              return groups;
            }
            groups.push(marker);
            return groups;
          }, [])
          .sort((a: any, b: any) => Number(a.time) - Number(b.time));
        try {
          series.setMarkers(markers);
        } catch {}
      } else {
        try {
          series.setMarkers([]);
        } catch {}
      }
    }
    latestBarRef.current = visible[visible.length - 1] || null;
    setHoveredBar(latestBarRef.current);
    if (!replayMode) chart.fitContent();
  }, [allBars, replayMode, replayIndex, chartType, symbolDeals]);

  // Live Dhan WebSocket + 3s Live Quote fallback stream for all NSE/BSE symbols
  useEffect(() => {
    if (replayMode || allBars.length === 0) {
      setStreamMode('idle');
      return;
    }

    const cleanSym = symbol.replace(/^(NSE|BSE|MCX|NFO):/i, '').trim().toUpperCase();
    const wl = DEFAULT_WATCHLIST.find((w) => w.symbol === cleanSym);
    const stepSec = mapIntervalToDhan(interval).stepSec;
    let active = true;
    let wsTickReceived = false;

    const applyLiveTick = (ltp: number, tickMs: number, volume?: number) => {
      const series = seriesRef.current as any;
      if (!series || !ltp || !Number.isFinite(ltp)) return;
      const last = latestBarRef.current;
      const tickSec = Math.floor(tickMs / 1000);
      const bucketSec = Math.floor(tickSec / stepSec) * stepSec;
      if (last && bucketSec <= Number(last.time)) {
        const updated: Bar = {
          ...last,
          high: Math.max(last.high, ltp),
          low: Math.min(last.low, ltp),
          close: ltp,
        };
        latestBarRef.current = updated;
        series.update?.(updated);
        setHoveredBar(updated);
      } else {
        const nextBar: Bar = {
          time: bucketSec as Bar['time'],
          open: ltp,
          high: ltp,
          low: ltp,
          close: ltp,
          volume: volume || 0,
        };
        latestBarRef.current = nextBar;
        series.update?.(nextBar);
        setHoveredBar(nextBar);
      }
    };

    let unsub: (() => void) | undefined;
    if (wl?.securityId) {
      const secIdNum = Number(wl.securityId);
      void dhanMarketFeed.connect().then((ok) => {
        if (!ok || !active) return;
        setStreamMode('ws');
        dhanMarketFeed.subscribe([{ ExchangeSegment: wl.segment, SecurityId: wl.securityId }]);
      });
      unsub = dhanMarketFeed.onTick(secIdNum, (tick) => {
        if (!active || !tick?.ltp) return;
        wsTickReceived = true;
        setStreamMode('ws');
        applyLiveTick(tick.ltp, tick.ltt ? tick.ltt * 1000 : Date.now(), tick.volume);
      });
    }

    const pollQuote = async () => {
      if (!active || wsTickReceived) return;
      try {
        const res = await fetch(
          `/api/markets/live-quote?symbol=${encodeURIComponent(cleanSym)}&exchange=${encodeURIComponent(exchange)}`,
          { cache: 'no-store' },
        );
        if (!res.ok || !active || wsTickReceived) return;
        const q = (await res.json()) as { ok?: boolean; ltp?: number; volume?: number; timestamp?: number };
        if (q?.ok && q.ltp && q.ltp > 0) {
          setStreamMode('quote');
          applyLiveTick(q.ltp, q.timestamp || Date.now(), q.volume);
        }
      } catch {}
    };

    void pollQuote();
    const quoteTimer = window.setInterval(() => {
      void pollQuote();
    }, 3000);

    return () => {
      active = false;
      window.clearInterval(quoteTimer);
      unsub?.();
    };
  }, [symbol, exchange, interval, replayMode, allBars]);

  useEffect(() => {
    if (!replayMode || !replayPlaying) return;
    const timer = window.setInterval(() => {
      setReplayIndex((idx) => {
        if (idx >= allBars.length) {
          setReplayPlaying(false);
          return idx;
        }
        return idx + 1;
      });
    }, 350);
    return () => window.clearInterval(timer);
  }, [replayMode, replayPlaying, allBars.length]);

  useEffect(() => {
    if (!symbolSearchOpen && !compareOpen) return;
    const ctrl = new AbortController();
    fetch(`/api/tradingview/search?q=${encodeURIComponent(symbolQuery || symbol)}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        const list = Array.isArray(json?.symbols) ? json.symbols : Array.isArray(json) ? json : [];
        setSymbolResults(
          list.slice(0, 15).map((item: any) => ({
            symbol: String(item.symbol || item.ticker || '').replace(/^NSE:|^BSE:/i, ''),
            exchange: String(item.exchange || 'NSE'),
            name: String(item.description || item.name || item.symbol || ''),
          })),
        );
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [symbolSearchOpen, compareOpen, symbolQuery, symbol]);

  const indicatorCatalog = useMemo(() => {
    const entries = Object.values(BUILTIN_INDICATORS || {}) as any[];
    const q = indicatorQuery.trim().toLowerCase();
    return entries
      .filter((ind) => ind?.id && (!q || String(ind.name || ind.id).toLowerCase().includes(q)))
      .slice(0, 60);
  }, [indicatorQuery]);

  const selectSymbol = (sym: string, ex = 'NSE', fullName = '') => {
    const clean = sym.replace(/^(NSE|BSE|NASDAQ|NYSE):/i, '').toUpperCase();
    setSymbol(clean);
    setExchange(ex);
    if (fullName) setSymbolFullName(fullName);
    onSymbolChange?.(`${ex}:${clean}`);
  };

  const handleAddIndicator = useCallback((ind: any) => {
    const chart = chartRef.current as any;
    if (!chart || typeof chart.addIndicator !== 'function') return;
    try {
      const handle = chart.addIndicator(ind.id);
      setActiveIndicators((prev) => [...prev, { id: ind.id, name: ind.name || ind.id, handle }]);
      setIndicatorModalOpen(false);
    } catch {}
  }, []);

  const handleRemoveIndicator = useCallback((idx: number) => {
    setActiveIndicators((prev) => {
      const target = prev[idx];
      try {
        target?.handle?.remove?.();
      } catch {}
      return prev.filter((_, i) => i !== idx);
    });
  }, []);

  const handleToggleCompare = async (sym: string) => {
    const chart = chartRef.current as any;
    if (!chart) return;
    if (compareSeriesRef.current) {
      try {
        chart.removeSeries?.(compareSeriesRef.current);
      } catch {}
      compareSeriesRef.current = null;
    }
    if (compareSymbol === sym || allBars.length === 0) {
      setCompareSymbol(null);
      setCompareOpen(false);
      return;
    }
    try {
      const compBars = await fetchDhanChartBars(sym, exchange, interval);
      if (compBars.length === 0) return;
      const base = compBars[0].close;
      const line = chart.addSeries('line', { color: '#2962ff', lineWidth: 1.5 }) as any;
      if (!line || typeof line.setData !== 'function' || !base) return;
      line.setData(compBars.map((bar) => ({
        time: bar.time,
        value: Number(((bar.close / base) * 100).toFixed(4)),
      })));
      compareSeriesRef.current = line;
    } catch {
      return;
    }
    setCompareSymbol(sym);
    setCompareOpen(false);
  };

  const handleAddAlert = () => {
    const num = Number(alertPrice);
    if (!Number.isFinite(num) || num <= 0) return;
    const series = seriesRef.current as any;
    try {
      series?.createPriceLine?.({
        price: num,
        color: '#f59e0b',
        lineWidth: 1,
        lineStyle: 2,
        title: `Alert ₹${num.toFixed(2)}`,
      });
    } catch {}
    setAlerts((prev) => [...prev, { id: String(Date.now()), price: num }]);
    setAlertPrice('');
    const currentClose = displayBar?.close ?? num;
    fetch('/api/alerts/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'price',
        to: 'balunithyapriya@gmail.com',
        symbol,
        price: currentClose.toFixed(2),
        targetPrice: num.toFixed(2),
        condition: num >= currentClose ? 'above' : 'below',
      }),
    }).catch(() => {});
  };

  const displayBar = hoveredBar || allBars[allBars.length - 1] || null;
  const barDiff = displayBar ? displayBar.close - displayBar.open : 0;
  const barDiffPct = displayBar && displayBar.open > 0 ? (barDiff / displayBar.open) * 100 : 0;

  return (
    <div className="flex h-full w-full flex-col bg-background text-foreground font-sans overflow-hidden">
      {/* Top Toolbar (with left padding so floating SidebarToggle never overlaps) */}
      <header className="flex items-center justify-between gap-2 pl-11 pr-3 h-11 border-b border-border bg-card shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <Dialog open={symbolSearchOpen} onOpenChange={setSymbolSearchOpen}>
            <DialogTrigger asChild>
              <Button type="button" variant="secondary" size="xs" className="font-semibold gap-1.5 rounded-full px-2.5">
                <TradingPairIcon symbol={symbol} size="sm" className="size-5 shrink-0" />
                <span>{symbol}</span>
                <TvCandlesIcon className="!size-[25px] text-muted-foreground" />
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Symbol Search</DialogTitle>
              </DialogHeader>
              <Input
                placeholder="Search NSE/BSE symbol (RELIANCE, NIFTY, CENTRALBK)..."
                value={symbolQuery}
                onChange={(e) => setSymbolQuery(e.target.value)}
              />
              <div className="h-60 overflow-y-auto flex flex-col gap-1 pr-1">
                {symbolResults.map((item, idx) => (
                  <Button
                    key={`${item.symbol}-${idx}`}
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="justify-between w-full font-normal"
                    onClick={() => {
                      selectSymbol(item.symbol, item.exchange, item.name);
                      setSymbolSearchOpen(false);
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <TradingPairIcon symbol={item.symbol} size="xs" className="size-4 shrink-0" />
                      <span className="font-semibold">{item.symbol}</span>
                    </div>
                    <span className="text-xs text-muted-foreground truncate max-w-[200px]">{item.name}</span>
                  </Button>
                ))}
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
            <DialogTrigger asChild>
              <Button
                type="button"
                variant={compareSymbol ? 'secondary' : 'ghost'}
                size="icon"
                className="size-9"
                title={compareSymbol ? `Comparing ${compareSymbol}` : 'Compare or Add Symbol'}
              >
                <TvCompareIcon className="!size-[25px]" />
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Compare Symbol</DialogTitle>
              </DialogHeader>
              <Input
                placeholder="Search symbol to overlay..."
                value={symbolQuery}
                onChange={(e) => setSymbolQuery(e.target.value)}
              />
              <div className="h-56 overflow-y-auto flex flex-col gap-1 pr-1">
                {symbolResults.map((item, idx) => (
                  <Button
                    key={`cmp-${item.symbol}-${idx}`}
                    type="button"
                    variant={compareSymbol === item.symbol ? 'secondary' : 'ghost'}
                    size="sm"
                    className="justify-between w-full font-normal"
                    onClick={() => handleToggleCompare(item.symbol)}
                  >
                    <div className="flex items-center gap-2">
                      <TradingPairIcon symbol={item.symbol} size="xs" className="size-4 shrink-0" />
                      <span className="font-semibold">{item.symbol}</span>
                    </div>
                    <span className="text-xs text-muted-foreground truncate max-w-[200px]">{item.name}</span>
                  </Button>
                ))}
              </div>
            </DialogContent>
          </Dialog>

          <Separator orientation="vertical" className="h-4" />

          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="ghost" size="sm" className="h-8 px-2.5 text-sm font-medium tabular-nums">
                {INTERVALS.find((iv) => iv.code === interval)?.label || interval}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-24 p-1 flex flex-col gap-0.5">
              {INTERVALS.map((iv) => (
                <Button
                  key={iv.code}
                  type="button"
                  variant={interval === iv.code ? 'secondary' : 'ghost'}
                  size="xs"
                  onClick={() => setIntervalCode(iv.code)}
                  className="justify-start tabular-nums text-xs font-medium"
                >
                  {iv.label}
                </Button>
              ))}
            </PopoverContent>
          </Popover>

          <Separator orientation="vertical" className="h-4" />

          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="ghost" size="icon" className="size-9" title="Chart Style">
                <TvCandlesIcon className="!size-[25px]" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-36 p-1 flex flex-col gap-0.5">
              {(['candlestick', 'line', 'area'] as const).map((ct) => (
                <Button
                  key={ct}
                  type="button"
                  variant={chartType === ct ? 'secondary' : 'ghost'}
                  size="xs"
                  className="justify-start capitalize"
                  onClick={() => setChartType(ct)}
                >
                  {ct === 'candlestick' ? 'Candles' : ct}
                </Button>
              ))}
            </PopoverContent>
          </Popover>

          <Separator orientation="vertical" className="h-4" />

          <Dialog open={indicatorModalOpen} onOpenChange={setIndicatorModalOpen}>
            <DialogTrigger asChild>
              <Button type="button" variant="ghost" size="sm" className="h-9 gap-1.5 text-sm font-medium px-2.5">
                <TvIndicatorsIcon className="!size-[25px]" />
                <span>Indicators</span>
                {activeIndicators.length > 0 && (
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 tabular-nums">
                    {activeIndicators.length}
                  </Badge>
                )}
                <ChevronDown className="size-3.5 text-muted-foreground" />
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Indicators, Metrics &amp; Strategies</DialogTitle>
              </DialogHeader>
              <Input
                placeholder="Search 113+ indicators (HalfTrend, EMA, RSI, MACD, Supertrend)..."
                value={indicatorQuery}
                onChange={(e) => setIndicatorQuery(e.target.value)}
              />
              <div className="h-72 overflow-y-auto flex flex-col gap-1 pr-1">
                {indicatorCatalog.map((ind) => (
                  <Button
                    key={ind.id}
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="justify-between w-full"
                    onClick={() => handleAddIndicator(ind)}
                  >
                    <span className="font-medium text-xs">{ind.name || ind.id}</span>
                    <Plus className="size-3.5 text-muted-foreground" />
                  </Button>
                ))}
              </div>
            </DialogContent>
          </Dialog>

          <Separator orientation="vertical" className="h-4" />

          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="ghost" size="sm" className="h-9 gap-1.5 text-sm font-medium px-2.5">
                <TvAlertIcon className="!size-[25px]" />
                <span>Alert</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64 p-3 space-y-2">
              <div className="text-xs font-semibold">Add Price Alert</div>
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  placeholder={displayBar ? displayBar.close.toFixed(2) : 'Price'}
                  value={alertPrice}
                  onChange={(e) => setAlertPrice(e.target.value)}
                  className="h-7 text-xs"
                />
                <Button type="button" size="xs" onClick={handleAddAlert}>
                  Add
                </Button>
              </div>
              {alerts.length > 0 && (
                <div className="space-y-1 pt-1 border-t border-border">
                  {alerts.map((al) => (
                    <div key={al.id} className="flex items-center justify-between text-xs tabular-nums">
                      <span>₹{al.price.toFixed(2)}</span>
                      <Badge variant="secondary" className="text-[10px]">
                        Active
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </PopoverContent>
          </Popover>

          <Button
            type="button"
            variant={replayMode ? 'secondary' : 'ghost'}
            size="sm"
            className="h-9 gap-1.5 text-sm font-medium px-2.5"
            onClick={() => {
              if (!replayMode) {
                setReplayMode(true);
                setReplayIndex(Math.max(20, Math.floor(allBars.length * 0.5)));
                setReplayPlaying(false);
              } else {
                setReplayMode(false);
                setReplayPlaying(false);
                setReplayIndex(allBars.length);
              }
            }}
          >
            <TvReplayIcon className="!size-[25px]" />
            <span>Replay</span>
          </Button>

          <Separator orientation="vertical" className="h-5" />

          <Button type="button" variant="ghost" size="icon" className="size-9" title="Undo" onClick={() => drawRef.current?.undo()}>
            <TvUndoIcon className="!size-[25px]" />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="size-9" title="Redo" onClick={() => drawRef.current?.redo()}>
            <TvRedoIcon className="!size-[25px]" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {streamMode !== 'idle' && (
            <Badge
              variant="secondary"
              className="h-6 gap-1.5 px-2 text-[10px] font-medium tabular-nums"
              title={streamMode === 'ws' ? 'DhanHQ WebSocket Stream' : 'Live Quote Stream (3s)'}
            >
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>{streamMode === 'ws' ? 'LIVE WS' : 'LIVE'}</span>
            </Badge>
          )}
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" size="xs">
                <span>Webhook</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-3 space-y-2.5">
              <div className="text-xs font-semibold">Dhan TradingView Webhook</div>
              <Input
                placeholder="https://tv-webhook.dhan.co/tv/alert/..."
                value={tvWebhookUrl}
                onChange={(e) => {
                  const val = e.target.value;
                  setTvWebhookUrl(val);
                  if (typeof window !== 'undefined') {
                    localStorage.setItem('kortix_dhan_tv_webhook_url', val);
                  }
                }}
                className="h-8 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="number"
                  min={1}
                  value={webhookQty}
                  onChange={(e) => setWebhookQty(e.target.value)}
                  placeholder="Qty"
                  className="h-8 text-xs"
                />
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="xs"
                    variant={webhookProduct === 'I' ? 'secondary' : 'outline'}
                    className="flex-1"
                    onClick={() => setWebhookProduct('I')}
                  >
                    Intraday
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant={webhookProduct === 'C' ? 'secondary' : 'outline'}
                    className="flex-1"
                    onClick={() => setWebhookProduct('C')}
                  >
                    CNC
                  </Button>
                </div>
              </div>
              <Input
                placeholder='Optional: paste Dhan "Generate JSON" payload'
                value={webhookCustomJson}
                onChange={(e) => setWebhookCustomJson(e.target.value)}
                className="h-8 text-xs"
              />
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="xs"
                  disabled={!tvWebhookUrl.trim() || webhookSending}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={async () => {
                    setWebhookSending(true);
                    setWebhookStatus(null);
                    try {
                      const cleanSym = symbol.replace(/^(NSE|BSE):/i, '').trim().toUpperCase();
                      const payload = webhookCustomJson.trim()
                        ? (JSON.parse(webhookCustomJson) as Record<string, unknown>)
                        : {
                            secret: tvWebhookUrl.split('/').pop() || '',
                            alertType: 'multi_leg_order',
                            order_legs: [
                              {
                                transactionType: 'B',
                                orderType: 'MKT',
                                quantity: String(Math.max(1, Number(webhookQty) || 1)),
                                exchange: 'NSE',
                                symbol: cleanSym,
                                instrument: 'EQ',
                                productType: webhookProduct,
                                sort_order: '1',
                                price: '0',
                              },
                            ],
                          };
                      const res = await fetch('/api/dhan/tv-webhook', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ webhookUrl: tvWebhookUrl.trim(), payload }),
                      });
                      const json = (await res.json()) as { ok?: boolean; error?: string; status?: number };
                      setWebhookStatus(
                        json.ok
                          ? `Buy sent (${cleanSym})`
                          : json.error || `Failed (${json.status ?? res.status})`,
                      );
                    } catch (err) {
                      setWebhookStatus(err instanceof Error ? err.message : 'Invalid JSON');
                    } finally {
                      setWebhookSending(false);
                    }
                  }}
                >
                  Buy {symbol.replace(/^(NSE|BSE):/i, '')}
                </Button>
                <Button
                  type="button"
                  size="xs"
                  disabled={!tvWebhookUrl.trim() || webhookSending}
                  className="flex-1 bg-red-600 hover:bg-red-700 text-white"
                  onClick={async () => {
                    setWebhookSending(true);
                    setWebhookStatus(null);
                    try {
                      const cleanSym = symbol.replace(/^(NSE|BSE):/i, '').trim().toUpperCase();
                      const payload = webhookCustomJson.trim()
                        ? (JSON.parse(webhookCustomJson) as Record<string, unknown>)
                        : {
                            secret: tvWebhookUrl.split('/').pop() || '',
                            alertType: 'multi_leg_order',
                            order_legs: [
                              {
                                transactionType: 'S',
                                orderType: 'MKT',
                                quantity: String(Math.max(1, Number(webhookQty) || 1)),
                                exchange: 'NSE',
                                symbol: cleanSym,
                                instrument: 'EQ',
                                productType: webhookProduct,
                                sort_order: '1',
                                price: '0',
                              },
                            ],
                          };
                      const res = await fetch('/api/dhan/tv-webhook', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ webhookUrl: tvWebhookUrl.trim(), payload }),
                      });
                      const json = (await res.json()) as { ok?: boolean; error?: string; status?: number };
                      setWebhookStatus(
                        json.ok
                          ? `Sell sent (${cleanSym})`
                          : json.error || `Failed (${json.status ?? res.status})`,
                      );
                    } catch (err) {
                      setWebhookStatus(err instanceof Error ? err.message : 'Invalid JSON');
                    } finally {
                      setWebhookSending(false);
                    }
                  }}
                >
                  Sell {symbol.replace(/^(NSE|BSE):/i, '')}
                </Button>
              </div>
              {webhookStatus && (
                <div className="text-[11px] text-muted-foreground">{webhookStatus}</div>
              )}
            </PopoverContent>
          </Popover>
          {symbolDeals.length > 0 && (
            <Popover>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" size="xs" className="gap-1.5">
                  <span>Institutional</span>
                  <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                    {symbolDeals.length}
                  </Badge>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-3 space-y-2 max-h-72 overflow-y-auto">
                <div className="text-xs font-semibold">Institutional Deals ({symbol})</div>
                <div className="space-y-2">
                  {symbolDeals.slice(0, 12).map((d) => (
                    <div key={d.id} className="border-b border-border/50 pb-1.5 last:border-b-0 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-foreground truncate">{d.buyerName}</span>
                        <Badge
                          variant={d.action === 'Buy' ? 'success' : 'destructive'}
                          className="h-4 px-1.5 text-[10px] normal-case"
                        >
                          {d.action}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-muted-foreground mt-0.5 tabular-nums">
                        <span>{d.dealDate} • {d.executionWindow}</span>
                        <span>₹{d.dealValueCr} Cr @ ₹{d.tradedPrice}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          )}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant={useBrowserIframe ? 'secondary' : 'outline'}
                size="xs"
              >
                <span>{useBrowserIframe ? 'Native Chart' : 'Dhan Stream'}</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-72 p-3 space-y-2.5">
              <div className="text-xs font-semibold">Containerized Dhan Browser URL</div>
              <p className="text-[11px] text-muted-foreground">
                Paste your VPS/Cloudflare Tunnel HTTPS URL (e.g. from noVNC / Chromium stream) to embed tv.dhan.co inside the Chart pane.
              </p>
              <Input
                placeholder="https://dhan-browser.yourdomain.com"
                value={browserDraftUrl || browserStreamUrl}
                onChange={(e) => setBrowserDraftUrl(e.target.value)}
                className="h-8 text-xs"
              />
              <div className="flex items-center justify-between gap-2">
                {useBrowserIframe ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => setUseBrowserIframe(false)}
                  >
                    Back to Native Chart
                  </Button>
                ) : (
                  <span />
                )}
                <Button
                  type="button"
                  size="xs"
                  onClick={() => {
                    const next = (browserDraftUrl || browserStreamUrl).trim();
                    if (!next) return;
                    setBrowserStreamUrl(next);
                    if (typeof window !== 'undefined') {
                      localStorage.setItem('kortix_dhan_browser_url', next);
                    }
                    setUseBrowserIframe(true);
                  }}
                >
                  Load Iframe
                </Button>
              </div>
            </PopoverContent>
          </Popover>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => window.open('https://tv.dhan.co/', '_blank', 'noopener,noreferrer')}
          >
            <ExternalLink className="size-3.5" />
            <span>Open Dhan TV</span>
          </Button>
        </div>
      </header>

      {replayMode && allBars.length > 0 && (
        <div className="flex items-center gap-3 px-4 py-1.5 border-b border-border bg-muted/30 shrink-0">
          <Badge variant="secondary" className="text-[10px] font-semibold">
            REPLAY
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            onClick={() => setReplayPlaying((p) => !p)}
            title={replayPlaying ? 'Pause' : 'Play'}
          >
            {replayPlaying ? <Pause className="size-3" /> : <Play className="size-3" />}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            onClick={() => setReplayIndex((i) => Math.min(allBars.length, i + 1))}
            title="Step Forward"
          >
            <StepForward className="size-3" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => {
              setReplayPlaying(false);
              setReplayIndex(Math.max(10, Math.floor(allBars.length * 0.25)));
            }}
            title="Reset Replay"
          >
            <RotateCcw className="size-3" />
          </Button>
          <div className="flex-1 max-w-md px-2 flex items-center">
            <input
              type="range"
              min={10}
              max={allBars.length}
              step={1}
              value={replayIndex}
              onChange={(e) => setReplayIndex(Number(e.target.value))}
              className="w-full accent-foreground cursor-pointer"
            />
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            {replayIndex} / {allBars.length} bars
          </span>
        </div>
      )}

      {useBrowserIframe && browserStreamUrl ? (
        <div className="flex-1 min-h-0 w-full bg-background">
          <iframe
            src={browserStreamUrl}
            title="Dhan TradingView Browser Stream"
            className="w-full h-full border-0"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            allow="clipboard-read; clipboard-write"
          />
        </div>
      ) : (
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Drawing Rail */}
        <aside className="w-[60px] shrink-0 border-r border-border bg-card py-2 flex flex-col items-center gap-1 overflow-y-auto">
          {[...DRAWING_PRIMARY_TOOLS, 'SEP' as const, ...DRAWING_UTILITY_TOOLS].map((item, idx) => {
            if (item === 'SEP') return <Separator key={`sep-${idx}`} className="w-8 my-1" />;
            const Icon = item.icon;
            const slotKey = item.label;
            const currentId = item.id === null ? null : selectedSlotTools[slotKey] || item.id;
            const active =
              activeTool === currentId ||
              (item.flyout?.some((f) => 'tool' in f && f.tool === activeTool) ?? false);

            return (
              <div key={slotKey} className="relative group">
                <Button
                  type="button"
                  variant={active ? 'secondary' : 'ghost'}
                  size="icon"
                  className="size-11 rounded-lg"
                  title={item.label}
                  onClick={() => {
                    try {
                      drawRef.current?.setTool(currentId);
                      setActiveTool(currentId);
                    } catch {}
                  }}
                >
                  <Icon className="!size-8" />
                </Button>

                {item.flyout && (
                  <Popover open={openFlyout === slotKey} onOpenChange={(open) => setOpenFlyout(open ? slotKey : null)}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        aria-label={`${item.label} tools`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenFlyout((cur) => (cur === slotKey ? null : slotKey));
                        }}
                        className="absolute right-0.5 bottom-0.5 size-3.5 rounded-sm flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                      >
                        <ChevronDown className="size-2.5 -rotate-90" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      side="right"
                      align="start"
                      className="w-72 max-h-[75vh] overflow-y-auto py-2 px-1.5 rounded-xl border border-border bg-popover shadow-xl"
                    >
                      <div className="flex flex-col gap-0.5">
                        {item.flyout.map((entry, fIdx) => {
                          if ('head' in entry) {
                            return (
                              <React.Fragment key={`h-${fIdx}`}>
                                {fIdx > 0 && <Separator className="my-1.5" />}
                                <div className="px-3 pt-1.5 pb-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                                  {entry.head}
                                </div>
                              </React.Fragment>
                            );
                          }
                          let toolTitle = entry.label || entry.tool;
                          let svgHtml = '';
                          try {
                            const def = getDrawingTool(entry.tool);
                            if (!entry.label && def?.name) toolTitle = def.name;
                            const glyphId = drawingToolIcon(entry.tool);
                            if (glyphId) svgHtml = iconSvg(glyphId, { size: 22 });
                          } catch {}
                          const isSelected = activeTool === entry.tool;
                          return (
                            <Button
                              key={entry.tool}
                              type="button"
                              variant={isSelected ? 'secondary' : 'ghost'}
                              size="sm"
                              className="justify-between gap-2 h-9 px-3 text-[13px] font-normal w-full rounded-lg"
                              onClick={() => {
                                try {
                                  drawRef.current?.setTool(entry.tool);
                                  setActiveTool(entry.tool);
                                  setSelectedSlotTools((prev) => ({ ...prev, [slotKey]: entry.tool }));
                                  setOpenFlyout(null);
                                } catch {}
                              }}
                            >
                              <span className="flex items-center gap-3 min-w-0">
                                {svgHtml ? (
                                  <span
                                    className="size-5.5 shrink-0 flex items-center justify-center text-foreground"
                                    dangerouslySetInnerHTML={{ __html: svgHtml }}
                                  />
                                ) : (
                                  <Icon className="size-5.5 shrink-0" />
                                )}
                                <span className="truncate">{toolTitle}</span>
                              </span>
                              {entry.shortcut && (
                                <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">
                                  {entry.shortcut}
                                </span>
                              )}
                            </Button>
                          );
                        })}
                      </div>
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            );
          })}

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 rounded-lg"
            title="Zoom In"
            onClick={() => {
              const chart = chartRef.current as any;
              if (!chart || allBars.length < 4) return;
              const range = chart.getVisibleLogicalRange?.() || { from: 0, to: allBars.length - 1 };
              const span = Math.max(8, range.to - range.from);
              const center = (range.from + range.to) / 2;
              const nextSpan = Math.max(6, span * 0.72);
              chart.setVisibleLogicalRange?.({
                from: Math.max(0, center - nextSpan / 2),
                to: Math.min(allBars.length - 1, center + nextSpan / 2),
              });
            }}
          >
            <TvZoomInIcon className="!size-8" />
          </Button>

          <Separator className="w-8 my-1" />

          <Button
            type="button"
            variant={magnet ? 'secondary' : 'ghost'}
            size="icon"
            className="size-11 rounded-lg"
            title="Magnet"
            onClick={() => {
              const next = !magnet;
              setMagnet(next);
              drawRef.current?.setOptions({ magnet: next ? 'weak' : false });
            }}
          >
            <TvMagnetIcon className="!size-8" />
          </Button>
          <Button
            type="button"
            variant={stayInDrawing ? 'secondary' : 'ghost'}
            size="icon"
            className="size-11 rounded-lg"
            title="Stay in Drawing Mode"
            onClick={() => {
              const next = !stayInDrawing;
              setStayInDrawing(next);
              drawRef.current?.setOptions({ stayInDrawingMode: next } as any);
            }}
          >
            <TvStayInDrawingIcon className="!size-8" />
          </Button>
          <Button
            type="button"
            variant={locked ? 'secondary' : 'ghost'}
            size="icon"
            className="size-11 rounded-lg"
            title={locked ? 'Unlock Drawings' : 'Lock Drawings'}
            onClick={() => {
              const next = !locked;
              setLocked(next);
              const draw = drawRef.current;
              if (draw) {
                for (const d of draw.drawings()) draw.update(d.id, { locked: next } as any);
              }
            }}
          >
            <TvLockIcon locked={locked} className="!size-8" />
          </Button>
          <Button
            type="button"
            variant={hidden ? 'secondary' : 'ghost'}
            size="icon"
            className="size-11 rounded-lg"
            title={hidden ? 'Show Drawings' : 'Hide Drawings'}
            onClick={() => {
              const next = !hidden;
              setHidden(next);
              const draw = drawRef.current;
              if (draw) {
                for (const d of draw.drawings()) draw.update(d.id, { visible: !next } as any);
              }
            }}
          >
            <TvHideDrawingsIcon hidden={hidden} className="!size-8" />
          </Button>

          <Separator className="w-8 my-1" />

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 rounded-lg"
            title="Clear Drawings"
            onClick={() => drawRef.current?.clear()}
          >
            <TvTrashIcon className="!size-8" />
          </Button>
        </aside>

        {/* Center Chart Canvas */}
        <div className="relative flex-1 min-w-0 min-h-0 bg-white">
          {displayBar && (
            <div className="pointer-events-none absolute top-2.5 left-3 z-10 flex flex-wrap items-center gap-2 text-[13px] tabular-nums">
              <TradingPairIcon symbol={symbol} size="xs" className="size-4 shrink-0" />
              <span className="font-semibold text-foreground">
                {symbolFullName || symbol} · {interval} · {exchange}
              </span>
              <span className="text-muted-foreground">
                O <span className="text-foreground font-medium">{displayBar.open.toFixed(2)}</span>
              </span>
              <span className="text-muted-foreground">
                H <span className="text-foreground font-medium">{displayBar.high.toFixed(2)}</span>
              </span>
              <span className="text-muted-foreground">
                L <span className="text-foreground font-medium">{displayBar.low.toFixed(2)}</span>
              </span>
              <span className="text-muted-foreground">
                C <span className="text-foreground font-medium">{displayBar.close.toFixed(2)}</span>
              </span>
              <span className={barDiff >= 0 ? 'text-emerald-600 font-medium' : 'text-rose-600 font-medium'}>
                {barDiff >= 0 ? '+' : ''}
                {barDiff.toFixed(2)} ({barDiffPct >= 0 ? '+' : ''}
                {barDiffPct.toFixed(2)}%)
              </span>
            </div>
          )}

          <div ref={chartHostRef} className="w-full h-full" />
          {loadError && !displayBar && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-6">
              <Card className="max-w-sm border-rose-200 bg-white/95 p-4 text-center shadow-lg">
                <p className="text-sm font-semibold text-rose-700">Dhan chart data unavailable</p>
                <p className="mt-1 text-xs text-muted-foreground">{loadError}</p>
              </Card>
            </div>
          )}
        </div>

        {/* Right Panel: Watchlist / Data Window / Objects */}
        {rightTab !== null && (
          <Card className="w-64 shrink-0 rounded-none border-y-0 border-r-0 border-l border-border bg-card flex flex-col">
            <div className="flex items-center justify-between px-3 py-2 border-b border-border">
              <span className="text-xs font-semibold">
                {rightTab === 'watchlist' ? 'Watchlist' : rightTab === 'data' ? 'Data Window' : 'Objects & Indicators'}
              </span>
              <Button type="button" variant="ghost" size="icon-xs" onClick={() => setRightTab(null)}>
                <X className="size-3.5" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-2">
              {rightTab === 'watchlist' && (
                <div className="flex flex-col gap-0.5">
                  {DEFAULT_WATCHLIST.map((w) => (
                    <Button
                      key={w.symbol}
                      type="button"
                      variant={symbol === w.symbol ? 'secondary' : 'ghost'}
                      size="sm"
                      className="justify-between h-9 px-2.5 w-full"
                      onClick={() => selectSymbol(w.symbol, w.exchange, w.name)}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <TradingPairIcon symbol={w.symbol} size="xs" className="size-4 shrink-0" />
                        <span className="font-semibold text-xs truncate">{w.symbol}</span>
                      </span>
                      <span className="text-[10px] text-muted-foreground">{w.exchange}</span>
                    </Button>
                  ))}
                </div>
              )}

              {rightTab === 'data' && displayBar && (
                <div className="space-y-2 p-1 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Time</span>
                    <span className="font-medium">{fmtTimeIst(Number(displayBar.time))}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Open</span>
                    <span className="font-medium">₹{displayBar.open.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">High</span>
                    <span className="font-medium">₹{displayBar.high.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Low</span>
                    <span className="font-medium">₹{displayBar.low.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Close</span>
                    <span className="font-medium">₹{displayBar.close.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Volume</span>
                    <span className="font-medium">{new Intl.NumberFormat('en-IN').format(displayBar.volume || 0)}</span>
                  </div>
                </div>
              )}

              {rightTab === 'objects' && (
                <div className="space-y-3 p-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">Active Indicators</span>
                    <Button type="button" variant="ghost" size="icon-xs" onClick={() => setIndicatorModalOpen(true)}>
                      <Plus className="size-3.5" />
                    </Button>
                  </div>
                  {activeIndicators.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No indicators added</p>
                  ) : (
                    <div className="space-y-1">
                      {activeIndicators.map((ind, idx) => (
                        <div key={`${ind.id}-${idx}`} className="flex items-center justify-between rounded-md bg-muted/60 px-2 py-1 text-xs">
                          <span className="truncate font-medium">{ind.name}</span>
                          <Button type="button" variant="ghost" size="icon-xs" onClick={() => handleRemoveIndicator(idx)}>
                            <X className="size-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </Card>
        )}

        <aside className="w-10 shrink-0 border-l border-border bg-card py-2 flex flex-col items-center gap-1">
          <Button
            type="button"
            variant={rightTab === 'watchlist' ? 'secondary' : 'ghost'}
            size="icon"
            title="Watchlist"
            onClick={() => setRightTab((t) => (t === 'watchlist' ? null : 'watchlist'))}
          >
            <Layers className="size-4" />
          </Button>
          <Button
            type="button"
            variant={rightTab === 'data' ? 'secondary' : 'ghost'}
            size="icon"
            title="Data Window"
            onClick={() => setRightTab((t) => (t === 'data' ? null : 'data'))}
          >
            <Activity className="size-4" />
          </Button>
          <Button
            type="button"
            variant={rightTab === 'objects' ? 'secondary' : 'ghost'}
            size="icon"
            title="Objects & Indicators"
            onClick={() => setRightTab((t) => (t === 'objects' ? null : 'objects'))}
          >
            <TvIndicatorsIcon className="size-4.5" />
          </Button>
        </aside>
      </div>
      )}

      <footer className="flex items-center justify-between px-3 h-9 border-t border-border bg-card shrink-0">
        <div className="flex items-center gap-2">
          <ButtonGroup>
            {RANGE_PRESETS.map((r) => (
              <Button
                key={r.label}
                type="button"
                variant="ghost"
                size="xs"
                className="text-[11px] tabular-nums"
                onClick={() => {
                  const chart = chartRef.current as any;
                  if (!chart) return;
                  if (r.bars >= allBars.length) {
                    chart.fitContent();
                  } else {
                    const to = allBars.length - 1;
                    const from = Math.max(0, to - r.bars);
                    chart.setVisibleLogicalRange?.({ from, to });
                  }
                }}
              >
                {r.label}
              </Button>
            ))}
          </ButtonGroup>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            title="Fit All / Go to"
            onClick={() => chartRef.current?.fitContent()}
          >
            <Calendar className="size-3.5 text-muted-foreground" />
          </Button>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
          <span>{allBars.length} bars</span>
          <Separator orientation="vertical" className="h-3.5" />
          <span>{clockIst} IST (UTC+5:30)</span>
        </div>
      </footer>
    </div>
  );
}
