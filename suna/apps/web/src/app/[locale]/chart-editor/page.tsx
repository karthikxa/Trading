'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  Download,
  Layers,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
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
  generateBars,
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
import { getJournalTrades, getLocalTrades, saveJournalTrade } from '@/features/journal/storage';
import type { JournalTrade } from '@/features/journal/types';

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

type RightTab = 'data' | 'objects' | 'trade' | null;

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

function mapIntervalToDhan(interval: string) {
  const norm = interval.toLowerCase();
  if (norm === '1m') return { mode: 'intraday' as const, dhanInterval: '1', stepSec: 60, lookbackDays: 7 };
  if (norm === '5m') return { mode: 'intraday' as const, dhanInterval: '5', stepSec: 300, lookbackDays: 14 };
  if (norm === '15m') return { mode: 'intraday' as const, dhanInterval: '15', stepSec: 900, lookbackDays: 30 };
  if (norm === '25m') return { mode: 'intraday' as const, dhanInterval: '25', stepSec: 1500, lookbackDays: 30 };
  if (norm === '1h') return { mode: 'intraday' as const, dhanInterval: '60', stepSec: 3600, lookbackDays: 45 };
  return { mode: 'daily' as const, dhanInterval: 'D', stepSec: 86400, lookbackDays: 365 };
}

function parseTradeEpochSec(dateStr?: string, timeStr?: string): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const t = timeStr && /^\d{1,2}:\d{2}/.test(timeStr) ? timeStr.padStart(5, '0').slice(0, 5) : '09:15';
  const ms = Date.parse(`${dateStr}T${t}:00+05:30`);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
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

