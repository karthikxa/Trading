'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { VelaWorkspace } from '@luxalgo/vela/workspace';
import { BinanceProvider } from '@luxalgo/vela/providers/binance';
import TvDrawingToolbar from './TvDrawingToolbar';
import TvTopbar from './TvTopbar';
import TvSettingsModal from './TvSettingsModal';
import TvQuickTradeBar from './TvQuickTradeBar';
import TvBottombar from './TvBottombar';
import TvWatchlistDrawer from './TvWatchlistDrawer';
import TvSymbolSearchModal from './TvSymbolSearchModal';
import { Button } from '@kortix-components/button';
import { Badge } from '@kortix-components/badge';
import { Textarea } from '@kortix-components/textarea';
import {
  ArrowUp,
  CaretDown,
  Paperclip,
  Sliders,
  Sparkle,
  Square,
  Trash,
  SidebarSimple,
} from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

export interface VelaChartViewProps {
  symbol?: string;
  height?: string | number;
  theme?: 'light' | 'dark';
  className?: string;
  onSymbolChange?: (symbol: string) => void;
}

type DrawingKind =
  | 'ob_bull'
  | 'ob_bear'
  | 'bsl'
  | 'ssl'
  | 'fvg_bull'
  | 'fvg_bear'
  | 'poi'
  | 'support'
  | 'resistance';

interface AiDrawingSpec {
  kind: DrawingKind;
  label: string;
  top?: number;
  bottom?: number;
  price?: number;
  startTime?: number;
  endTime?: number;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  drawings?: AiDrawingSpec[];
  drawnCount?: number;
  timestamp: string;
}

interface CandleBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface AgentCursorState {
  visible: boolean;
  x: number;
  y: number;
  label: string;
  color: string;
  pulsing: boolean;
}

function resolveVelaSymbol(raw?: string): string {
  if (!raw) return 'PAXGUSDT';
  const clean = raw.trim().toUpperCase();
  if (
    clean === 'OANDA:XAUUSD' ||
    clean === 'XAUUSD' ||
    clean === 'XAUTUSD' ||
    clean === 'GOLD'
  ) {
    return 'PAXGUSDT';
  }
  if (clean.includes(':')) {
    const [, ticker] = clean.split(':');
    if (ticker && ticker.endsWith('USDT')) return ticker;
    if (ticker === 'BTCUSD') return 'BTCUSDT';
    if (ticker === 'ETHUSD') return 'ETHUSDT';
    if (ticker === 'SOLUSD') return 'SOLUSDT';
    return 'PAXGUSDT';
  }
  if (clean === 'BTCUSD') return 'BTCUSDT';
  if (clean === 'ETHUSD') return 'ETHUSDT';
  if (clean === 'SOLUSD') return 'SOLUSDT';
  return clean;
}

function toBinanceInterval(tf: string): string {
  const map: Record<string, string> = {
    '1': '1m',
    '3': '3m',
    '5': '5m',
    '15': '15m',
    '30': '30m',
    '60': '1h',
    '120': '2h',
    '240': '4h',
    D: '1d',
    '1D': '1d',
    W: '1w',
    '1W': '1w',
    M: '1M',
  };
  return map[tf] || '15m';
}

function timeframeMs(tf: string): number {
  const map: Record<string, number> = {
    '1': 60_000,
    '3': 180_000,
    '5': 300_000,
    '15': 900_000,
    '30': 1_800_000,
    '60': 3_600_000,
    '120': 7_200_000,
    '240': 14_400_000,
    D: 86_400_000,
    '1D': 86_400_000,
    W: 604_800_000,
  };
  return map[tf] || 900_000;
}

function styleForKind(kind: DrawingKind): {
  lineColor: string;
  fillColor: string;
  badgeClass: string;
  isLine: boolean;
} {
  switch (kind) {
    case 'ob_bull':
      return {
        lineColor: '#089981',
        fillColor: 'rgba(8, 153, 129, 0.20)',
        badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        isLine: false,
      };
    case 'ob_bear':
      return {
        lineColor: '#f23645',
        fillColor: 'rgba(242, 54, 69, 0.20)',
        badgeClass: 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400',
        isLine: false,
      };
    case 'fvg_bull':
      return {
        lineColor: '#00bcd4',
        fillColor: 'rgba(0, 188, 212, 0.18)',
        badgeClass: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
        isLine: false,
      };
    case 'fvg_bear':
      return {
        lineColor: '#f43f5e',
        fillColor: 'rgba(244, 63, 94, 0.18)',
        badgeClass: 'border-pink-500/30 bg-pink-500/10 text-pink-600 dark:text-pink-400',
        isLine: false,
      };
    case 'bsl':
      return {
        lineColor: '#2962ff',
        fillColor: 'rgba(41, 98, 255, 0.14)',
        badgeClass: 'border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400',
        isLine: true,
      };
    case 'ssl':
      return {
        lineColor: '#ff9800',
        fillColor: 'rgba(255, 152, 0, 0.14)',
        badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
        isLine: true,
      };
    case 'support':
      return {
        lineColor: '#089981',
        fillColor: 'rgba(8, 153, 129, 0.14)',
        badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        isLine: true,
      };
    case 'resistance':
      return {
        lineColor: '#f23645',
        fillColor: 'rgba(242, 54, 69, 0.14)',
        badgeClass: 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400',
        isLine: true,
      };
    case 'poi':
    default:
      return {
        lineColor: '#8b5cf6',
        fillColor: 'rgba(139, 92, 246, 0.20)',
        badgeClass: 'border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-400',
        isLine: false,
      };
  }
}