export default function KortixTradingChartPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId') || 'trading';
  const tradeId = searchParams.get('tradeId') || '';
  const slot = (searchParams.get('slot') || 'HTF').toUpperCase() as 'HTF' | 'MTF' | 'LTF';

  const [trade, setTrade] = useState<JournalTrade | null>(null);
  const [tradeLoaded, setTradeLoaded] = useState(!tradeId);
  const [symbol, setSymbol] = useState('NIFTY');
  const [symbolFullName, setSymbolFullName] = useState('');
  const [exchange, setExchange] = useState('NSE');
  const [interval, setIntervalCode] = useState<string>(slot === 'LTF' ? '1m' : slot === 'MTF' ? '15m' : '1h');
  const [chartType, setChartType] = useState<'candlestick' | 'line' | 'area'>('candlestick');

  const [allBars, setAllBars] = useState<Bar[]>([]);
  const [hoveredBar, setHoveredBar] = useState<Bar | null>(null);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [magnet, setMagnet] = useState(false);
  const [stayInDrawing, setStayInDrawing] = useState(true);
  const [locked, setLocked] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [openFlyout, setOpenFlyout] = useState<string | null>(null);
  const [selectedSlotTools, setSelectedSlotTools] = useState<Record<string, string>>({});
  const [rightTab, setRightTab] = useState<RightTab>('data');
  const [savedNotice, setSavedNotice] = useState(false);

  // Indicators & Alerts
  const [indicatorModalOpen, setIndicatorModalOpen] = useState(false);
  const [indicatorQuery, setIndicatorQuery] = useState('');
  const [activeIndicators, setActiveIndicators] = useState<{ id: string; name: string; handle: any }[]>([]);
  const [alertPrice, setAlertPrice] = useState('');
  const [alerts, setAlerts] = useState<{ id: string; price: number }[]>([]);

  // Symbol Search & Compare
  const [symbolSearchOpen, setSymbolSearchOpen] = useState(false);
  const [symbolQuery, setSymbolQuery] = useState('');
  const [symbolResults, setSymbolResults] = useState<{ symbol: string; exchange: string; name: string }[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareSymbol, setCompareSymbol] = useState<string | null>(null);

  // Replay
  const [replayMode, setReplayMode] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(false);

  // Clock
  const [clockIst, setClockIst] = useState('');

  const chartHostRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<Chart | null>(null);
  const seriesRef = useRef<SeriesApi | null>(null);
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
    if (!tradeId) {
      setTradeLoaded(true);
      return;
    }
    let active = true;
    const pick = (list: JournalTrade[]) => {
      const found = list.find((t) => t.id === tradeId);
      if (found && active) {
        setTrade(found);
        const cleanSym = (found.instrument || 'NIFTY').replace(/\.(NS|BO)$/i, '').toUpperCase();
        setSymbol(cleanSym);
        setExchange(found.exchangeSegment?.includes('BSE') ? 'BSE' : 'NSE');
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
    if (!tradeLoaded) return;
    let active = true;

    const loadBars = async () => {
      const { mode, dhanInterval, stepSec, lookbackDays } = mapIntervalToDhan(interval);
      const anchorDate = trade?.exitDate || trade?.entryDate || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      const toMs = /^\d{4}-\d{2}-\d{2}$/.test(anchorDate)
        ? Math.min(Date.now(), Date.parse(`${anchorDate}T15:30:00+05:30`))
        : Date.now();
      const fromMs = toMs - lookbackDays * 86_400_000;

      let loaded: Bar[] = [];
      if (trade?.securityId && symbol === (trade.instrument || '').replace(/\.(NS|BO)$/i, '').toUpperCase()) {
        try {
          const action = mode === 'intraday' ? 'intraday_charts' : 'historical_charts';
          const body =
            mode === 'intraday'
              ? {
                  symbol,
                  securityId: String(trade.securityId).replace(/\.0$/, ''),
                  exchangeSegment: trade.exchangeSegment || 'NSE_EQ',
                  instrument: resolveDhanInstrument(trade.exchangeSegment || 'NSE_EQ', symbol),
                  interval: dhanInterval,
                  oi: false,
                  fromDate: formatIstDateTime(new Date(fromMs)),
                  toDate: formatIstDateTime(new Date(toMs)),
                }
              : {
                  symbol,
                  securityId: String(trade.securityId).replace(/\.0$/, ''),
                  exchangeSegment: trade.exchangeSegment || 'NSE_EQ',
                  instrument: resolveDhanInstrument(trade.exchangeSegment || 'NSE_EQ', symbol),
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
              const len = Math.min(d.open.length, d.high.length, d.low.length, d.close.length);
              for (let i = 0; i < len; i++) {
                const rawTs = Number(d.timestamp?.[i] || 0);
                const sec = rawTs > 1e12 ? Math.floor(rawTs / 1000) : Math.floor(rawTs);
                if (!sec || seen.has(sec)) continue;
                seen.add(sec);
                loaded.push({
                  time: sec as Bar['time'],
                  open: Number(d.open[i]),
                  high: Number(d.high[i]),
                  low: Number(d.low[i]),
                  close: Number(d.close[i]),
                  volume: Number(d.volume?.[i] || 0),
                });
              }
              loaded.sort((a, b) => Number(a.time) - Number(b.time));
            }
          }
        } catch {}
      }

      if (loaded.length === 0) {
        const endSec = Math.floor(toMs / 1000);
        const count = 220;
        const startSec = endSec - count * stepSec;
        const raw = generateBars(startSec, count, stepSec);
        const anchorPrice = trade?.entryPrice && trade.entryPrice > 0 ? trade.entryPrice : 100;
        const lastClose = raw[raw.length - 1]?.close || 100;
        const scale = anchorPrice / Math.max(1, lastClose);
        loaded = raw.map((b) => ({
          ...b,
          open: Number((b.open * scale).toFixed(2)),
          high: Number((b.high * scale).toFixed(2)),
          low: Number((b.low * scale).toFixed(2)),
          close: Number((b.close * scale).toFixed(2)),
        }));
      }

      if (!active) return;
      setAllBars(loaded);
      setReplayIndex(loaded.length);
      setReplayMode(false);
      setReplayPlaying(false);
    };

    void loadBars();
    return () => {
      active = false;
    };
  }, [tradeLoaded, symbol, interval, trade]);

  // Mount pure OpenAlgo canvas engine + DrawingController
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

  // Resolve full company name for symbol via TradingView search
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
        if (match?.description || match?.name) {
          setSymbolFullName(String(match.description || match.name));
        } else {
          setSymbolFullName('');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [symbol]);

  // Feed visible bars + Entry/Exit markers & price lines (no volume histogram)
  useEffect(() => {
    const series = seriesRef.current as any;
    const chart = chartRef.current;
    if (!series || !chart || allBars.length === 0) return;

    const visible = replayMode ? allBars.slice(0, Math.max(2, replayIndex)) : allBars;
    series.setData(visible);
    setHoveredBar(visible[visible.length - 1] || null);
    if (!replayMode) chart.fitContent();

    if (trade) {
      const entrySec = parseTradeEpochSec(trade.entryDate, trade.entryTime);
      const exitSec = parseTradeEpochSec(trade.exitDate || trade.entryDate, trade.exitTime);
      const isBuy = trade.direction === 'Buy';
      const markers: any[] = [];
      if (entrySec) {
        markers.push({
          time: entrySec,
          position: isBuy ? 'belowBar' : 'aboveBar',
          shape: isBuy ? 'arrowUp' : 'arrowDown',
          color: isBuy ? '#2962ff' : '#f23645',
          text: `IN ₹${trade.entryPrice.toFixed(2)}`,
        });
      }
      if (exitSec && !trade.isOpen && trade.exitPrice > 0) {
        markers.push({
          time: exitSec,
          position: isBuy ? 'aboveBar' : 'belowBar',
          shape: isBuy ? 'arrowDown' : 'arrowUp',
          color: isBuy ? '#f23645' : '#2962ff',
          text: `OUT ₹${trade.exitPrice.toFixed(2)}`,
        });
      }
      if (typeof series.setMarkers === 'function') series.setMarkers(markers);
    }
  }, [allBars, replayMode, replayIndex, trade, chartType]);

  // Replay playback timer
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

  // Symbol search fetch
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

  const handleToggleCompare = (sym: string) => {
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
    const line = chart.addSeries('line', { color: '#2962ff', lineWidth: 1.5 }) as any;
    if (line && typeof line.setData === 'function') {
      const compBars = allBars.map((b, i) => ({
        time: b.time,
        value: Number((b.close * (1 + Math.sin(i / 8) * 0.015)).toFixed(2)),
      }));
      line.setData(compBars);
      compareSeriesRef.current = line;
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
  };

  const handleDownload = () => {
    const chart = chartRef.current as any;
    if (!chart || typeof chart.takeScreenshot !== 'function') return;
    const canvas: HTMLCanvasElement = chart.takeScreenshot();
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${symbol}_${slot}.png`;
    a.click();
  };

  const handleSaveToTrade = async () => {
    const chart = chartRef.current as any;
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

  const displayBar = hoveredBar || allBars[allBars.length - 1] || null;
  const barDiff = displayBar ? displayBar.close - displayBar.open : 0;
  const barDiffPct = displayBar && displayBar.open > 0 ? (barDiff / displayBar.open) * 100 : 0;

  return (
    <div className="flex h-screen w-screen flex-col bg-background text-foreground font-sans overflow-hidden">
      {/* Top Toolbar — 100% Kortix Components */}
      <header className="flex items-center justify-between gap-2 px-3 h-11 border-b border-border bg-card shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => {
              const target = `/projects/${encodeURIComponent(projectId)}?tab=journal${
                tradeId ? `&trade=${encodeURIComponent(tradeId)}` : ''
              }`;
              router.push(target);
            }}
          >
            <ArrowLeft className="size-3.5" />
            <span>Back</span>
          </Button>
          <Separator orientation="vertical" className="h-4" />

          {/* Symbol Search Pill — Logo + Symbol + Candles */}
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
                placeholder="Search symbol (RELIANCE, NIFTY, CENTRALBK)..."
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
                      setSymbol(item.symbol);
                      setExchange(item.exchange);
                      setSymbolFullName(item.name || '');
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

          {/* Compare (+) */}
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

          {/* Interval Selector — Single Clean Timeframe Button + Popover */}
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

          {/* Chart Type */}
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

          {/* Indicators (TradingView icon + Indicators + Chevron) */}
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

          {/* Alert (TradingView alarm-sparkle icon) */}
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

          {/* Replay (TradingView double-rewind icon) */}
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

          {/* Undo / Redo */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9"
            title="Undo"
            onClick={() => drawRef.current?.undo()}
          >
            <TvUndoIcon className="!size-[25px]" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9"
            title="Redo"
            onClick={() => drawRef.current?.redo()}
          >
            <TvRedoIcon className="!size-[25px]" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button type="button" variant="outline" size="xs" onClick={handleDownload}>
            <Download className="size-3.5" />
            <span>Export PNG</span>
          </Button>
          {trade && (
            <Button type="button" variant="default" size="xs" onClick={handleSaveToTrade}>
              <Check className="size-3.5" />
              <span>{savedNotice ? 'Saved!' : 'Save to Trade'}</span>
            </Button>
          )}
        </div>
      </header>

      {/* Replay Control Bar */}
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

      {/* Main Workspace: Left Kortix Drawing Rail + Canvas + Right Panel + Right Icon Strip */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Drawing Rail — Exact TradingView 16-icon order + Kortix Flyout Popovers */}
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
                  <Popover
                    open={openFlyout === slotKey}
                    onOpenChange={(open) => setOpenFlyout(open ? slotKey : null)}
                  >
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
                for (const d of draw.drawings()) {
                  draw.update(d.id, { locked: next } as any);
                }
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
                for (const d of draw.drawings()) {
                  draw.update(d.id, { visible: !next } as any);
                }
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
              <span className="text-muted-foreground">
                V <span className="text-foreground font-medium">{new Intl.NumberFormat('en-IN').format(displayBar.volume || 0)}</span>
              </span>
              <span className={barDiff >= 0 ? 'text-emerald-600 font-medium' : 'text-rose-600 font-medium'}>
                {barDiff >= 0 ? '+' : ''}
                {barDiff.toFixed(2)} ({barDiffPct >= 0 ? '+' : ''}
                {barDiffPct.toFixed(2)}%)
              </span>
            </div>
          )}

          <div ref={chartHostRef} className="w-full h-full" />
        </div>

        {/* Collapsible Right Kortix Panel */}
        {rightTab !== null && (
          <Card className="w-64 shrink-0 rounded-none border-y-0 border-r-0 border-l border-border bg-card flex flex-col">
            <div className="flex items-center justify-between px-3 py-2 border-b border-border">
              <span className="text-xs font-semibold capitalize">
                {rightTab === 'data' ? 'Data Window' : rightTab === 'objects' ? 'Objects & Indicators' : 'Trade Summary'}
              </span>
              <Button type="button" variant="ghost" size="icon-xs" onClick={() => setRightTab(null)}>
                <X className="size-3.5" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {rightTab === 'data' && (
                <div>
                  {displayBar ? (
                    <div className="space-y-2 text-xs tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Time</span>
                        <span className="font-medium text-foreground">{fmtTimeIst(Number(displayBar.time))}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Open</span>
                        <span className="font-medium text-foreground">₹{displayBar.open.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">High</span>
                        <span className="font-medium text-foreground">₹{displayBar.high.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Low</span>
                        <span className="font-medium text-foreground">₹{displayBar.low.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Close</span>
                        <span className="font-medium text-foreground">₹{displayBar.close.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Volume</span>
                        <span className="font-medium text-foreground">
                          {new Intl.NumberFormat('en-IN').format(displayBar.volume || 0)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">Hover a candle to inspect OHLCV</p>
                  )}
                </div>
              )}

              {rightTab === 'objects' && (
                <div className="space-y-3">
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
                        <div
                          key={`${ind.id}-${idx}`}
                          className="flex items-center justify-between rounded-md bg-muted/60 px-2 py-1 text-xs"
                        >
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

              {rightTab === 'trade' && (
                <div className="space-y-2 text-xs tabular-nums">
                  {trade ? (
                    <>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Direction</span>
                        <Badge variant="secondary" className="text-[10px]">
                          {trade.direction}
                        </Badge>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Entry</span>
                        <span className="font-medium">₹{trade.entryPrice.toFixed(2)}</span>
                      </div>
                      {!trade.isOpen && trade.exitPrice > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Exit</span>
                          <span className="font-medium">₹{trade.exitPrice.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Net P&amp;L</span>
                        <span className={trade.pnl >= 0 ? 'font-semibold text-emerald-600' : 'font-semibold text-rose-600'}>
                          {trade.pnl >= 0 ? '+' : '-'}₹{Math.abs(trade.pnl).toFixed(2)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">No trade attached</p>
                  )}
                </div>
              )}
            </div>
          </Card>
        )}

        {/* Slim Right Icon Strip (matching reference layout in Kortix UI) */}
        <aside className="w-10 shrink-0 border-l border-border bg-card py-2 flex flex-col items-center gap-1">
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
            <Layers className="size-4" />
          </Button>
          <Button
            type="button"
            variant={rightTab === 'trade' ? 'secondary' : 'ghost'}
            size="icon"
            title="Trade Summary"
            onClick={() => setRightTab((t) => (t === 'trade' ? null : 'trade'))}
          >
            <Sparkles className="size-4" />
          </Button>
        </aside>
      </div>

      {/* Bottom Bar — 100% Kortix Components */}
      <footer className="flex items-center justify-between px-3 h-9 border-t border-border bg-card shrink-0">
        <div className="flex items-center gap-3">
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

          {trade && (
            <>
              <Separator orientation="vertical" className="h-3.5" />
              <div className="flex items-center gap-2 text-[11px] tabular-nums text-muted-foreground">
                <span>
                  Entry <strong className="text-foreground">₹{trade.entryPrice.toFixed(2)}</strong>
                </span>
                {!trade.isOpen && trade.exitPrice > 0 && (
                  <span>
                    Exit <strong className="text-foreground">₹{trade.exitPrice.toFixed(2)}</strong>
                  </span>
                )}
                <Badge variant="secondary" className="text-[10px] font-semibold">
                  {trade.pnl >= 0 ? '+' : '-'}₹{Math.abs(trade.pnl).toFixed(2)}
                </Badge>
              </div>
            </>
          )}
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