function defaultLabelForKind(kind: DrawingKind): string {
  const labels: Record<DrawingKind, string> = {
    ob_bull: 'Bullish OB',
    ob_bear: 'Bearish OB',
    bsl: 'BSL',
    ssl: 'SSL',
    fvg_bull: 'Bullish FVG',
    fvg_bear: 'Bearish FVG',
    poi: 'POI Zone',
    support: 'Support',
    resistance: 'Resistance',
  };
  return labels[kind] || 'POI';
}

function stripJsonForStreamingDisplay(text: string): string {
  // Hide completed or in-progress ```json blocks while streaming tokens
  return text.replace(/```json[\s\S]*?(```|$)/gi, '').trim();
}

function extractDrawingsFromReply(reply: string): {
  cleanText: string;
  drawings: AiDrawingSpec[];
} {
  const jsonBlockMatch = reply.match(/```json\s*([\s\S]*?)```/i);
  let drawings: AiDrawingSpec[] = [];
  let cleanText = reply;

  if (jsonBlockMatch) {
    try {
      const parsed = JSON.parse(jsonBlockMatch[1].trim());
      if (Array.isArray(parsed?.drawings)) {
        drawings = parsed.drawings
          .map((d: unknown): AiDrawingSpec | null => {
            if (!d || typeof d !== 'object') return null;
            const raw = d as Record<string, unknown>;
            const kind = (raw.kind ?? raw.type) as DrawingKind | undefined;
            if (!kind) return null;
            const label =
              typeof raw.label === 'string' && raw.label.trim()
                ? raw.label.trim()
                : defaultLabelForKind(kind);
            return {
              kind,
              label,
              top: raw.top != null ? Number(raw.top) : undefined,
              bottom: raw.bottom != null ? Number(raw.bottom) : undefined,
              price: raw.price != null ? Number(raw.price) : undefined,
              startTime: raw.startTime != null ? Number(raw.startTime) : undefined,
              endTime: raw.endTime != null ? Number(raw.endTime) : undefined,
            };
          })
          .filter((d: AiDrawingSpec | null): d is AiDrawingSpec => d !== null);
      }
    } catch {
      // Ignore malformed JSON blocks
    }
    cleanText = reply.replace(jsonBlockMatch[0], '').trim();
  }

  return { cleanText, drawings };
}

function detectSmcZones(bars: CandleBar[], promptText: string, tfMs: number): AiDrawingSpec[] {
  if (bars.length < 12) return [];
  const lower = promptText.toLowerCase();
  const wantsLiq = /liq|bsl|ssl|sweep|pool/.test(lower);
  const wantsOb = /ob|order\s*block|poi|smc|structure/.test(lower);
  const wantsFvg = /fvg|fair\s*value|imbalance|gap|poi|smc/.test(lower);
  const wantsSr = /s\/r|support|resistance/.test(lower);
  const allModes = !wantsLiq && !wantsOb && !wantsFvg && !wantsSr;

  const endTime = bars[bars.length - 1].time + 14 * tfMs;
  const zones: AiDrawingSpec[] = [];

  if (wantsLiq || wantsSr || allModes) {
    let highest = bars[0];
    let lowest = bars[0];
    for (let i = Math.max(0, bars.length - 60); i < bars.length - 2; i++) {
      if (bars[i].high > highest.high) highest = bars[i];
      if (bars[i].low < lowest.low) lowest = bars[i];
    }
    zones.push({
      kind: wantsSr && !wantsLiq ? 'resistance' : 'bsl',
      label: wantsSr && !wantsLiq ? 'Resistance' : 'Buy-Side Liquidity',
      price: highest.high,
      startTime: highest.time,
      endTime,
    });
    zones.push({
      kind: wantsSr && !wantsLiq ? 'support' : 'ssl',
      label: wantsSr && !wantsLiq ? 'Support' : 'Sell-Side Liquidity',
      price: lowest.low,
      startTime: lowest.time,
      endTime,
    });
  }

  if (wantsFvg || allModes) {
    let foundBullFvg = false;
    let foundBearFvg = false;
    for (let i = bars.length - 2; i >= 3; i--) {
      const c1 = bars[i - 2];
      const c3 = bars[i];
      if (!foundBullFvg && c3.low > c1.high) {
        zones.push({
          kind: 'fvg_bull',
          label: 'Bullish FVG',
          top: c3.low,
          bottom: c1.high,
          startTime: c1.time,
          endTime,
        });
        foundBullFvg = true;
      }
      if (!foundBearFvg && c3.high < c1.low) {
        zones.push({
          kind: 'fvg_bear',
          label: 'Bearish FVG',
          top: c1.low,
          bottom: c3.high,
          startTime: c1.time,
          endTime,
        });
        foundBearFvg = true;
      }
      if (foundBullFvg && foundBearFvg) break;
    }
  }

  if (wantsOb || allModes) {
    let foundBullOb = false;
    let foundBearOb = false;
    for (let i = bars.length - 3; i >= 4; i--) {
      const prev = bars[i];
      const next = bars[i + 1];
      const next2 = bars[i + 2];
      const isBearCandle = prev.close < prev.open;
      const isBullCandle = prev.close > prev.open;
      const body = Math.abs(prev.close - prev.open);

      if (!foundBullOb && isBearCandle && next.close > prev.high && next2.close > next.open && body > 0) {
        zones.push({
          kind: 'ob_bull',
          label: 'Bullish OB',
          top: Math.max(prev.open, prev.high),
          bottom: prev.low,
          startTime: prev.time,
          endTime,
        });
        foundBullOb = true;
      }
      if (!foundBearOb && isBullCandle && next.close < prev.low && next2.close < next.open && body > 0) {
        zones.push({
          kind: 'ob_bear',
          label: 'Bearish OB',
          top: prev.high,
          bottom: Math.min(prev.open, prev.low),
          startTime: prev.time,
          endTime,
        });
        foundBearOb = true;
      }
      if (foundBullOb && foundBearOb) break;
    }
  }

  return zones.slice(0, 6);
}

async function fetchBinanceBars(symbol: string, tf: string): Promise<CandleBar[]> {
  const interval = toBinanceInterval(tf);
  const url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=90`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const rows = (await res.json()) as Array<Array<string | number>>;
  if (!Array.isArray(rows)) return [];
  return rows.map((r) => ({
    time: Number(r[0]),
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[5]),
  }));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export default function VelaChartView({
  symbol = 'OANDA:XAUUSD',
  height = '100%',
  theme = 'light',
  className,
  onSymbolChange,
}: VelaChartViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rootWrapRef = useRef<HTMLDivElement | null>(null);
  const chartBoxRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<VelaWorkspace | null>(null);
  const priceToYRef = useRef<((price: number) => number) | null>(null);
  const priceScaleRef = useRef<{ min: number; max: number; height: number; log: boolean } | null>(null);
  const pricePaneHeightRef = useRef<number>(0);
  const aiDrawingIdsRef = useRef<string[]>([]);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const initialVelaSymbol = useMemo(() => resolveVelaSymbol(symbol), [symbol]);
  const [activeSymbol, setActiveSymbol] = useState<string>(initialVelaSymbol);
  const [activeTimeframe, setActiveTimeframe] = useState<string>('15');
  const [chatOpen, setChatOpen] = useState<boolean>(false);
  const [watchlistOpen, setWatchlistOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [symbolSearchOpen, setSymbolSearchOpen] = useState<boolean>(false);
  const [symbolSearchSeed, setSymbolSearchSeed] = useState<string>('');

  // Intercept letter typing to open our TradingView Symbol Search instead of Vela's built-in modal
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return;
      if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        setSymbolSearchSeed(e.key.toUpperCase());
        setSymbolSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onGlobalKey, true);
    return () => window.removeEventListener('keydown', onGlobalKey, true);
  }, []);
  const [inputVal, setInputVal] = useState<string>('');
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [streamingText, setStreamingText] = useState<string>('');
  const [aiDrawCount, setAiDrawCount] = useState<number>(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [cursor, setCursor] = useState<AgentCursorState>({
    visible: false,
    x: 240,
    y: 180,
    label: 'Chart Agent',
    color: '#22d3ee',
    pulsing: false,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const ws = new VelaWorkspace(el, {
      layout: false,
      symbol: initialVelaSymbol,
      timeframe: '15',
      providers: {
        binance: () => new BinanceProvider(),
      },
      live: true,
      theme,
      timezone: 'Asia/Kolkata',
      persist: true,
      autofocus: false,
      bars: 110,
      drawingToolbar: false,
      topbar: {
        left: ['symbol', 'timeframes', 'style', 'indicators', 'undo-redo'],
        right: ['alerts', 'panels', 'screenshot', 'fullscreen'],
      },
      bottombar: false,
      statusline: false,
      watermark: true,
      currentPriceLine: true,
      upColor: '#089981',
      downColor: '#f23645',
      priceAxis: {
        ticks: (ctx) => {
          if (ctx.pane.kind === 'price') {
            priceToYRef.current = ctx.priceToY;
            pricePaneHeightRef.current = ctx.height;
            priceScaleRef.current = { min: ctx.min, max: ctx.max, height: ctx.height, log: ctx.log };
          }
          return ctx.defaults;
        },
      },
    });

    wsRef.current = ws;

    // TradingView Lightweight Charts-style candles: matching Body, Borders & Wicks + Kolkata IST
    try {
      ws.setTimezone('Asia/Kolkata');
      ws.chart.renderer.set({
        upColor: '#089981',
        downColor: '#f23645',
        priceAxisTicks: (ctx: {
          pane: { kind: string };
          priceToY: (price: number) => number;
          height: number;
          min: number;
          max: number;
          log: boolean;
          defaults: readonly { price: number; label: string }[];
        }) => {
          if (ctx.pane.kind === 'price') {
            priceToYRef.current = ctx.priceToY;
            pricePaneHeightRef.current = ctx.height;
            priceScaleRef.current = { min: ctx.min, max: ctx.max, height: ctx.height, log: ctx.log };
          }
          return ctx.defaults;
        },
      } as Record<string, unknown>);
      const r = ws.chart.renderer as unknown as {
        applyConfig?: (cfg: Record<string, unknown>) => void;
        setConfig?: (cfg: Record<string, unknown>) => void;
      };
      const candlePatch = {
        candles: {
          bodyVisible: true,
          borderVisible: true,
          borderUpColor: '#089981',
          borderDownColor: '#f23645',
          wickVisible: true,
          wickUpColor: '#089981',
          wickDownColor: '#f23645',
        },
        candle: {
          bodyVisible: true,
          borderVisible: true,
          borderUpColor: '#089981',
          borderDownColor: '#f23645',
          wickVisible: true,
          wickUpColor: '#089981',
          wickDownColor: '#f23645',
        },
      };
      r.applyConfig?.(candlePatch);
      r.setConfig?.(candlePatch);
    } catch {
      // Ignore if renderer not yet ready
    }

    const syncMarket = () => {
      try {
        const m = ws.chart.market;
        if (m?.symbol) {
          const cleanSym = m.symbol.includes(':') ? m.symbol.split(':')[1] : m.symbol;
          setActiveSymbol(cleanSym);
          onSymbolChange?.(cleanSym);
        }
        if (m?.timeframe) {
          setActiveTimeframe(m.timeframe);
        }
      } catch {
        // Ignore transient init state
      }
    };

    const offMarket = ws.on('cell:market', syncMarket);
    const pollId = window.setInterval(() => {
      try {
        const m = ws.chart.market;
        if (m?.symbol) {
          const cleanSym = m.symbol.includes(':') ? m.symbol.split(':')[1] : m.symbol;
          setActiveSymbol((prev) => (prev !== cleanSym ? cleanSym : prev));
        }
        if (m?.timeframe) {
          setActiveTimeframe((prev) => (prev !== m.timeframe ? m.timeframe : prev));
        }
      } catch {
        // Ignore
      }
    }, 1500);

    return () => {
      window.clearInterval(pollId);
      offMarket();
      ws.destroy();
      wsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);

  useEffect(() => {
    const ws = wsRef.current;
    if (!ws) return;
    const nextSym = resolveVelaSymbol(symbol);
    try {
      const currentSym = ws.chart.market?.symbol;
      const cleanCurrent = currentSym?.includes(':') ? currentSym.split(':')[1] : currentSym;
      if (nextSym && cleanCurrent !== nextSym) {
        void ws.chart.setMarket({ symbol: nextSym });
        setActiveSymbol(nextSym);
      }
    } catch {
      // Ignore
    }
  }, [symbol]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, streamingText, isStreaming]);

  const computeCursorCoords = useCallback(
    (spec: AiDrawingSpec, bars: CandleBar[]): { x: number; y: number } => {
      const box = chartBoxRef.current?.getBoundingClientRect();
      const width = box?.width ?? 900;
      const heightPx = box?.height ?? 560;

      const plotLeft = 64;
      const plotRight = Math.max(plotLeft + 120, width - 86);
      const plotTop = 58;
      const plotBottom = Math.max(plotTop + 120, heightPx - 48);

      if (bars.length === 0) {
        return { x: (plotLeft + plotRight) / 2, y: (plotTop + plotBottom) / 2 };
      }

      const minTime = bars[0].time;
      const maxTime = bars[bars.length - 1].time;
      const minLow = Math.min(...bars.map((b) => b.low));
      const maxHigh = Math.max(...bars.map((b) => b.high));

      const targetPrice =
        spec.price ??
        (spec.top != null && spec.bottom != null ? (spec.top + spec.bottom) / 2 : bars[bars.length - 1].close);
      const targetTime = spec.startTime ?? bars[Math.max(0, bars.length - 20)].time;

      const xRatio =
        maxTime > minTime
          ? Math.min(0.92, Math.max(0.12, (targetTime - minTime) / (maxTime - minTime)))
          : 0.65;
      const yRatio =
        maxHigh > minLow
          ? Math.min(0.92, Math.max(0.08, (maxHigh - targetPrice) / (maxHigh - minLow)))
          : 0.5;

      return {
        x: Math.round(plotLeft + xRatio * (plotRight - plotLeft)),
        y: Math.round(plotTop + yRatio * (plotBottom - plotTop)),
      };
    },
    [],
  );

  const applyAiDrawingsAnimated = useCallback(
    async (specs: AiDrawingSpec[], bars: CandleBar[]): Promise<number> => {
      const ws = wsRef.current;
      if (!ws || specs.length === 0) return 0;

      const chart = ws.chart;
      const tfDelta = timeframeMs(activeTimeframe);
      const lastBar = bars[bars.length - 1];
      const defaultStart =
        bars.length >= 25 ? bars[bars.length - 25].time : Date.now() - 25 * tfDelta;
      const defaultEnd = (lastBar?.time ?? Date.now()) + 14 * tfDelta;

      let added = 0;

      for (const spec of specs) {
        const s = styleForKind(spec.kind);
        const coords = computeCursorCoords(spec, bars);

        setCursor({
          visible: true,
          x: coords.x,
          y: coords.y,
          label: spec.label,
          color: s.lineColor,
          pulsing: false,
        });
        await sleep(420);

        setCursor((prev) => ({ ...prev, pulsing: true }));

        if (s.isLine) {
          const price = Number(spec.price ?? spec.top ?? spec.bottom);
          if (Number.isFinite(price)) {
            const dw = chart.drawings.add('hline', {
              anchors: [{ time: spec.startTime ?? defaultStart, price }],
              style: {
                lineColor: s.lineColor,
                lineWidth: 2,
                lineStyle: 'dashed',
                priceLabels: true,
              },
              text: {
                value: spec.label,
                color: s.lineColor,
                size: 'small',
                hAlign: 'right',
                vAlign: 'center',
                bold: true,
                place: 'end',
                side: 'above',
              },
            });
            if (dw?.id) {
              aiDrawingIdsRef.current.push(dw.id);
              added += 1;
            }
          }
        } else {
          const top = Number(spec.top ?? spec.price);
          const bottom = Number(spec.bottom ?? spec.price);
          if (Number.isFinite(top) && Number.isFinite(bottom)) {
            const highPrice = Math.max(top, bottom);
            const lowPrice = Math.min(top, bottom);
            const dw = chart.drawings.add('box', {
              anchors: [
                { time: spec.startTime ?? defaultStart, price: highPrice },
                { time: spec.endTime ?? defaultEnd, price: lowPrice },
              ],
              style: {
                lineColor: s.lineColor,
                lineWidth: 1,
                lineStyle: 'solid',
                fillColor: s.fillColor,
                fillOpacity: 0.22,
              },
              text: {
                value: spec.label,
                color: s.lineColor,
                size: 'small',
                hAlign: 'right',
                vAlign: 'center',
                bold: true,
              },
              props: {
                midline: true,
                midStyle: 'dotted',
              },
            });
            if (dw?.id) {
              aiDrawingIdsRef.current.push(dw.id);
              added += 1;
            }
          }
        }

        if (added > 0) {
          setAiDrawCount(aiDrawingIdsRef.current.length);
        }
        await sleep(220);
      }

      await sleep(550);
      setCursor((prev) => ({ ...prev, visible: false, pulsing: false }));
      return added;
    },
    [activeTimeframe, computeCursorCoords],
  );

  const handleClearAiDrawings = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || aiDrawingIdsRef.current.length === 0) return;
    try {
      ws.chart.drawings.removeMany(aiDrawingIdsRef.current);
      aiDrawingIdsRef.current = [];
      setAiDrawCount(0);
    } catch {
      for (const id of aiDrawingIdsRef.current) {
        try {
          ws.chart.drawings.remove(id);
        } catch {
          // Ignore
        }
      }
      aiDrawingIdsRef.current = [];
      setAiDrawCount(0);
    }
  }, []);

  const handleStopStream = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  const handleSendMessage = useCallback(async () => {
    const query = inputVal.trim();
    if (!query || isStreaming) return;

    setInputVal('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setIsStreaming(true);
    setStreamingText('');

    const abortCtrl = new AbortController();
    abortControllerRef.current = abortCtrl;
    const timeoutId = window.setTimeout(() => abortCtrl.abort(), 16_000);

    let accumulated = '';
    let bars: CandleBar[] = [];
    let fallbackZones: AiDrawingSpec[] = [];

    try {
      bars = await fetchBinanceBars(activeSymbol, activeTimeframe);
      const tfDelta = timeframeMs(activeTimeframe);
      fallbackZones = detectSmcZones(bars, query, tfDelta);

      const recentBars = bars.slice(-14);
      const latestClose = recentBars[recentBars.length - 1]?.close ?? 0;
      const periodHigh = bars.length ? Math.max(...bars.map((b) => b.high)) : 0;
      const periodLow = bars.length ? Math.min(...bars.map((b) => b.low)) : 0;
      const barSummary = recentBars
        .map((b) => `O:${b.open.toFixed(2)} H:${b.high.toFixed(2)} L:${b.low.toFixed(2)} C:${b.close.toFixed(2)}`)
        .join(' | ');

      const directives = `You are Kortix Chart Agent analyzing ${activeSymbol} (${activeTimeframe}). Latest: ${latestClose}, Range: ${periodLow}-${periodHigh}.
Candles: ${barSummary}
Candidate zones: ${JSON.stringify(fallbackZones.map((z) => ({ kind: z.kind, label: z.label, price: z.price, top: z.top, bottom: z.bottom })))}
Reply in 2 concise SMC sentences, then output a \`\`\`json block with {"drawings":[...]} using kind in ["ob_bull","ob_bear","bsl","ssl","fvg_bull","fvg_bear","poi","support","resistance"].`;

      // Real Kortix SSE stream via /api/chat (fetch-sse pattern)
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abortCtrl.signal,
        body: JSON.stringify({
          prompt: query,
          agentId: 'chart-agent',
          agentName: 'Chart Agent',
          agentRole: 'SMC & Liquidity Analyst',
          directives,
          sessionId: `chart-${activeSymbol}`,
          stream: true,
          model: 'zed',
          history: messages.slice(-6).map((m) => ({
            sender: m.role === 'user' ? 'user' : 'bot',
            content: m.content,
          })),
        }),
      });

      if (res.ok && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let currentEvent = 'message';

        const processLine = (line: string) => {
          if (line.startsWith('event: ')) {
            currentEvent = line.slice(7).trim();
            return;
          }
          if (line.startsWith('data: ')) {
            const dataStr = line.slice(6).trim();
            if (dataStr === '[DONE]') return;
            try {
              const parsed = JSON.parse(dataStr);
              if (currentEvent === 'message.delta') {
                const delta = parsed.delta?.text || parsed.delta?.content || '';
                if (delta) {
                  accumulated += delta;
                  setStreamingText(stripJsonForStreamingDisplay(accumulated));
                }
              }
            } catch {
              // Ignore non-JSON SSE frames
            }
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r\n|\n|\r/);
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            processLine(line);
          }
        }
        if (buffer.trim()) {
          processLine(buffer.trim());
        }
      }
    } catch {
      // Aborted or network timeout — fall through smoothly to deterministic candle zones
    } finally {
      window.clearTimeout(timeoutId);
      abortControllerRef.current = null;
    }

    const { cleanText: parsedText, drawings: parsedDrawings } = extractDrawingsFromReply(accumulated);
    const wantsDrawings = /ob|order\s*block|fvg|gap|liq|bsl|ssl|poi|s\/r|support|resistance|mark|draw|zone|level/i.test(query);
    const drawings =
      parsedDrawings.length > 0
        ? parsedDrawings
        : wantsDrawings
          ? fallbackZones
          : [];

    const latestPrice = bars[bars.length - 1]?.close ?? 0;
    const finalContent =
      parsedText ||
      (drawings.length > 0
        ? `Analyzed ${activeSymbol} (${activeTimeframe}) at ${latestPrice.toFixed(2)} and marked ${drawings.length} institutional zones on the chart.`
        : `Completed analysis for ${activeSymbol} (${activeTimeframe}).`);

    setIsStreaming(false);
    setStreamingText('');

    const drawnCount = drawings.length > 0 ? await applyAiDrawingsAnimated(drawings, bars) : 0;

    setMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: finalContent,
        drawings,
        drawnCount,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  }, [activeSymbol, activeTimeframe, applyAiDrawingsAnimated, inputVal, isStreaming, messages]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  // Kortix Card Composer (reused in both empty landing state and active bottom dock)
  const renderKortixComposer = () => (
    <div className="bg-background border-border relative isolate z-10 w-full rounded-2xl border p-3.5 shadow-sm focus-within:border-zinc-400 dark:focus-within:border-zinc-700 transition-all flex flex-col gap-3">
      <Textarea
        value={inputVal}
        onChange={(e) => setInputVal(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Describe a task to start a session..."
        minHeight={48}
        maxHeight={180}
        className="w-full resize-none border-0 bg-transparent px-1 py-0.5 text-[14px] leading-relaxed text-foreground placeholder:text-muted-foreground shadow-none outline-none focus-visible:ring-0 select-text font-sans"
      />

      <div className="flex items-center justify-between pt-0.5 gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer shrink-0"
            title="Attach context"
          >
            <Paperclip className="size-4" />
          </button>

          {/* Kortix Agent Pill */}
          <div className="inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-full bg-background border border-border/80 text-xs font-medium text-foreground shadow-2xs select-none shrink-0">
            <span className="size-4 rounded-full bg-orange-500 text-white flex items-center justify-center text-[9px] font-bold">
              C
            </span>
            <span className="truncate max-w-[100px]">Chart Agent</span>
            <CaretDown className="size-3 text-muted-foreground" />
          </div>

          {/* Kortix Model Pill */}
          <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-zinc-100 dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 border border-border/40 select-none shrink-0">
            <span className="size-3.5 rounded bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 flex items-center justify-center text-[9px] font-bold font-mono">
              Z
            </span>
            <span className="truncate">Zed (Auto)</span>
            <CaretDown className="size-3 text-muted-foreground" />
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
            title="Parameters"
          >
            <Sliders className="size-4" />
          </button>

          {isStreaming ? (
            <button
              type="button"
              onClick={handleStopStream}
              className="size-7.5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 flex items-center justify-center hover:opacity-90 transition-all cursor-pointer shadow-xs"
              title="Stop Stream"
            >
              <Square className="size-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSendMessage()}
              disabled={!inputVal.trim()}
              className="size-7.5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-90 transition-all cursor-pointer shadow-xs active:scale-95"
              title="Send Message"
            >
              <ArrowUp className="size-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div
      ref={rootWrapRef}
      className={cn(
        'relative flex w-full h-full min-h-0 flex-1 overflow-hidden bg-white dark:bg-[#131722]',
        className,
      )}
      style={{ height: typeof height === 'number' ? `${height}px` : height }}
    >
      {/* Left Column: Full-Width TradingView Topbar + (Left Toolbar | Vela Canvas) */}
      <div className="flex flex-1 min-w-0 h-full flex-col overflow-hidden">
        <TvTopbar
          symbol={activeSymbol}
          timeframe={activeTimeframe}
          chatOpen={chatOpen}
          aiDrawCount={aiDrawCount}
          getChart={() => wsRef.current?.chart ?? null}
          getContainer={() => containerRef.current}
          onSymbolSelect={(sym) => {
            setActiveSymbol(sym);
            onSymbolChange?.(sym);
          }}
          onTimeframeSelect={(tf) => setActiveTimeframe(tf)}
          onToggleChat={() => setChatOpen((o) => !o)}
          onClearAi={handleClearAiDrawings}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenSymbolSearch={() => setSymbolSearchOpen(true)}
          onToggleFullscreen={() => {
            if (document.fullscreenElement) {
              void document.exitFullscreen();
            } else {
              void (rootWrapRef.current ?? chartBoxRef.current)?.requestFullscreen?.();
            }
          }}
        />
        <div className="relative flex flex-1 min-h-0 min-w-0 overflow-hidden">
          <TvDrawingToolbar
            getChart={() => wsRef.current?.chart ?? null}
            onClearAi={() => {
              aiDrawingIdsRef.current = [];
              setAiDrawCount(0);
            }}
          />
          <div ref={chartBoxRef} className="relative flex-1 min-w-0 h-full overflow-hidden">
            <div
              ref={containerRef}
              style={{
                fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
                textTransform: 'none',
                fontVariant: 'normal',
                fontVariantCaps: 'normal',
                fontFeatureSettings: '"smcp" 0, "c2sc" 0',
              }}
              className="w-full h-full [&_.vela-widget-topbar]:!hidden [&_[data-vela-pane-at-top]]:!hidden"
            />
            <TvQuickTradeBar
              symbol={activeSymbol}
              timeframe={activeTimeframe}
              getChart={() => wsRef.current?.chart ?? null}
              getPriceToY={() => priceToYRef.current}
              getPriceScale={() => priceScaleRef.current}
              getChartBox={() => chartBoxRef.current}
            />

            {/* Glowing Cyan AI Arrow that glides across the chart and drops markings */}
            {cursor.visible && (
              <div
                className="pointer-events-none absolute z-40 transition-all duration-500 ease-out"
                style={{
                  left: `${cursor.x}px`,
                  top: `${cursor.y}px`,
                  transform: 'translate(-4px, -4px)',
                }}
              >
                {cursor.pulsing && (
                  <span
                    className="absolute -left-2 -top-2 h-5 w-5 rounded-full animate-ping opacity-75"
                    style={{ backgroundColor: cursor.color }}
                  />
                )}
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="drop-shadow-[0_0_10px_rgba(34,211,238,0.9)]"
                >
                  <path
                    d="M4 3L20 11.5L12.5 13.8L9.8 21L4 3Z"
                    fill="#22d3ee"
                    stroke="#ffffff"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
                <div className="ml-4 -mt-1 inline-flex items-center gap-1 rounded-full border border-cyan-300/60 bg-slate-950/90 px-2.5 py-0.5 text-[10px] font-semibold text-cyan-200 shadow-[0_0_14px_rgba(34,211,238,0.55)] whitespace-nowrap">
                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
                  <span>Chart Agent</span>
                  <span className="text-white/80">· {cursor.label}</span>
                </div>
              </div>
            )}

          </div>
        </div>
        <TvBottombar
          getChart={() => wsRef.current?.chart ?? null}
          onOpenSettings={() => setSettingsOpen(true)}
          onRangeSelect={(tf) => setActiveTimeframe(tf)}
        />
      </div>

      {/* Right: TradingView Watchlist Drawer */}
      <TvWatchlistDrawer
        open={watchlistOpen}
        activeSymbol={activeSymbol}
        onSelectSymbol={(sym) => {
          const ch = wsRef.current?.chart;
          if (ch) void ch.setMarket({ symbol: sym });
          setActiveSymbol(sym);
          onSymbolChange?.(sym);
        }}
        onClose={() => setWatchlistOpen(false)}
      />

      {/* Right: Kortix SSE Chat Interface & Composer (collapsed until user clicks Sparkle rail button) */}
      {chatOpen && (
        <aside className="relative w-[390px] max-w-[42vw] shrink-0 h-full flex flex-col border-l border-border bg-background text-foreground">
          {/* Top Bar */}
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border/70 bg-background z-10">
            <div className="flex items-center gap-2 min-w-0">
              <span className="size-6 rounded-full bg-orange-500 text-white flex items-center justify-center text-[11px] font-bold shrink-0">
                C
              </span>
              <span className="text-sm font-semibold tracking-tight truncate">
                Chart Agent
              </span>
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 font-mono">
                {activeSymbol} · {activeTimeframe}
              </Badge>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {aiDrawCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleClearAiDrawings}
                  title="Clear AI drawings from chart"
                  className="h-7 px-2 text-[11px] text-muted-foreground hover:text-destructive"
                >
                  <Trash className="size-3.5 mr-1" />
                  Clear ({aiDrawCount})
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setChatOpen(false)}
                title="Collapse Chart Agent"
                className="h-7 w-7 text-muted-foreground"
              >
                <SidebarSimple className="size-4" />
              </Button>
            </div>
          </div>

          {/* Body: Kortix Empty Landing OR Active SSE Thread */}
          {messages.length === 0 && !isStreaming ? (
            <div className="relative flex-1 flex flex-col items-center justify-center px-4 py-6 bg-[radial-gradient(#e4e4e7_1px,transparent_1px)] [background-size:16px_16px] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)]">
              <div className="w-full flex flex-col items-center text-center space-y-5">
                <h2 className="text-lg font-normal tracking-tight text-muted-foreground font-sans">
                  What&apos;s next for <strong className="font-semibold text-foreground">Chart Agent</strong>?
                </h2>
                {renderKortixComposer()}
              </div>
            </div>
          ) : (
            <>
              <div
                ref={chatScrollRef}
                className="flex-1 overflow-y-auto px-4 py-4 space-y-5 bg-[radial-gradient(#e4e4e7_1px,transparent_1px)] [background-size:16px_16px] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)]"
              >
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      'flex flex-col gap-1.5',
                      msg.role === 'user' ? 'items-end' : 'items-start',
                    )}
                  >
                    {msg.role === 'user' ? (
                      <div className="max-w-[88%] rounded-2xl bg-muted/95 border border-border/60 px-3.5 py-2 text-[13.5px] text-foreground leading-relaxed shadow-2xs">
                        {msg.content}
                      </div>
                    ) : (
                      <div className="w-full space-y-2.5 bg-background/95 border border-border/70 rounded-2xl p-3 shadow-2xs">
                        {msg.drawings && msg.drawings.length > 0 && (
                          <div className="space-y-1.5 pb-2 border-b border-border/60">
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                              <span className="flex items-center gap-1 font-medium text-foreground">
                                <Sparkle className="size-3 text-orange-500" />
                                Plotted {msg.drawnCount ?? msg.drawings.length} zones on {activeSymbol}
                              </span>
                              <span>{msg.timestamp}</span>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {msg.drawings.map((d, idx) => {
                                const s = styleForKind(d.kind);
                                const val =
                                  d.price != null
                                    ? d.price.toFixed(2)
                                    : d.top != null && d.bottom != null
                                      ? `${Math.min(d.top, d.bottom).toFixed(2)}–${Math.max(d.top, d.bottom).toFixed(2)}`
                                      : '';
                                return (
                                  <span
                                    key={`${d.kind}-${idx}`}
                                    className={cn(
                                      'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium',
                                      s.badgeClass,
                                    )}
                                  >
                                    <span>{d.label}</span>
                                    {val && <span className="opacity-80 font-mono">{val}</span>}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <div className="text-[13.5px] text-foreground/90 leading-relaxed whitespace-pre-wrap font-sans">
                          {msg.content}
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {/* Live Kortix SSE Stream Output */}
                {isStreaming && (
                  <div className="w-full space-y-2 bg-background/95 border border-border/70 rounded-2xl p-3 shadow-2xs">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="size-2 rounded-full bg-orange-500 animate-pulse" />
                      <span className="font-medium text-foreground">
                        {streamingText ? 'Streaming analysis...' : `Thinking on ${activeSymbol}...`}
                      </span>
                    </div>
                    {streamingText && (
                      <div className="text-[13.5px] text-foreground/90 leading-relaxed whitespace-pre-wrap font-sans">
                        {streamingText}
                        <span className="inline-block w-1.5 h-3.5 ml-0.5 bg-foreground/70 animate-pulse align-middle" />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="p-3 border-t border-border/70 bg-background">
                {renderKortixComposer()}
              </div>
            </>
          )}
        </aside>
      )}

      <TvSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        getWorkspace={() => wsRef.current}
        getChart={() => wsRef.current?.chart ?? null}
      />

      <TvSymbolSearchModal
        open={symbolSearchOpen}
        initialQuery={symbolSearchSeed}
        onClose={() => {
          setSymbolSearchOpen(false);
          setSymbolSearchSeed('');
        }}
        onSelect={(sym) => {
          const ch = wsRef.current?.chart;
          if (ch) void ch.setMarket({ symbol: sym });
          setActiveSymbol(sym);
          onSymbolChange?.(sym);
        }}
      />
    </div>
  );
}
