'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { VelaWorkspace } from '@luxalgo/vela/workspace';
import { BinanceProvider } from '@luxalgo/vela/providers/binance';
import { YahooProvider, routeVelaSymbol } from './yahooProvider';
import { detectIndianIctZones } from './ictIndianDetector';
import { PineEngine } from '@luxalgo/vela-pinets';
import TvDrawingToolbar from './TvDrawingToolbar';
import TvTopbar from './TvTopbar';
import TvSettingsModal from './TvSettingsModal';
import TvQuickTradeBar from './TvQuickTradeBar';
import TvBottombar from './TvBottombar';
import TvTradingPanel from './TvTradingPanel';
import TvWatchlistDrawer from './TvWatchlistDrawer';
import TvObjectTreeDrawer from './TvObjectTreeDrawer';
import TvRightRail, { type TvRightRailPanel } from './TvRightRail';
import TvAlertsPanel from './TvAlertsPanel';
import TvSymbolSearchModal from './TvSymbolSearchModal';
import TvChartContextMenu from './TvChartContextMenu';
import TvPriceAxisPlus from './TvPriceAxisPlus';
import TvPositionLines from './TvPositionLines';
import TvKronosBeamOverlay from './TvKronosBeamOverlay';
import TvAlertEngine from './TvAlertEngine';
import TvCompareOverlay from './TvCompareOverlay';
import TvExposureSubpane from './TvExposureSubpane';
import TvTooltipProvider from './TvTooltipProvider';
import { syncScriptsFromDb } from './TvPineEditor';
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
  | 'resistance'
  | 'trendline'
  | 'fib';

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

function normalizeAiDrawings(specs: AiDrawingSpec[], bars: CandleBar[]): AiDrawingSpec[] {
  if (bars.length === 0) return [];
  const minPrice = Math.min(...bars.map((bar) => bar.low));
  const maxPrice = Math.max(...bars.map((bar) => bar.high));
  const padding = Math.max((maxPrice - minPrice) * 0.02, 0.01);
  const clampPrice = (value: number) => Math.min(maxPrice + padding, Math.max(minPrice - padding, value));
  const nearestTime = (value: number) => bars.reduce((best, bar) =>
    Math.abs(bar.time - value) < Math.abs(best - value) ? bar.time : best, bars[0].time);
  const fallbackStart = bars[Math.max(0, bars.length - 25)].time;
  const fallbackEnd = bars[bars.length - 1].time;

  return specs.flatMap((spec) => {
    const startTime = nearestTime(Number.isFinite(spec.startTime) ? Number(spec.startTime) : fallbackStart);
    const endTime = nearestTime(Number.isFinite(spec.endTime) ? Number(spec.endTime) : fallbackEnd);
    const price = spec.price == null ? undefined : clampPrice(Number(spec.price));
    const top = spec.top == null ? undefined : clampPrice(Number(spec.top));
    const bottom = spec.bottom == null ? undefined : clampPrice(Number(spec.bottom));
    if ([price, top, bottom].some((value) => value != null && !Number.isFinite(value))) return [];
    return [{
      ...spec,
      startTime: Math.min(startTime, endTime),
      endTime: Math.max(startTime, endTime),
      ...(price == null ? {} : { price }),
      ...(top == null ? {} : { top }),
      ...(bottom == null ? {} : { bottom }),
    }];
  });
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
    return clean;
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
    case 'ob_bear':
      return {
        lineColor: '#eab308',
        fillColor: 'rgba(234, 179, 8, 0.08)',
        badgeClass: 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-400',
        isLine: false,
      };
    case 'fvg_bull':
    case 'fvg_bear':
      return {
        lineColor: '#8b5cf6',
        fillColor: 'rgba(139, 92, 246, 0.08)',
        badgeClass: 'border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-400',
        isLine: false,
      };
    case 'bsl':
    case 'resistance':
      return {
        lineColor: '#f23645',
        fillColor: 'rgba(242, 54, 69, 0.08)',
        badgeClass: 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400',
        isLine: true,
      };
    case 'ssl':
    case 'support':
      return {
        lineColor: '#089981',
        fillColor: 'rgba(8, 153, 129, 0.08)',
        badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        isLine: true,
      };
    case 'trendline':
      return {
        lineColor: '#2962ff',
        fillColor: 'rgba(41, 98, 255, 0.14)',
        badgeClass: 'border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400',
        isLine: false,
      };
    case 'fib':
      return {
        lineColor: '#7c3aed',
        fillColor: 'rgba(124, 58, 237, 0.14)',
        badgeClass: 'border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-400',
        isLine: false,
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
    trendline: 'Trendline',
    fib: 'Fib Retracement',
  };
  return labels[kind] || 'POI';
}

function stripJsonForStreamingDisplay(text: string): string {
  // Hide thinking blocks, scratchpad preambles, and completed/in-progress ```json blocks
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^here(?:'s| is) (?:a |my )?thinking process:[\s\S]*?(?=\n\n(?:[A-Z0-9*#]|`)|$)/i, '')
    .replace(/```json[\s\S]*?(```|$)/gi, '')
    .trim();
}

function isSloppyReasoning(text: string): boolean {
  if (!text) return true;
  const t = text.trim();
  if (/^(the user (said|wants|asked)|okay,?\s+the user|looking at the (candidate|prompt)|here(?:'s| is) a? ?thinking|let me analyze|i need to respond|but there'?s also context|\d+\.\s*\**\s*analyze\b|actually,?\s+the prompt)/i.test(t)) {
    return true;
  }
  if (/CRITICAL instruction|system prompt|scratchpad|Reply ONLY with|User says:|prompt starts with|gives system instructions/i.test(t)) {
    return true;
  }
  if (/[(\[,:\-]$/.test(t)) return true;
  return false;
}

function buildSharpTradeBrief(symbol: string, tf: string, price: number, zones: AiDrawingSpec[]): string {
  const sym = symbol.replace(/^.*:/, '').replace(/\.(NS|BO|P)$/, '');
  const fmt = (n: number) => n.toFixed(n >= 1000 ? 2 : 4);
  const fvgBull = zones.find((z) => z.kind === 'fvg_bull');
  const obBull = zones.find((z) => z.kind === 'ob_bull');
  const fvgBear = zones.find((z) => z.kind === 'fvg_bear');
  const obBear = zones.find((z) => z.kind === 'ob_bear');
  const bsl = zones.filter((z) => z.kind === 'bsl' || z.kind === 'resistance').map((z) => z.price ?? 0).filter(Boolean).sort((a, b) => a - b);
  const ssl = zones.filter((z) => z.kind === 'ssl' || z.kind === 'support').map((z) => z.price ?? 0).filter(Boolean).sort((a, b) => b - a);

  const longZone = fvgBull || obBull;
  const shortZone = fvgBear || obBear;
  const lines: string[] = [`**${sym} (${tf})** · Price: \`${fmt(price)}\``];

  if (longZone && longZone.bottom != null && longZone.top != null) {
    const sl = ssl[0] ?? (obBull?.bottom != null ? obBull.bottom : longZone.bottom);
    const tp = bsl[0] ?? (obBear?.top != null ? obBear.top : longZone.top + Math.abs(longZone.top - sl) * 2);
    lines.push(`- **Long:** \`${fmt(Math.min(longZone.bottom, longZone.top))}–${fmt(Math.max(longZone.bottom, longZone.top))}\` (${longZone.label})`);
    lines.push(`- **SL:** \`${fmt(sl)}\` · **TP:** \`${fmt(tp)}\`${bsl[1] ? ` → \`${fmt(bsl[1])}\`` : ''}`);
  } else if (shortZone && shortZone.bottom != null && shortZone.top != null) {
    const sl = bsl[0] ?? shortZone.top;
    const tp = ssl[0] ?? shortZone.bottom;
    lines.push(`- **Short:** \`${fmt(Math.min(shortZone.bottom, shortZone.top))}–${fmt(Math.max(shortZone.bottom, shortZone.top))}\` (${shortZone.label})`);
    lines.push(`- **SL:** \`${fmt(sl)}\` · **TP:** \`${fmt(tp)}\``);
  }
  if (bsl.length || ssl.length) {
    const liqParts = [
      bsl.length ? `BSL \`${bsl.map(fmt).join(', ')}\`` : '',
      ssl.length ? `SSL \`${ssl.map(fmt).join(', ')}\`` : '',
    ].filter(Boolean);
    lines.push(`- **Liquidity:** ${liqParts.join(' · ')}`);
  }
  return lines.join('\n');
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
  if (bars.length < 15) return [];
  const lower = promptText.toLowerCase();
  const wantsLiq = /liq|liqud|bsl|ssl|sweep|pool|eqh|eql/.test(lower);
  const wantsOb = /ob|order\s*block|poi|smc|structure|bos|choch/.test(lower);
  const wantsFvg = /fvg|fair\s*value|imbalance|gap|poi|smc/.test(lower);
  const wantsSr = /s\/r|support|resistance/.test(lower);
  const wantsTrend = /trend|channel|break|mark|draw|setup|buy|sell|highlight|zone|point/.test(lower);
  const wantsFib = /fib|retrac|golden|0\.618|ote|mark|draw|setup|buy|sell|highlight|zone|point/.test(lower);
  const allModes = !wantsLiq && !wantsOb && !wantsFvg && !wantsSr && !wantsTrend && !wantsFib;

  const endTime = bars[bars.length - 1].time + 14 * tfMs;
  const lastIdx = bars.length - 1;
  const lookbackStart = Math.max(2, bars.length - 90);
  const avgRange =
    bars.slice(lookbackStart).reduce((s, b) => s + Math.max(0, b.high - b.low), 0) /
    Math.max(1, bars.length - lookbackStart);
  const curClose = bars[lastIdx].close;
  const zones: AiDrawingSpec[] = [];

  // 1. Confirmed fractal swing highs/lows (N=2) — prioritize un-swept Liquidity & EQH/EQL pools
  if (wantsLiq || wantsSr || allModes) {
    const swingHighs: CandleBar[] = [];
    const swingLows: CandleBar[] = [];
    for (let i = lookbackStart; i <= lastIdx - 2; i++) {
      const b = bars[i];
      if (
        b.high >= bars[i - 1].high &&
        b.high >= bars[i - 2].high &&
        b.high >= bars[i + 1].high &&
        b.high >= bars[i + 2].high
      ) {
        const swept = bars.slice(i + 1).some((x) => x.high > b.high);
        if (!swept) swingHighs.push(b);
      }
      if (
        b.low <= bars[i - 1].low &&
        b.low <= bars[i - 2].low &&
        b.low <= bars[i + 1].low &&
        b.low <= bars[i + 2].low
      ) {
        const swept = bars.slice(i + 1).some((x) => x.low < b.low);
        if (!swept) swingLows.push(b);
      }
    }
    const tol = Math.max(avgRange * 0.25, curClose * 0.0015);
    const hasEq = (arr: CandleBar[], target: CandleBar, field: 'high' | 'low') =>
      arr.some((other) => other.time !== target.time && Math.abs(other[field] - target[field]) <= tol);

    const bslCandidates = swingHighs
      .filter((b) => b.high > curClose)
      .sort((a, b) => {
        const ae = hasEq(swingHighs, a, 'high') ? 1 : 0;
        const be = hasEq(swingHighs, b, 'high') ? 1 : 0;
        return be !== ae ? be - ae : a.high - b.high;
      });
    const sslCandidates = swingLows
      .filter((b) => b.low < curClose)
      .sort((a, b) => {
        const ae = hasEq(swingLows, a, 'low') ? 1 : 0;
        const be = hasEq(swingLows, b, 'low') ? 1 : 0;
        return be !== ae ? be - ae : b.low - a.low;
      });

    for (const h of bslCandidates.slice(0, 2)) {
      const isEq = hasEq(swingHighs, h, 'high');
      zones.push({
        kind: wantsSr && !wantsLiq ? 'resistance' : 'bsl',
        label: wantsSr && !wantsLiq ? 'Resistance' : isEq ? 'EQH · BSL' : 'Buy-Side Liquidity',
        price: h.high,
        startTime: h.time,
        endTime,
      });
    }
    for (const l of sslCandidates.slice(0, 2)) {
      const isEq = hasEq(swingLows, l, 'low');
      zones.push({
        kind: wantsSr && !wantsLiq ? 'support' : 'ssl',
        label: wantsSr && !wantsLiq ? 'Support' : isEq ? 'EQL · SSL' : 'Sell-Side Liquidity',
        price: l.low,
        startTime: l.time,
        endTime,
      });
    }
    // Fallback if price is at an ATH/ATL with zero un-swept pivots on one side
    if (!zones.some((z) => z.kind === 'bsl' || z.kind === 'resistance')) {
      const peak = bars.slice(lookbackStart).reduce((m, b) => (b.high > m.high ? b : m), bars[lookbackStart]);
      zones.push({ kind: wantsSr && !wantsLiq ? 'resistance' : 'bsl', label: wantsSr && !wantsLiq ? 'Resistance' : 'Buy-Side Liquidity', price: peak.high, startTime: peak.time, endTime });
    }
    if (!zones.some((z) => z.kind === 'ssl' || z.kind === 'support')) {
      const trough = bars.slice(lookbackStart).reduce((m, b) => (b.low < m.low ? b : m), bars[lookbackStart]);
      zones.push({ kind: wantsSr && !wantsLiq ? 'support' : 'ssl', label: wantsSr && !wantsLiq ? 'Support' : 'Sell-Side Liquidity', price: trough.low, startTime: trough.time, endTime });
    }
  }

  // 2. Unmitigated Fair Value Gaps (3-candle imbalance, >= 0.2 * ATR, never filled afterward)
  if (wantsFvg || allModes) {
    const minGap = avgRange * 0.2;
    let foundBullFvg = false;
    let foundBearFvg = false;
    for (let i = lastIdx; i >= Math.max(3, lookbackStart + 2); i--) {
      const c1 = bars[i - 2];
      const c3 = bars[i];
      if (!foundBullFvg && c3.low > c1.high && c3.low - c1.high >= minGap) {
        const filled = bars.slice(i + 1).some((x) => x.low <= c1.high);
        if (!filled) {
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
      }
      if (!foundBearFvg && c3.high < c1.low && c1.low - c3.high >= minGap) {
        const filled = bars.slice(i + 1).some((x) => x.high >= c1.low);
        if (!filled) {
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
      }
      if (foundBullFvg && foundBearFvg) break;
    }
  }

  // 3. Unmitigated Displacement Order Blocks (last opposing candle before >= 1.2x avgRange impulse breaking structure)
  if (wantsOb || allModes) {
    let foundBullOb = false;
    let foundBearOb = false;
    for (let i = lastIdx - 2; i >= Math.max(4, lookbackStart); i--) {
      const ob = bars[i];
      const imp1 = bars[i + 1];
      const imp2 = bars[i + 2];
      const impRange = Math.max(imp1.high - imp1.low, Math.abs(imp2.close - imp1.open));
      if (impRange < avgRange * 1.15) continue;

      if (!foundBullOb && ob.close < ob.open && imp1.close > ob.high && imp2.close > imp1.open) {
        const mitigated = bars.slice(i + 2).some((x) => x.close < ob.low);
        if (!mitigated) {
          zones.push({
            kind: 'ob_bull',
            label: 'Bullish OB',
            top: Math.max(ob.open, ob.close),
            bottom: ob.low,
            startTime: ob.time,
            endTime,
          });
          foundBullOb = true;
        }
      }
      if (!foundBearOb && ob.close > ob.open && imp1.close < ob.low && imp2.close < imp1.open) {
        const mitigated = bars.slice(i + 2).some((x) => x.close > ob.high);
        if (!mitigated) {
          zones.push({
            kind: 'ob_bear',
            label: 'Bearish OB',
            top: ob.high,
            bottom: Math.min(ob.open, ob.close),
            startTime: ob.time,
            endTime,
          });
          foundBearOb = true;
        }
      }
      if (foundBullOb && foundBearOb) break;
    }
  }

  // 4. Native Trendline (last 2 major swing highs or lows) & Fib Retracement (major swing high ↔ low)
  const pivotHighs: CandleBar[] = [];
  const pivotLows: CandleBar[] = [];
  for (let i = lookbackStart; i <= lastIdx - 2; i++) {
    const b = bars[i];
    if (b.high >= bars[i - 1].high && b.high >= bars[i - 2].high && b.high >= bars[i + 1].high && b.high >= bars[i + 2].high) {
      pivotHighs.push(b);
    }
    if (b.low <= bars[i - 1].low && b.low <= bars[i - 2].low && b.low <= bars[i + 1].low && b.low <= bars[i + 2].low) {
      pivotLows.push(b);
    }
  }
  if ((wantsTrend || allModes) && pivotHighs.length >= 2) {
    const h1 = pivotHighs[pivotHighs.length - 2];
    const h2 = pivotHighs[pivotHighs.length - 1];
    zones.push({
      kind: 'trendline',
      label: h2.high < h1.high ? 'Downtrend Line' : 'Trendline',
      top: h1.high,
      bottom: h2.high,
      startTime: h1.time,
      endTime: h2.time,
    });
  }
  if ((wantsFib || allModes) && bars.length >= 20) {
    const win = bars.slice(Math.max(0, bars.length - 60));
    const hi = win.reduce((m, b) => (b.high > m.high ? b : m), win[0]);
    const lo = win.reduce((m, b) => (b.low < m.low ? b : m), win[0]);
    if (hi.time !== lo.time) {
      const startBar = hi.time < lo.time ? hi : lo;
      const endBar = hi.time < lo.time ? lo : hi;
      zones.push({
        kind: 'fib',
        label: 'Fib Retracement',
        top: startBar === hi ? hi.high : lo.low,
        bottom: endBar === lo ? lo.low : hi.high,
        startTime: startBar.time,
        endTime: endBar.time,
      });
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
  const [cellEls, setCellEls] = useState<HTMLElement[]>([]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const sync = () => {
      const list = Array.from(root.querySelectorAll<HTMLElement>('.vela-cell'));
      setCellEls((prev) => {
        if (prev.length === list.length && prev.every((el, i) => el === list[i])) return prev;
        return list;
      });
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);

  useEffect(() => {
    const prevHtml = document.documentElement.style.overflow;
    const prevBody = document.body.style.overflow;
    const prevHtmlH = document.documentElement.style.height;
    const prevBodyH = document.body.style.height;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.documentElement.style.height = '100dvh';
    document.body.style.height = '100dvh';
    return () => {
      document.documentElement.style.overflow = prevHtml;
      document.body.style.overflow = prevBody;
      document.documentElement.style.height = prevHtmlH;
      document.body.style.height = prevBodyH;
    };
  }, []);

  useEffect(() => {
    const onOpenSettings = () => setSettingsOpen(true);
    window.addEventListener('tv-open-settings-modal', onOpenSettings);
    return () => window.removeEventListener('tv-open-settings-modal', onOpenSettings);
  }, []);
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
  const [journalOpen, setJournalOpen] = useState<boolean>(false);
  const [journalWidth, setJournalWidth] = useState<number>(780);
  const journalAsideRef = useRef<HTMLElement | null>(null);
  const journalIframeRef = useRef<HTMLIFrameElement | null>(null);
  const [watchlistOpen, setWatchlistOpen] = useState<boolean>(false);
  const [objectTreeOpen, setObjectTreeOpen] = useState<boolean>(false);
  const [alertsPanelOpen, setAlertsPanelOpen] = useState<boolean>(false);
  const syncOptsRef = useRef({ Symbol: true, Interval: false, Crosshair: true, Time: false, 'Date range': false });
  useEffect(() => {
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<Record<string, boolean>>).detail;
      if (detail) syncOptsRef.current = { ...syncOptsRef.current, ...detail };
    };
    window.addEventListener('tv-sync-opts', onSync);
    return () => window.removeEventListener('tv-sync-opts', onSync);
  }, []);

  // Multi-chart layout sync: propagate active symbol/interval to sibling cells
  useEffect(() => {
    const ws = wsRef.current as unknown as { cells?: Array<{ chart?: { setMarket?: (m: { symbol?: string; timeframe?: string }) => unknown } }> } | null;
    if (!ws?.cells || ws.cells.length < 2) return;
    const routed = routeVelaSymbol(activeSymbol);
    for (const cell of ws.cells) {
      if (!cell?.chart?.setMarket) continue;
      if (syncOptsRef.current.Symbol) void cell.chart.setMarket({ symbol: routed });
      if (syncOptsRef.current.Interval) void cell.chart.setMarket({ timeframe: activeTimeframe });
    }
  }, [activeSymbol, activeTimeframe]);

  // Auto-save & restore drawings per symbol via /api/charts/state?kind=drawings
  useEffect(() => {
    let cancelled = false;
    let lastJson = '';
    const key = activeSymbol.replace(/[^a-zA-Z0-9_-]/g, '_').toUpperCase() || 'DEFAULT';
    const restore = async () => {
      try {
        const res = await fetch(`/api/charts/state?kind=drawings&key=${encodeURIComponent(key)}`);
        if (!res.ok || cancelled) return;
        const j = await res.json();
        const items = Array.isArray(j?.items) ? j.items : [];
        if (!items.length || cancelled) return;
        const ch = wsRef.current?.chart as unknown as {
          drawings?: { all?: () => unknown[]; add?: (d: unknown) => unknown };
        } | undefined;
        if (!ch?.drawings?.add) return;
        if ((ch.drawings.all?.() ?? []).length === 0) {
          for (const d of items) {
            try { ch.drawings.add(d); } catch { /* ignore invalid shape */ }
          }
          lastJson = JSON.stringify(ch.drawings.all?.() ?? []);
        }
      } catch { /* ignore */ }
    };
    const t = window.setTimeout(() => void restore(), 1200);
    const saveTimer = window.setInterval(() => {
      try {
        const ch = wsRef.current?.chart as unknown as { drawings?: { all?: () => unknown[] } } | undefined;
        const list = ch?.drawings?.all?.();
        if (!Array.isArray(list)) return;
        const json = JSON.stringify(list);
        if (json === lastJson) return;
        lastJson = json;
        void fetch('/api/charts/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: 'drawings', key, items: list }),
        }).catch(() => {});
      } catch { /* ignore */ }
    }, 3000);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
      window.clearInterval(saveTimer);
    };
  }, [activeSymbol]);
  useEffect(() => {
    const open = () => {
      setWatchlistOpen(false);
      setObjectTreeOpen(true);
    };
    window.addEventListener('tv-open-object-tree', open);
    return () => window.removeEventListener('tv-open-object-tree', open);
  }, []);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [symbolSearchOpen, setSymbolSearchOpen] = useState<boolean>(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; price: number | null; indicators: number } | null>(null);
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
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const autoScrollRef = useRef(true);
  const [selectedAgent, setSelectedAgent] = useState<'Chart Agent' | 'Portfolio Manager' | 'Quant Analyst' | 'Risk Manager'>('Portfolio Manager');
  const [selectedDepth, setSelectedDepth] = useState<'auto' | 'fast' | 'deep'>('auto');
  const [agentMenuOpen, setAgentMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [gearMenuOpen, setGearMenuOpen] = useState(false);
  const [autoDraw, setAutoDraw] = useState(true);
  const [showSteps, setShowSteps] = useState(true);
  const [attachedFile, setAttachedFile] = useState<{ name: string; content: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cursors, setCursors] = useState<
    Array<AgentCursorState & { id: string; originX?: number; originY?: number; drawing?: boolean; isLine?: boolean }>
  >([]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const ws = new VelaWorkspace(el, {
      layout: '1',
      symbol: routeVelaSymbol(initialVelaSymbol),
      timeframe: '15',
      providers: {
        binance: () => {
          const base = new BinanceProvider();
          const mapTf = (tf: string): string => {
            const s = tf.trim().toLowerCase();
            if (s === '1' || s === '1m') return '1m';
            if (s === '3' || s === '3m') return '3m';
            if (s === '5' || s === '5m') return '5m';
            if (s === '15' || s === '15m') return '15m';
            if (s === '30' || s === '30m') return '30m';
            if (s === '60' || s === '1h') return '1h';
            if (s === '120' || s === '2h') return '2h';
            if (s === '240' || s === '4h') return '4h';
            if (s === '360' || s === '6h') return '6h';
            if (s === '480' || s === '8h') return '8h';
            if (s === '720' || s === '12h') return '12h';
            if (s === 'd' || s === '1d') return '1d';
            if (s === 'w' || s === '1w') return '1w';
            if (s === 'm' || s === '1mo') return '1M';
            return '15m';
          };
          const intervalMsMap: Record<string, number> = {
            '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000,
            '30m': 1_800_000, '1h': 3_600_000, '2h': 7_200_000, '4h': 14_400_000,
            '6h': 21_600_000, '8h': 28_800_000, '12h': 43_200_000,
            '1d': 86_400_000, '1w': 604_800_000, '1M': 2_592_000_000,
          };
          const origGetBars = base.getBars.bind(base);
          base.getBars = async (ticker, timeframe, range) => {
            const clean = ticker.replace(/^binance:/i, '').trim().toUpperCase();
            if (clean.endsWith('.P')) return origGetBars(ticker, timeframe, range);
            const interval = mapTf(timeframe);
            const stepMs = intervalMsMap[interval] ?? 900_000;
            const totalPages = interval === '1d' || interval === '1w' || interval === '1M' ? 10 : 25;
            const batchSize = 5;
            const now = Date.now();
            const collected: Array<{ time: number; open: number; high: number; low: number; close: number; volume: number }> = [];
            let reachedStart = false;

            for (let startPage = 0; startPage < totalPages && !reachedStart; startPage += batchSize) {
              const count = Math.min(batchSize, totalPages - startPage);
              const results = await Promise.all(
                Array.from({ length: count }, async (_, offset) => {
                  const p = startPage + offset;
                  const endTime = now - p * 1000 * stepMs;
                  try {
                    const url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(clean)}&interval=${interval}&limit=1000&endTime=${Math.floor(endTime)}`;
                    const res = await fetch(url);
                    if (!res.ok) return null;
                    const rows = (await res.json()) as Array<Array<string | number>>;
                    return Array.isArray(rows) ? rows : null;
                  } catch {
                    return null;
                  }
                }),
              );
              for (const rows of results) {
                if (!rows || rows.length === 0) {
                  reachedStart = true;
                  continue;
                }
                for (const r of rows) {
                  collected.push({
                    time: Number(r[0]),
                    open: Number(r[1]),
                    high: Number(r[2]),
                    low: Number(r[3]),
                    close: Number(r[4]),
                    volume: Number(r[5]),
                  });
                }
                if (rows.length < 1000) reachedStart = true;
              }
            }
            if (collected.length === 0) return origGetBars(ticker, timeframe, range);
            const byTime = new Map<number, (typeof collected)[number]>();
            for (const b of collected) byTime.set(b.time, b);
            const sorted = [...byTime.values()].sort((a, b) => a.time - b.time);
            if (typeof window !== 'undefined' && sorted.length > 0) {
              (window as unknown as { __tvLastBars?: Array<{ t: number }>; __tvLastBarStepMs?: number }).__tvLastBars =
                sorted.slice(-200).map((b) => ({ t: b.time }));
              (window as unknown as { __tvLastBarStepMs?: number }).__tvLastBarStepMs = stepMs;
            }
            return sorted;
          };
          return base;
        },
        yahoo: () => new YahooProvider(),
      },
      live: true,
      theme,
      timezone: 'Asia/Kolkata',
      persist: true,
      autofocus: false,
      bars: 1000,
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
    // Remove legacy static order hline drawings & degenerate zero-height fib drawings.
    window.setTimeout(() => {
      try {
        const dw = ws.chart.drawings as unknown as {
          all?: () => Array<{ id?: string; type?: string; text?: { value?: string }; anchors?: Array<{ time: number; price: number }> }>;
          remove?: (id: string) => void;
        };
        const legacyRe = /^(BUY|SELL)\s+[\d.,]+\s+(Market|Limit|Stop)$|^(TP|SL)\s+[+-][\d.,]+\s+USD$/;
        for (const item of dw.all?.() ?? []) {
          if (!item.id) continue;
          if (item.type === 'hline' && legacyRe.test((item.text?.value ?? '').trim())) {
            dw.remove?.(item.id);
          } else if (item.type === 'fibretracement' && Array.isArray(item.anchors) && item.anchors.length >= 2) {
            const [a1, a2] = item.anchors;
            if (Math.abs(a1.price - a2.price) < 0.5 || Math.abs(a1.time - a2.time) < 1000) {
              dw.remove?.(item.id);
            }
          }
        }
      } catch { /* ignore */ }
    }, 600);
    try {
      (ws.chart as unknown as { registerEngine?: (lang: string, engine: unknown) => void }).registerEngine?.(
        'pine',
        new PineEngine(),
      );
      // Restore saved Pine scripts from DB/local & auto-mount active scripts once bars are loaded
      void syncScriptsFromDb().then((scripts) => {
        if (wsRef.current !== ws) return;
        const activeScripts = scripts.filter((sc) => sc.active !== false && sc.code);
        if (activeScripts.length === 0) return;

        let attempts = 0;
        const mountWhenReady = () => {
          if (wsRef.current !== ws) return;
          try {
            const ch = ws.chart as unknown as {
              runScript?: (src: string) => Promise<unknown> | unknown;
              getBars?: () => unknown[];
              data?: { bars?: unknown[] };
            };
            if (!ch?.runScript) return;
            const barCount = (ch.getBars?.()?.length ?? 0) || (ch.data?.bars?.length ?? 0);
            if (barCount < 1 && attempts < 16) {
              attempts += 1;
              window.setTimeout(mountWhenReady, 400);
              return;
            }
            for (const sc of activeScripts) {
              try {
                void ch.runScript(sc.code);
              } catch { /* ignore compile error on auto-restore */ }
            }
          } catch { /* ignore if workspace was destroyed during React StrictMode remount */ }
        };
        window.setTimeout(mountWhenReady, 300);
      });
    } catch { /* ignore */ }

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
          borderVisible: false,
          borderUpColor: '#089981',
          borderDownColor: '#f23645',
          wickVisible: true,
          wickUpColor: '#089981',
          wickDownColor: '#f23645',
        },
        candle: {
          bodyVisible: true,
          borderVisible: false,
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

  // TradingView Chart API bridge (`window.__tvChartApi` + `tv-chart-action` event)
  useEffect(() => {
    const executeActionById = (actionId: string) => {
      const ch = wsRef.current?.chart as unknown as {
        setVisibleRange?: (r: { from: number; to: number }) => void;
        getVisibleRange?: () => { from: number; to: number } | null;
        renderer?: { set?: (opts: Record<string, unknown>) => void };
        undo?: () => void;
        redo?: () => void;
        drawings?: { clear?: () => void };
        removeAllIndicators?: () => void;
      } | null;
      const win = window as unknown as { __tvLastBars?: Array<{ t?: number }>; __tvLastBarStepMs?: number };
      const resetChart = () => {
        try { ch?.renderer?.set?.({ autoScale: true }); } catch {}
        const cached = (win.__tvLastBars ?? []).filter((b) => typeof b.t === 'number' && Number.isFinite(b.t));
        const stepMs = win.__tvLastBarStepMs || timeframeMs(activeTimeframe);
        const last = cached.length > 0 ? cached[cached.length - 1].t! : Date.now();
        ch?.setVisibleRange?.({ from: last - 130 * stepMs, to: last + 10 * stepMs });
      };
      switch (actionId) {
        case 'chartReset':
        case 'timeScaleReset':
          resetChart();
          break;
        case 'chartProperties':
        case 'scalesProperties':
          window.dispatchEvent(new CustomEvent('tv-open-settings-modal'));
          break;
        case 'insertIndicator':
          window.dispatchEvent(new CustomEvent('tv-open-indicators-modal'));
          break;
        case 'symbolSearch':
          window.dispatchEvent(new CustomEvent('tv-open-symbol-search'));
          break;
        case 'compareOrAdd':
          window.dispatchEvent(new CustomEvent('tv-open-compare-modal'));
          break;
        case 'paneObjectTree':
          window.dispatchEvent(new CustomEvent('tv-open-object-tree'));
          break;
        case 'undo':
          ch?.undo?.();
          break;
        case 'redo':
          ch?.redo?.();
          break;
        case 'showCountdown':
          ch?.renderer?.set?.({ countdown: true });
          break;
        case 'showSeriesLastValue':
          ch?.renderer?.set?.({ priceLabel: true });
          break;
        case 'showStudyLastValue':
          ch?.renderer?.set?.({ indicatorValueLabels: true });
          break;
        case 'showStudyPlotNamesAction':
          ch?.renderer?.set?.({ indicatorNameLabels: true });
          break;
        case 'scaleSeriesOnly':
          ch?.renderer?.set?.({ scalePriceOnly: true });
          break;
        case 'paneRemoveAllStudiesDrawingTools':
          ch?.drawings?.clear?.();
          ch?.removeAllIndicators?.();
          break;
        default:
          break;
      }
    };

    const api = {
      executeActionById,
      symbol: () => activeSymbol,
      resolution: () => activeTimeframe,
      getVisibleRange: () => {
        const ch = wsRef.current?.chart as unknown as { getVisibleRange?: () => { from: number; to: number } | null } | null;
        return ch?.getVisibleRange?.() ?? null;
      },
      setVisibleRange: (range: { from: number; to?: number }, opts?: { applyDefaultRightMargin?: boolean }) => {
        const ch = wsRef.current?.chart as unknown as { setVisibleRange?: (r: { from: number; to: number }) => void } | null;
        const stepMs = (window as unknown as { __tvLastBarStepMs?: number }).__tvLastBarStepMs || timeframeMs(activeTimeframe);
        const to = range.to ?? Date.now();
        ch?.setVisibleRange?.({ from: range.from, to: opts?.applyDefaultRightMargin ? to + 10 * stepMs : to });
      },
      applyOverrides: (overrides: Record<string, unknown>) => {
        const ch = wsRef.current?.chart as unknown as { renderer?: { set?: (o: Record<string, unknown>) => void } } | null;
        ch?.renderer?.set?.(overrides);
      },
      closePopupsAndDialogs: () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      },
      getEntityValues: () => {
        const win = window as unknown as { __tvLastBars?: Array<{ t: number }> };
        const last = win.__tvLastBars?.[win.__tvLastBars.length - 1] ?? null;
        return {
          symbol: activeSymbol,
          resolution: activeTimeframe,
          lastBarTime: last?.t ?? null,
        };
      },
      getTimezoneApi: () => ({
        getTimezone: () => (wsRef.current as unknown as { timezone?: string } | null)?.timezone ?? 'Asia/Kolkata',
        setTimezone: (tz: string) => {
          wsRef.current?.setTimezone(tz);
        },
      }),
      getPriceScaleApi: () => ({
        setAutoScale: (on: boolean) => {
          const ch = wsRef.current?.chart as unknown as { renderer?: { set?: (o: Record<string, unknown>) => void } } | null;
          ch?.renderer?.set?.({ autoScale: Boolean(on) });
        },
        setMode: (mode: 0 | 1 | 2 | 3) => {
          const map = ['normal', 'log', 'percent', 'indexed'] as const;
          const ch = wsRef.current?.chart as unknown as { renderer?: { set?: (o: Record<string, unknown>) => void } } | null;
          ch?.renderer?.set?.({ scaleMode: map[mode] ?? 'normal' });
        },
      }),
      setTimeFrame: (tf: { res?: string; days?: number }) => {
        const ws = wsRef.current;
        if (!ws) return;
        const ch = ws.chart as unknown as {
          setMarket?: (m: { timeframe?: string }) => Promise<unknown> | unknown;
          setVisibleRange?: (r: { from: number; to: number }) => void;
        };
        if (tf.res) void ch.setMarket?.({ timeframe: tf.res });
        if (tf.days && ch.setVisibleRange) {
          const now = Date.now();
          ch.setVisibleRange({ from: now - tf.days * 86_400_000, to: now + 86_400_000 * 0.1 });
        }
      },
      createStudy: (type: string, inputs?: Record<string, unknown>) => {
        const ch = wsRef.current?.chart as unknown as { addIndicator?: (t: string, opts?: Record<string, unknown>) => unknown } | null;
        return ch?.addIndicator?.(type, inputs) ?? null;
      },
      removeAllStudies: () => {
        const ch = wsRef.current?.chart as unknown as { removeAllIndicators?: () => void } | null;
        ch?.removeAllIndicators?.();
      },
      getAllShapes: () => {
        const dw = wsRef.current?.chart.drawings as unknown as { all?: () => unknown[] } | undefined;
        return dw?.all?.() ?? [];
      },
      removeEntity: (id: string) => {
        const dw = wsRef.current?.chart.drawings as unknown as { remove?: (id: string) => void } | undefined;
        dw?.remove?.(id);
      },
      removeAllShapes: () => {
        const dw = wsRef.current?.chart.drawings as unknown as { clear?: () => void } | undefined;
        dw?.clear?.();
      },
      takeClientScreenshot: async () => {
        const canvas = containerRef.current?.querySelector('canvas') as HTMLCanvasElement | null;
        return canvas;
      },
      watermark: () => ({
        setVisible: (on: boolean) => {
          const ch = wsRef.current?.chart as unknown as { renderer?: { set?: (o: Record<string, unknown>) => void } } | null;
          ch?.renderer?.set?.({ watermark: Boolean(on) });
        },
        setColor: (color: string) => {
          const ch = wsRef.current?.chart as unknown as { renderer?: { set?: (o: Record<string, unknown>) => void } } | null;
          ch?.renderer?.set?.({ watermarkColor: color });
        },
      }),
      takeClientScreenshot: async () => {
        const canvas = containerRef.current?.querySelector('canvas') as HTMLCanvasElement | null;
        return canvas;
      },
      watermark: () => ({
        setVisible: (on: boolean) => {
          const ch = wsRef.current?.chart as unknown as { renderer?: { set?: (o: Record<string, unknown>) => void } } | null;
          ch?.renderer?.set?.({ watermark: Boolean(on) });
        },
        setColor: (color: string) => {
          const ch = wsRef.current?.chart as unknown as { renderer?: { set?: (o: Record<string, unknown>) => void } } | null;
          ch?.renderer?.set?.({ watermarkColor: color });
        },
      }),
    };
    (window as unknown as { __tvChartApi?: typeof api }).__tvChartApi = api;
    const onAction = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (typeof id === 'string') executeActionById(id);
    };
    window.addEventListener('tv-chart-action', onAction);
    return () => {
      window.removeEventListener('tv-chart-action', onAction);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSymbol, activeTimeframe]);

  useEffect(() => {
    const ws = wsRef.current;
    if (!ws) return;
    const nextSym = resolveVelaSymbol(symbol);
    try {
      const currentSym = ws.chart.market?.symbol;
      const cleanCurrent = currentSym?.includes(':') ? currentSym.split(':')[1] : currentSym;
      if (nextSym && cleanCurrent !== nextSym) {
        void ws.chart.setMarket({ symbol: routeVelaSymbol(nextSym) });
        setActiveSymbol(nextSym);
      }
    } catch {
      // Ignore
    }
  }, [symbol]);

  useEffect(() => {
    if (chatScrollRef.current && autoScrollRef.current) {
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

      const targetPrice =
        spec.price ??
        (spec.top != null && spec.bottom != null ? (spec.top + spec.bottom) / 2 : bars[bars.length - 1].close);
      const targetTime = spec.startTime ?? bars[Math.max(0, bars.length - 20)].time;

      // Use real Vela visible time range & priceToY so arrows land precisely on the candle high/low wick
      const ch = wsRef.current?.chart as unknown as {
        getVisibleRange?: () => { from: number; to: number } | null;
      } | null;
      const vr = ch?.getVisibleRange?.();
      const rangeFrom = vr && Number.isFinite(vr.from) ? vr.from : bars[0].time;
      const rangeTo = vr && Number.isFinite(vr.to) && vr.to > rangeFrom ? vr.to : bars[bars.length - 1].time;

      const xRatio =
        rangeTo > rangeFrom
          ? Math.min(0.95, Math.max(0.06, (targetTime - rangeFrom) / (rangeTo - rangeFrom)))
          : 0.65;
      const p2y = priceToYRef.current;
      const exactY = p2y ? p2y(targetPrice) : NaN;
      const minLow = Math.min(...bars.map((b) => b.low));
      const maxHigh = Math.max(...bars.map((b) => b.high));
      const fallbackY =
        plotTop +
        (maxHigh > minLow
          ? Math.min(0.92, Math.max(0.08, (maxHigh - targetPrice) / (maxHigh - minLow)))
          : 0.5) *
          (plotBottom - plotTop);

      return {
        x: Math.round(plotLeft + xRatio * (plotRight - plotLeft)),
        y: Math.round(Number.isFinite(exactY) ? Math.max(24, Math.min(heightPx - 36, exactY)) : fallbackY),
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

      // Spawn Liveblocks-style multiplayer AI agent cursors working simultaneously across the chart
      const boxRect = chartBoxRef.current?.getBoundingClientRect();
      const startW = boxRect?.width ?? 760;
      const startH = boxRect?.height ?? 420;
      const agentNameFor = (kind: AiDrawingSpec['kind']) => {
        if (kind === 'bsl' || kind === 'ssl') return 'Liquidity';
        if (kind === 'ob_bull' || kind === 'ob_bear') return 'Order Block';
        if (kind === 'fvg_bull' || kind === 'fvg_bear') return 'FVG';
        if (kind === 'support' || kind === 'resistance') return 'S/R';
        if (kind === 'trendline') return 'Trendline';
        if (kind === 'fib') return 'Fib';
        return 'Structure';
      };
      const spawn = specs.map((spec, idx) => {
        const s = styleForKind(spec.kind);
        const coords = computeCursorCoords(spec, bars);
        const dragEndX = Math.min(startW - 96, Math.max(coords.x + 80, startW * 0.82));
        const dragEndY = s.isLine ? coords.y : Math.min(startH - 54, coords.y + 34);
        return {
          id: `c-${Date.now()}-${idx}`,
          spec,
          style: s,
          agentName: agentNameFor(spec.kind),
          targetX: coords.x,
          targetY: coords.y,
          dragEndX: Math.round(dragEndX),
          dragEndY: Math.round(dragEndY),
          startX: Math.round(startW * (0.14 + (idx % 4) * 0.2)),
          startY: Math.round(startH * (0.16 + (idx % 3) * 0.24)),
          delay: idx * 240,
        };
      });

      setCursors(
        spawn.map((c) => ({
          id: c.id,
          visible: true,
          x: c.startX,
          y: c.startY,
          label: `${c.agentName} · Scanning`,
          color: c.style.lineColor,
          pulsing: false,
        })),
      );
      await sleep(70);

      await Promise.all(
        spawn.map(async (c) => {
          await sleep(c.delay);
          // Stage 1: Crisp fast glide onto exact candle OHLC high/low wick
          setCursors((prev) =>
            prev.map((cur) =>
              cur.id === c.id
                ? { ...cur, x: c.targetX, y: c.targetY, label: `${c.agentName} · ${c.spec.label}` }
                : cur,
            ),
          );
          await sleep(900);
          setCursors((prev) =>
            prev.map((cur) => (cur.id === c.id ? { ...cur, pulsing: true } : cur)),
          );
          await sleep(350);
          // Activate CursorCraft live guide box/line from the locked anchor as the cursor drags
          setCursors((prev) =>
            prev.map((cur) =>
              cur.id === c.id
                ? { ...cur, originX: c.targetX, originY: c.targetY, drawing: true, isLine: c.style.isLine || c.spec.kind === 'trendline' }
                : cur,
            ),
          );

          const { spec, style: s } = c;
          const t1 = spec.startTime ?? defaultStart;
          const t2 = spec.endTime ?? defaultEnd;
          const p1 = Number(spec.kind === 'trendline' || spec.kind === 'fib' ? spec.top : spec.top ?? spec.price);
          const p2 = Number(spec.kind === 'trendline' || spec.kind === 'fib' ? spec.bottom : spec.bottom ?? spec.price);

          const stretchDrawing = (
            id: string | undefined,
            anchorStart: { time: number; price: number },
            anchorEnd: { time: number; price: number },
          ): Promise<void> =>
            new Promise((resolve) => {
              if (!id) { resolve(); return; }
              const duration = 2600;
              const startAt = performance.now();
              const frame = (now: number) => {
                const raw = Math.min(1, (now - startAt) / duration);
                const ease = 1 - Math.pow(1 - raw, 3);
                const curT = anchorStart.time + (anchorEnd.time - anchorStart.time) * ease;
                const curP = anchorStart.price + (anchorEnd.price - anchorStart.price) * ease;
                const curX = Math.round(c.targetX + (c.dragEndX - c.targetX) * ease);
                const curY = Math.round(c.targetY + (c.dragEndY - c.targetY) * ease);
                try {
                  chart.drawings.update(id, {
                    anchors: [anchorStart, { time: curT, price: curP }],
                  });
                } catch { /* ignore */ }
                setCursors((prev) =>
                  prev.map((cur) => (cur.id === c.id ? { ...cur, x: curX, y: curY } : cur)),
                );
                if (raw < 1) {
                  requestAnimationFrame(frame);
                } else {
                  resolve();
                }
              };
              requestAnimationFrame(frame);
            });

          if (spec.kind === 'trendline' && Number.isFinite(p1) && Number.isFinite(p2)) {
            const dw = chart.drawings.add('trendline', {
              anchors: [{ time: t1, price: p1 }, { time: t1, price: p1 }],
              style: { lineColor: s.lineColor, lineWidth: 2, lineStyle: 'solid' },
              text: { value: spec.label, color: s.lineColor, size: 'small', bold: true },
            });
            if (dw?.id) {
              aiDrawingIdsRef.current.push(dw.id);
              added += 1;
              setAiDrawCount(aiDrawingIdsRef.current.length);
              await stretchDrawing(dw.id, { time: t1, price: p1 }, { time: t2, price: p2 });
            }
          } else if (spec.kind === 'fib' && Number.isFinite(p1) && Number.isFinite(p2)) {
            const initT = t1 + (t2 - t1) * 0.12;
            const initP = p1 + (p2 - p1) * 0.12;
            const dw = chart.drawings.add('fibretracement', {
              anchors: [{ time: t1, price: p1 }, { time: initT, price: initP }],
              style: { lineColor: s.lineColor, lineWidth: 1, bgOpacity: 0.06 },
            });
            if (dw?.id) {
              aiDrawingIdsRef.current.push(dw.id);
              added += 1;
              setAiDrawCount(aiDrawingIdsRef.current.length);
              await stretchDrawing(dw.id, { time: t1, price: p1 }, { time: t2, price: p2 });
            }
          } else if (spec.kind === 'bsl' || spec.kind === 'ssl') {
            const price = Number(spec.price ?? spec.top ?? spec.bottom);
            if (Number.isFinite(price)) {
              const initT = t1 + (t2 - t1) * 0.15;
              const dw = chart.drawings.add('liquidity', {
                anchors: [{ time: t1, price }, { time: initT, price }],
                style: {
                  lineColor: s.lineColor,
                  lineWidth: 1.5,
                  lineStyle: 'dashed',
                },
                text: {
                  value: spec.label,
                  color: s.lineColor,
                  size: 'small',
                  bold: true,
                },
              });
              if (dw?.id) {
                aiDrawingIdsRef.current.push(dw.id);
                added += 1;
                setAiDrawCount(aiDrawingIdsRef.current.length);
                await stretchDrawing(dw.id, { time: t1, price }, { time: t2, price });
              }
            }
          } else if (s.isLine) {
            const price = Number(spec.price ?? spec.top ?? spec.bottom);
            if (Number.isFinite(price)) {
              const dw = chart.drawings.add('hline', {
                anchors: [{ time: t1, price }],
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
                setAiDrawCount(aiDrawingIdsRef.current.length);
              }
            }
          } else if (Number.isFinite(p1) && Number.isFinite(p2)) {
            const highPrice = Math.max(p1, p2);
            const lowPrice = Math.min(p1, p2);
            const toolType =
              spec.kind === 'ob_bull' || spec.kind === 'ob_bear'
                ? 'orderblock'
                : spec.kind === 'fvg_bull' || spec.kind === 'fvg_bear'
                  ? 'fairvaluegap'
                  : 'box';
            const initT = t1 + (t2 - t1) * 0.12;
            const dw = chart.drawings.add(toolType, {
              anchors: [
                { time: t1, price: highPrice },
                { time: initT, price: lowPrice },
              ],
              style: {
                lineColor: s.lineColor,
                lineWidth: 1,
                lineStyle: 'solid',
                fillColor: s.fillColor,
                fillOpacity: 0.08,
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
              setAiDrawCount(aiDrawingIdsRef.current.length);
              await stretchDrawing(dw.id, { time: t1, price: highPrice }, { time: t2, price: lowPrice });
            }
          }

          // Mark agent finished & drop temporary guide
          setCursors((prev) =>
            prev.map((cur) =>
              cur.id === c.id
                ? { ...cur, pulsing: false, drawing: false, label: `${c.agentName} ✓` }
                : cur,
            ),
          );
          await sleep(450);
        }),
      );

      await sleep(850);
      setCursors([]);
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

    // Real tool action: auto-place requested indicators on the chart (e.g. "Add 100 and 200ema and RSI and macd")
    const wantsAddStudy = /\b(add|put|plot|show|apply|enable|insert|load|place)\b/i.test(query);
    if (wantsAddStudy && !/\b(order\s*block|fvg|fair\s*value|bos|choch|liquidity|trendline|fib|smc|zone)\b/i.test(query)) {
      const ch = wsRef.current?.chart as unknown as {
        addIndicator?: (type: string, opts?: Record<string, unknown>) => unknown;
      } | null;
      const toAdd: Array<{ type: string; label: string; setting: string; opts?: Record<string, unknown> }> = [];
      const emaNums = [...query.matchAll(/\b(\d{1,3})\s*(?:and\s+\d{1,3}\s*)?ema\b/gi)].map((m) => Number(m[1]));
      const multiEma = query.match(/\b(\d{1,3})\s*(?:,|and|&|\+)\s*(\d{1,3})\s*ema\b/i);
      const emaLengths = [...new Set([...(multiEma ? [Number(multiEma[1]), Number(multiEma[2])] : []), ...emaNums].filter((n) => n >= 2 && n <= 500))];
      if (emaLengths.length > 0) {
        for (const len of emaLengths) toAdd.push({ type: 'ema', label: 'EMA (overlay)', setting: `Length ${len}`, opts: { length: len } });
      } else if (/\bema\b/i.test(query)) {
        toAdd.push({ type: 'ema', label: 'EMA (overlay)', setting: 'Length 20', opts: { length: 20 } });
      }
      const smaMatch = query.match(/\b(\d{1,3})\s*(?:sma|ma)\b/i);
      if (smaMatch) {
        const len = Number(smaMatch[1]);
        toAdd.push({ type: 'sma', label: 'SMA (overlay)', setting: `Length ${len}`, opts: { length: len } });
      } else if (/\bsma\b/i.test(query)) {
        toAdd.push({ type: 'sma', label: 'SMA (overlay)', setting: 'Length 50', opts: { length: 50 } });
      }
      if (/\brsi\b/i.test(query)) toAdd.push({ type: 'rsi', label: 'RSI', setting: '14 (default)', opts: { length: 14 } });
      if (/\bmac\s*d\b/i.test(query)) toAdd.push({ type: 'macd', label: 'MACD', setting: '12 / 26 / 9 (default)' });
      if (/\b(bollinger|bb)\b/i.test(query)) toAdd.push({ type: 'bb', label: 'Bollinger Bands', setting: '20, 2 (default)' });
      if (/\bvwap\b/i.test(query)) toAdd.push({ type: 'vwap', label: 'VWAP (overlay)', setting: 'Session' });
      if (/\batr\b/i.test(query)) toAdd.push({ type: 'atr', label: 'ATR', setting: '14 (default)' });
      if (/\bstoch/i.test(query)) toAdd.push({ type: 'stoch', label: 'Stochastic', setting: '14, 3, 3' });
      if (/\badx\b/i.test(query)) toAdd.push({ type: 'adx', label: 'ADX', setting: '14 (default)' });
      if (/\bsupertrend\b/i.test(query)) toAdd.push({ type: 'supertrend', label: 'Supertrend', setting: '10, 3' });
      if (/\bichimoku\b/i.test(query)) toAdd.push({ type: 'ichimoku', label: 'Ichimoku Cloud', setting: '9 / 26 / 52' });
      if (/\bvolume\b/i.test(query)) toAdd.push({ type: 'volume', label: 'Volume', setting: 'Default' });

      if (toAdd.length > 0 && ch?.addIndicator) {
        const rows: string[] = [];
        let okCount = 0;
        for (const item of toAdd) {
          let ok = false;
          try {
            const res = ch.addIndicator(item.type, item.opts);
            ok = res !== null && res !== undefined && res !== false;
          } catch {
            ok = false;
          }
          if (ok) okCount += 1;
          rows.push(`| ${item.label} | ${item.setting} | ${ok ? 'Added' : 'Unavailable'} |`);
        }
        const cleanSym = activeSymbol.replace(/^.*:/, '').replace(/\.(NS|BO|P)$/, '');
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content:
              `Done — **${okCount}/${toAdd.length}** stud${toAdd.length === 1 ? 'y is' : 'ies are'} live on your **${cleanSym} ${activeTimeframe}** chart:\n\n` +
              `| Study | Setting | Status |\n| --- | --- | --- |\n${rows.join('\n')}`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        return;
      }
    }

    // Real tool action: delete / clear / remove drawings when asked (never re-draw!)
    if (/\b(delete|clear|remove|erase|wipe|clean)\b.*\b(zone|zones|drawing|drawings|line|lines|marking|markings|ob|fvg|fib|chart|all)\b|\b(clear|delete|remove)\s+all\b/i.test(query)) {
      const removed = aiDrawingIdsRef.current.length;
      handleClearAiDrawings();
      try {
        const dw = wsRef.current?.chart?.drawings as unknown as {
          all?: () => Array<{ id?: string }>;
          remove?: (id: string) => void;
        };
        let extra = 0;
        if (/\ball\b/i.test(query) && dw?.all && dw?.remove) {
          for (const item of dw.all()) {
            if (item.id) {
              dw.remove(item.id);
              extra += 1;
            }
          }
        }
        const total = Math.max(removed, extra);
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: total > 0 ? `Cleared **${total}** drawing${total === 1 ? '' : 's'} from the chart.` : 'No drawings on the chart to clear.',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: removed > 0 ? `Cleared **${removed}** AI drawings from the chart.` : 'No drawings to clear.',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      }
      return;
    }

    setIsStreaming(true);
    setStreamingText('');

    const abortCtrl = new AbortController();
    abortControllerRef.current = abortCtrl;
    // Cold Render instances can take a while to wake. The upstream SSE
    // connection now streams immediately once headers arrive, so do not cut
    // off a valid answer after the old 18-second placeholder timeout.
    const timeoutId = window.setTimeout(() => abortCtrl.abort(), 60_000);

    let accumulated = '';
    let bars: CandleBar[] = [];
    let fallbackZones: AiDrawingSpec[] = [];
    let streamFailure = '';

    try {
      const cachedRaw = (window as unknown as {
        __tvLastBars?: Array<{ t?: number; o?: number; h?: number; l?: number; c?: number; v?: number }>;
      }).__tvLastBars;
      const isBinanceSym =
        !activeSymbol.includes('.NS') &&
        !activeSymbol.includes('.BO') &&
        !activeSymbol.includes('=X') &&
        !activeSymbol.startsWith('^') &&
        (activeSymbol.toUpperCase().endsWith('USDT') ||
          activeSymbol.toUpperCase().endsWith('USDC') ||
          activeSymbol.toUpperCase().startsWith('BINANCE:'));
      if (Array.isArray(cachedRaw) && cachedRaw.length > 5) {
        bars = cachedRaw
          .filter((b) => b.t != null && b.o != null && b.h != null && b.l != null && b.c != null)
          .slice(-90)
          .map((b) => ({
            time: Number(b.t),
            open: Number(b.o),
            high: Number(b.h),
            low: Number(b.l),
            close: Number(b.c),
            volume: Number(b.v ?? 0),
          }));
      } else if (isBinanceSym) {
        bars = await fetchBinanceBars(activeSymbol, activeTimeframe);
      } else {
        const yRes = await fetch(
          `/api/markets/yahoo?symbol=${encodeURIComponent(activeSymbol)}&interval=${encodeURIComponent(activeTimeframe)}&range=max`,
          { cache: 'no-store' },
        ).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        bars = Array.isArray(yRes?.bars) ? (yRes.bars as CandleBar[]).slice(-90) : [];
      }
      const tfDelta = timeframeMs(activeTimeframe);
      fallbackZones = detectIndianIctZones(bars, query, tfDelta, activeSymbol);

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
CRITICAL: Do NOT write a thinking process, numbered reasoning, or scratchpad. Reply ONLY with 2 short plain sentences (entry, SL, TP), then a \`\`\`json block {"drawings":[...]}.`;

      const words = query.split(/\s+/).filter(Boolean).length;
      const dynamicMaxTokens =
        selectedDepth === 'fast'
          ? 160
          : selectedDepth === 'deep'
            ? 650
            : /(explain|detailed|full|strategy|compare|plan|pine|script|code)/i.test(query)
              ? 650
              : words <= 6
                ? 160
                : 340;
      const promptWithFile = attachedFile
        ? `${query}\n\n[Attached: ${attachedFile.name}]\n${attachedFile.content.slice(0, 4000)}`
        : query;
      if (attachedFile) setAttachedFile(null);

      // Real Kortix SSE stream via /api/chat (fetch-sse pattern)
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abortCtrl.signal,
        body: JSON.stringify({
          prompt: promptWithFile,
          agentId: selectedAgent.toLowerCase().replace(/\s+/g, '_'),
          agentName: selectedAgent,
          agentRole: 'SMC & Liquidity Analyst',
          directives,
          max_tokens: dynamicMaxTokens,
          sessionId: `chart-${activeSymbol}`,
          stream: true,
          model: 'zed',
          history: messages.slice(-6).map((m) => ({
            sender: m.role === 'user' ? 'user' : 'bot',
            content: m.content,
          })),
        }),
      });

      if (!res.ok || !res.body) {
        streamFailure = `Chart Agent could not connect to the model (${res.status}).`;
      } else {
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
    } catch (error) {
      if (!abortCtrl.signal.aborted) {
        streamFailure = error instanceof Error ? error.message : 'Chart Agent stream interrupted.';
      }
    } finally {
      window.clearTimeout(timeoutId);
      abortControllerRef.current = null;
    }

    const { cleanText: parsedText, drawings: parsedDrawings } = extractDrawingsFromReply(accumulated);
    const wantsDrawings =
      !/\b(delete|clear|remove|erase|wipe|clean)\b/i.test(query) &&
      /ob|order\s*block|fvg|bisi|sibi|ifvg|bpr|irl|gap|liq|liqud|bsl|ssl|eqh|eql|pdh|pdl|pwh|pwl|pmh|pml|session|strike|breaker|mitigation|rejection|ote|ndog|nwog|mss|cisd|smt|fib|trend|poi|s\/r|support|resistance|mark|draw|sketch|plot|zone|level/i.test(query);
    const requestedDrawings =
      !autoDraw
        ? []
        : parsedDrawings.length > 0
          ? parsedDrawings
          : wantsDrawings
            ? fallbackZones
            : [];
    const drawings = normalizeAiDrawings(requestedDrawings, bars);

    const latestPrice = bars[bars.length - 1]?.close ?? 0;
    const finalContent =
      streamFailure && !accumulated
        ? streamFailure
        :
      drawings.length > 0 && isSloppyReasoning(parsedText)
        ? buildSharpTradeBrief(activeSymbol, activeTimeframe, latestPrice, drawings)
        : parsedText && !isSloppyReasoning(parsedText)
          ? parsedText
          : drawings.length > 0
            ? buildSharpTradeBrief(activeSymbol, activeTimeframe, latestPrice, drawings)
            : `Analyzed **${activeSymbol.replace(/^.*:/, '').replace(/\.(NS|BO|P)$/, '')} (${activeTimeframe})** at \`${latestPrice.toFixed(2)}\`. Ask me to mark OB, FVG, Liquidity, PDH/PDL, Trendlines, or Fib levels.`;

    setIsStreaming(false);
    setStreamingText('');

    // Commit the assistant reply before the cursor animation starts. The old
    // order kept the whole chat in “Scanning…” while drawings were animating,
    // which looked like a missing response.
    const assistantId = `a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: assistantId,
        role: 'assistant',
        content: finalContent,
        drawings,
        drawnCount: 0,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);

    const drawnCount = drawings.length > 0 ? await applyAiDrawingsAnimated(drawings, bars) : 0;
    if (drawnCount > 0) {
      setMessages((prev) => prev.map((message) => message.id === assistantId ? { ...message, drawnCount } : message));
    }
  }, [activeSymbol, activeTimeframe, applyAiDrawingsAnimated, attachedFile, autoDraw, inputVal, isStreaming, messages, selectedAgent, selectedDepth]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  const renderMarkdownLite = (text: string) => {
    const clean = stripJsonForStreamingDisplay(text);
    return clean.split(/\r?\n/).map((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed) return <div key={idx} className="h-1.5" />;
      const isBullet = /^[-*•]\s+/.test(trimmed);
      const body = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : trimmed;
      const parts = body.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((seg, i) => {
        if (seg.startsWith('**') && seg.endsWith('**')) {
          return <strong key={i} className="font-semibold text-foreground">{seg.slice(2, -2)}</strong>;
        }
        if (seg.startsWith('`') && seg.endsWith('`')) {
          return <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[11.5px]">{seg.slice(1, -1)}</code>;
        }
        return <React.Fragment key={i}>{seg}</React.Fragment>;
      });
      if (isBullet) {
        return (
          <div key={idx} className="flex gap-1.5 pl-1">
            <span className="mt-[7px] size-1 shrink-0 rounded-full bg-muted-foreground/70" />
            <span>{parts}</span>
          </div>
        );
      }
      return <p key={idx} className="leading-relaxed">{parts}</p>;
    });
  };

  // Minimal TradingView AI Copilot composer card
  const renderKortixComposer = () => {
    const cleanSym = activeSymbol.replace(/^.*:/, '').replace(/\.(NS|BO|P)$/, '');
    return (
      <div className="w-full space-y-1.5" style={{ fontFamily: '"Trebuchet MS", Arial, sans-serif' }}>
        <div className="relative isolate z-20 flex w-full flex-col gap-3 rounded-[14px] border border-[#dbdbdb] bg-white px-4 pt-3.5 pb-3">
          <Textarea
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isStreaming ? 'Thinking...' : `Ask anything about ${cleanSym}...`}
            minHeight={24}
            maxHeight={140}
            style={{ fontFamily: '"Trebuchet MS", Arial, sans-serif' }}
            className="w-full resize-none border-0 bg-transparent px-0 py-0 text-[14px] font-normal leading-relaxed text-[#000000] placeholder:text-[#9ca3af] shadow-none outline-none focus-visible:ring-0 select-text"
          />
          <div className="flex items-center justify-between">
            <button
              type="button"
              title="Mark full ICT setup"
              onClick={() => setInputVal(`Mark OB, FVG, Liquidity, Trendline and Fib on ${cleanSym} (${activeTimeframe})`)}
              className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#131722] hover:bg-[#f2f2f2] transition-colors cursor-pointer"
            >
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round">
                <path d="M9 3.5v11M3.5 9h11" />
              </svg>
            </button>
            <div className="flex items-center gap-2">
              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStopStream}
                  className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#131722] text-white hover:bg-[#2a2e39] transition-all cursor-pointer"
                  title="Stop"
                >
                  <Square className="size-3 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSendMessage()}
                  disabled={!inputVal.trim()}
                  className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#131722] text-white disabled:bg-[#f2f2f2] disabled:text-[#b2b5be] disabled:cursor-not-allowed hover:bg-[#2a2e39] transition-all cursor-pointer"
                  title="Send Message (Enter)"
                >
                  <ArrowUp className="size-4" />
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="px-0.5 text-[11.5px] text-[#787b86]">
          AI can make mistakes. Not financial advice.
        </div>
      </div>
    );
  };

  return (
    <div
      ref={rootWrapRef}
      className={cn(
        'relative flex flex-col w-full h-full min-h-0 overflow-hidden bg-[#ebebeb] dark:bg-[#131722] fullscreen:!w-screen fullscreen:!h-screen fullscreen:!max-w-none fullscreen:!m-0',
        height === '100%' ? 'flex-none max-h-[100dvh]' : 'flex-1',
        className,
      )}
      style={
        height === '100%'
          ? { height: '100dvh', maxHeight: '100dvh' }
          : { height: typeof height === 'number' ? `${height}px` : height }
      }
    >
      {/* Full-Width TradingView Topbar (never clipped when right drawers open) */}
      <TvTopbar
          symbol={activeSymbol}
          timeframe={activeTimeframe}
          chatOpen={chatOpen}
          aiDrawCount={aiDrawCount}
          getChart={() => wsRef.current?.chart ?? null}
          getWorkspace={() => wsRef.current}
          getContainer={() => containerRef.current}
          onSymbolSelect={(sym) => {
            setActiveSymbol(sym);
            onSymbolChange?.(sym);
          }}
          onTimeframeSelect={(tf) => setActiveTimeframe(tf)}
          onToggleChat={() => setChatOpen((o) => !o)}
          onToggleJournal={() => {
            setChatOpen(false);
            setWatchlistOpen(false);
            setObjectTreeOpen(false);
            setJournalOpen((o) => !o);
          }}
          onClearAi={handleClearAiDrawings}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenSymbolSearch={() => setSymbolSearchOpen(true)}
          onToggleFullscreen={() => {
            if (document.fullscreenElement) {
              void document.exitFullscreen().finally(() => window.setTimeout(() => window.dispatchEvent(new Event('resize')), 120));
            } else {
              void (rootWrapRef.current ?? chartBoxRef.current)
                ?.requestFullscreen?.()
                .finally(() => window.setTimeout(() => window.dispatchEvent(new Event('resize')), 120));
            }
          }}
        />
        <div className="relative flex flex-1 min-h-0 min-w-0 gap-[4px] bg-[#ebebeb] pt-[4px] overflow-hidden">
          <div className="relative flex flex-1 min-h-0 min-w-0 gap-[4px] bg-[#ebebeb] overflow-hidden">
          <TvDrawingToolbar
            getChart={() => wsRef.current?.chart ?? null}
            onClearAi={() => {
              aiDrawingIdsRef.current = [];
              setAiDrawCount(0);
            }}
          />
          <div className="relative flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden bg-[#ebebeb] dark:bg-[#131722]">
          <div
            ref={chartBoxRef}
            className="group/nav relative flex-1 min-w-0 min-h-0 overflow-hidden rounded-t-[4px] bg-white dark:bg-[#131722] [&_.vela-cell-active]:!outline [&_.vela-cell-active]:!outline-1 [&_.vela-cell-active]:!outline-[#2962ff] [&_.vela-cell-active]:!-outline-offset-1"
            onContextMenuCapture={(e) => {
              if ((e.target as HTMLElement)?.closest('.vela-dpop, .vela-dsp, .vela-dpop-menu, .vela-dsp-menu, .vela-popover')) return;
              const rect = chartBoxRef.current?.getBoundingClientRect();
              if (!rect) return;
              const rx = e.clientX - rect.left;
              const ry = e.clientY - rect.top;
              // Let Vela's native Price Axis & Time Axis context menus handle right-clicks on the axes
              if (rx > rect.width - 78 || ry > rect.height - 30) return;
              e.preventDefault();
              e.stopPropagation();
              let clickedPrice: number | null = null;
              const sc = priceScaleRef.current;
              const p2y = priceToYRef.current;
              if (sc && sc.height > 0 && Number.isFinite(sc.min) && Number.isFinite(sc.max)) {
                const clampedY = Math.max(0, Math.min(ry, sc.height));
                clickedPrice = sc.log && sc.min > 0 && sc.max > 0
                  ? sc.min * Math.pow(sc.max / sc.min, 1 - clampedY / sc.height)
                  : sc.max - (clampedY / sc.height) * (sc.max - sc.min);
              } else if (p2y) {
                try {
                  const y0 = p2y(0);
                  const y1 = p2y(1);
                  if (Number.isFinite(y0) && Number.isFinite(y1) && y1 !== y0) {
                    clickedPrice = (ry - y0) / (y1 - y0);
                  }
                } catch { /* ignore */ }
              }
              if (clickedPrice == null) {
                try {
                  const ch = wsRef.current?.chart as unknown as {
                    getVisibleRange?: () => { bars?: Array<{ close?: number }> } | null;
                  } | undefined;
                  const bars = ch?.getVisibleRange?.()?.bars;
                  const last = bars?.[bars.length - 1]?.close;
                  if (typeof last === 'number' && Number.isFinite(last)) clickedPrice = last;
                } catch { /* ignore */ }
              }
              let indCount = 0;
              try {
                const ch = wsRef.current?.chart as unknown as { indicators?: () => unknown[]; listIndicators?: () => unknown[] } | undefined;
                const list = ch?.listIndicators?.() ?? ch?.indicators?.() ?? [];
                indCount = Array.isArray(list) ? list.length : 0;
              } catch {
                indCount = 0;
              }
              setCtxMenu({ x: rx, y: ry, price: clickedPrice, indicators: indCount });
            }}
          >
            <div
              ref={containerRef}
              style={{
                fontFamily: '"Trebuchet MS", Arial, sans-serif',
                textTransform: 'none',
                fontVariant: 'normal',
                fontVariantCaps: 'normal',
                fontFeatureSettings: '"smcp" 0, "c2sc" 0',
              }}
              className="w-full h-full overflow-hidden [&_.vela-ws-grid]:!h-full [&_.vela-ws-grid]:!w-full [&_.vela-ws-grid]:!overflow-hidden [&_.vela-cell]:!min-h-0 [&_.vela-cell]:!min-w-0 [&_.vela-cell]:!overflow-hidden [&_.vela-cell[data-active='1']::after]:!border-[#2962ff] [&_.vela-cell[data-active='1']::after]:!outline-[#2962ff] [&_.vela-cell[data-active='1']::after]:!shadow-[inset_0_0_0_1.5px_#2962ff] [&_.vela-widget-topbar]:!hidden [&_.vela-brand]:!hidden [&_[data-vela-brand]]:!hidden [&_a[href*='luxalgo']]:!hidden [&_a[href*='vela']]:!hidden [&_div:has(>.vela-pc-btn)]:!border-0 [&_div:has(>.vela-pc-btn)]:!bg-transparent [&_div:has(>.vela-pc-btn)]:!shadow-none [&_div:has(>.vela-pc-btn)]:!p-0 [&_div:has(>.vela-pc-btn)]:!gap-[6px] [&_.vela-pc-btn]:!h-[28px] [&_.vela-pc-btn]:!w-[28px] [&_.vela-pc-btn]:!rounded-[6px] [&_.vela-pc-btn]:!border [&_.vela-pc-btn]:!border-[#e0e3eb] [&_.vela-pc-btn]:!bg-white [&_.vela-pc-btn]:!text-[#131722] [&_.vela-pc-btn]:!shadow-none [&_.vela-pc-btn:hover]:!bg-[#f0f3fa] [&_.vela-pc-btn[data-role='remove']:hover]:!text-[#f23645] [&_.vela-cc]:!hidden [&_.vela-cc-btn]:!hidden [&_[data-vela-ctl]]:!h-[20px] [&_[data-vela-ctl]]:!w-[20px] [&_[data-vela-ctl]]:!rounded-[4px] [&_[data-vela-ctl]]:!text-[#131722] [&_[data-vela-ctl]:hover]:!bg-[#f0f3fa] [&_[data-vela-ctl='remove']:hover]:!text-[#f23645] [&_div:has([data-vela-ctl])]:!shadow-none [&_div:has(>[data-vela-ctl])]:!gap-0.5 [&_div:has(>div>[data-vela-ctl])]:!border [&_div:has(>div>[data-vela-ctl])]:!border-[#e0e3eb] [&_div:has(>div>[data-vela-ctl])]:!bg-white/95 [&_div:has(>div>[data-vela-ctl])]:!rounded-[6px] [&_div:has(>div>[data-vela-ctl])]:!shadow-[0_1px_4px_rgba(19,23,34,0.06)] [&_div:has(>div>[data-vela-ctl])]:!px-1.5 [&_div:has(>div>[data-vela-ctl])]:!py-0.5 [&_div:has(>div>[data-vela-ctl])]:!text-[12.5px] [&_div:has(>div>[data-vela-ctl])]:!font-sans"
            />
            {/* Clean white mask softening Vela's horizontal time-axis divider line */}
            <div className="pointer-events-none absolute inset-x-0 bottom-[22px] z-10 h-[2px] bg-white dark:bg-[#131722]" />
            {/* TradingView floating bottom-center navigation controls (visible on chart hover) */}
            <div className="tv-chart-nav-bar pointer-events-none absolute bottom-[44px] left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 opacity-0 transition-opacity duration-150 group-hover/nav:opacity-100">
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  title="Zoom out"
                  onClick={() => {
                    const ch = wsRef.current?.chart as unknown as {
                      getVisibleRange?: () => { from: number; to: number } | null;
                      setVisibleRange?: (r: { from: number; to: number }) => void;
                    } | null;
                    const vr = ch?.getVisibleRange?.();
                    if (vr && ch?.setVisibleRange) {
                      const span = vr.to - vr.from;
                      ch.setVisibleRange({ from: vr.from - span * 0.25, to: vr.to });
                    }
                  }}
                  className="flex h-[28px] w-[28px] items-center justify-center rounded-[6px] border border-[#e0e3eb]/90 bg-white text-[#131722] shadow-[0_2px_6px_rgba(19,23,34,0.12)] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M3.5 8h9" /></svg>
                </button>
                <button
                  type="button"
                  title="Zoom in"
                  onClick={() => {
                    const ch = wsRef.current?.chart as unknown as {
                      getVisibleRange?: () => { from: number; to: number } | null;
                      setVisibleRange?: (r: { from: number; to: number }) => void;
                    } | null;
                    const vr = ch?.getVisibleRange?.();
                    if (vr && ch?.setVisibleRange) {
                      const span = vr.to - vr.from;
                      ch.setVisibleRange({ from: vr.from + span * 0.2, to: vr.to });
                    }
                  }}
                  className="flex h-[28px] w-[28px] items-center justify-center rounded-[6px] border border-[#e0e3eb]/90 bg-white text-[#131722] shadow-[0_2px_6px_rgba(19,23,34,0.12)] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M8 3.5v9M3.5 8h9" /></svg>
                </button>
              </div>
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  title="Scroll left"
                  onClick={() => {
                    const ch = wsRef.current?.chart as unknown as {
                      getVisibleRange?: () => { from: number; to: number } | null;
                      setVisibleRange?: (r: { from: number; to: number }) => void;
                    } | null;
                    const vr = ch?.getVisibleRange?.();
                    if (vr && ch?.setVisibleRange) {
                      const shift = (vr.to - vr.from) * 0.25;
                      ch.setVisibleRange({ from: vr.from - shift, to: vr.to - shift });
                    }
                  }}
                  className="flex h-[28px] w-[28px] items-center justify-center rounded-[6px] border border-[#e0e3eb]/90 bg-white text-[#131722] shadow-[0_2px_6px_rgba(19,23,34,0.12)] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3.5 5.5 8 10 12.5" /></svg>
                </button>
                <button
                  type="button"
                  title="Scroll right"
                  onClick={() => {
                    const ch = wsRef.current?.chart as unknown as {
                      getVisibleRange?: () => { from: number; to: number } | null;
                      setVisibleRange?: (r: { from: number; to: number }) => void;
                    } | null;
                    const vr = ch?.getVisibleRange?.();
                    if (vr && ch?.setVisibleRange) {
                      const shift = (vr.to - vr.from) * 0.25;
                      ch.setVisibleRange({ from: vr.from + shift, to: vr.to + shift });
                    }
                  }}
                  className="flex h-[28px] w-[28px] items-center justify-center rounded-[6px] border border-[#e0e3eb]/90 bg-white text-[#131722] shadow-[0_2px_6px_rgba(19,23,34,0.12)] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3.5 10.5 8 6 12.5" /></svg>
                </button>
              </div>
              <button
                type="button"
                title="Reset chart view"
                onClick={() => {
                  const ch = wsRef.current?.chart as unknown as {
                    setVisibleRange?: (r: { from: number; to: number }) => void;
                    renderer?: { set?: (opts: Record<string, unknown>) => void };
                    market?: { timeframe?: string };
                  } | null;
                  if (!ch) return;
                  try { ch.renderer?.set?.({ autoScale: true }); } catch {}
                  const win = window as unknown as { __tvLastBars?: Array<{ t?: number }>; __tvLastBarStepMs?: number };
                  const cached = (win.__tvLastBars ?? []).filter((b) => typeof b.t === 'number' && Number.isFinite(b.t));
                  const stepMs = win.__tvLastBarStepMs || timeframeMs(activeTimeframe);
                  if (cached.length > 2 && ch.setVisibleRange) {
                    const last = cached[cached.length - 1].t!;
                    ch.setVisibleRange({ from: last - 130 * stepMs, to: last + 10 * stepMs });
                  } else if (ch.setVisibleRange) {
                    const last = Date.now();
                    ch.setVisibleRange({ from: last - 130 * stepMs, to: last + 10 * stepMs });
                  }
                }}
                className="pointer-events-auto flex h-[28px] w-[28px] items-center justify-center rounded-[6px] border border-[#e0e3eb]/90 bg-white text-[#131722] shadow-[0_2px_6px_rgba(19,23,34,0.12)] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
              </button>
            </div>
            {/* Bottom-left Zed wordmark (clean Vela-style flat logo: Z by default, Zed™ on hover) */}
            <div
              title="Zed"
              style={{
                fontFamily: '"Trebuchet MS", Arial, sans-serif',
                textTransform: 'none',
                fontVariant: 'normal',
              }}
              className="group pointer-events-auto absolute bottom-[38px] left-[14px] z-20 inline-flex items-baseline gap-0 text-[#000000] dark:text-white select-none cursor-default"
            >
              <span className="text-[28px] font-black leading-none tracking-[-0.04em]">Z</span>
              <span className="inline-flex items-baseline max-w-0 overflow-hidden opacity-0 transition-all duration-150 group-hover:max-w-[72px] group-hover:opacity-100">
                <span className="text-[24px] font-extrabold leading-none tracking-[-0.03em]">ed</span>
                <sup className="ml-[2px] text-[8px] font-semibold leading-none tracking-wide opacity-80">TM</sup>
              </span>
            </div>
            {cellEls.length > 0 ? (
              cellEls.map((cellEl, idx) =>
                createPortal(
                  <TvQuickTradeBar
                    key={`cell-qtb-${idx}`}
                    symbol={activeSymbol}
                    timeframe={activeTimeframe}
                    getChart={() => wsRef.current?.chart ?? null}
                    getPriceToY={() => priceToYRef.current}
                    getPriceScale={() => priceScaleRef.current}
                    getChartBox={() => cellEl as HTMLDivElement}
                    onOpenSymbolSearch={() => setSymbolSearchOpen(true)}
                  />,
                  cellEl,
                ),
              )
            ) : (
              <TvQuickTradeBar
                symbol={activeSymbol}
                timeframe={activeTimeframe}
                getChart={() => wsRef.current?.chart ?? null}
                getPriceToY={() => priceToYRef.current}
                getPriceScale={() => priceScaleRef.current}
                getChartBox={() => chartBoxRef.current}
                onOpenSymbolSearch={() => setSymbolSearchOpen(true)}
              />
            )}
            <TvKronosBeamOverlay
              symbol={activeSymbol}
              timeframe={activeTimeframe}
              container={chartBoxRef.current}
              getChart={() => wsRef.current?.chart ?? null}
              getPriceToY={() => priceToYRef.current}
              getPriceScale={() => priceScaleRef.current}
            />
            <TvPositionLines
              symbol={activeSymbol}
              container={chartBoxRef.current}
              getPriceToY={() => priceToYRef.current}
              getPriceScale={() => priceScaleRef.current}
              getLastPrice={() => {
                try {
                  const ch = wsRef.current?.chart as unknown as {
                    visibleBars?: () => Array<{ close: number; time: number }>;
                    bars?: () => Array<{ close: number; time: number }>;
                  } | undefined;
                  const bars = ch?.visibleBars?.() ?? ch?.bars?.() ?? [];
                  if (bars.length > 0) return bars[bars.length - 1].close;
                  const cached = (window as unknown as { __tvLastBars?: Array<{ c?: number }> }).__tvLastBars ?? [];
                  const last = cached[cached.length - 1];
                  return last && typeof last.c === 'number' ? last.c : null;
                } catch {
                  return null;
                }
              }}
              getLastBar={() => {
                try {
                  const ch = wsRef.current?.chart as unknown as {
                    visibleBars?: () => Array<{ open: number; high: number; low: number; close: number; time: number }>;
                    bars?: () => Array<{ open: number; high: number; low: number; close: number; time: number }>;
                  } | undefined;
                  const bars = ch?.visibleBars?.() ?? ch?.bars?.() ?? [];
                  if (bars.length > 0) {
                    const b = bars[bars.length - 1];
                    return { open: b.open, high: b.high, low: b.low, close: b.close, time: b.time };
                  }
                  const cached = (window as unknown as { __tvLastBars?: Array<{ t?: number; o?: number; h?: number; l?: number; c?: number }> }).__tvLastBars ?? [];
                  const b = cached[cached.length - 1];
                  if (b && Number.isFinite(b.c) && Number.isFinite(b.h) && Number.isFinite(b.l)) {
                    return { open: Number(b.o ?? b.c), high: Number(b.h), low: Number(b.l), close: Number(b.c), time: b.t };
                  }
                  return null;
                } catch {
                  return null;
                }
              }}
            />
            <TvPriceAxisPlus
              symbol={activeSymbol}
              container={chartBoxRef.current}
              getPriceToY={() => priceToYRef.current}
              getPriceScale={() => priceScaleRef.current}
              getLastPrice={() => {
                try {
                  const ch = wsRef.current?.chart as unknown as {
                    visibleBars?: () => Array<{ close: number; time: number }>;
                    bars?: () => Array<{ close: number; time: number }>;
                  } | undefined;
                  const bars = ch?.visibleBars?.() ?? ch?.bars?.() ?? [];
                  return bars.length > 0 ? bars[bars.length - 1].close : null;
                } catch {
                  return null;
                }
              }}
              getIndicators={() => {
                try {
                  const ch = wsRef.current?.chart as unknown as {
                    listIndicators?: () => Array<{ name?: string; title?: string }>;
                    indicators?: () => Array<{ name?: string; title?: string }>;
                  } | undefined;
                  return ch?.listIndicators?.() ?? ch?.indicators?.() ?? [];
                } catch {
                  return [];
                }
              }}
              onAddAlert={(price, indicator) => {
                window.dispatchEvent(new CustomEvent('tv-open-alert-modal', { detail: { price, indicator } }));
              }}
              onQuickOrder={(side) => {
                document.querySelector<HTMLElement>(`[data-tv-quick-trade="${side}"]`)?.click();
              }}
              onOpenOrderTicket={() => {
                document.querySelector<HTMLElement>('[data-tv-quick-trade="buy"]')?.click();
              }}
              onDrawHLine={(price) => {
                try {
                  const ch = wsRef.current?.chart as unknown as {
                    visibleBars?: () => Array<{ close: number; time: number }>;
                    addDrawing?: (d: Record<string, unknown>) => void;
                    setDrawingTool?: (tool: string) => void;
                  } | undefined;
                  const bars = ch?.visibleBars?.() ?? [];
                  const last = bars[bars.length - 1];
                  if (ch?.addDrawing) {
                    ch.addDrawing({
                      type: 'hline',
                      anchors: [{ time: last?.time ?? Date.now(), price }],
                      style: { lineColor: '#131722', lineWidth: 1, lineStyle: 'solid' },
                    });
                  } else {
                    ch?.setDrawingTool?.('hline');
                  }
                } catch { /* ignore */ }
              }}
            />
            {ctxMenu && (
              <TvChartContextMenu
                x={ctxMenu.x}
                y={ctxMenu.y}
                symbol={activeSymbol}
                price={ctxMenu.price}
                indicatorCount={ctxMenu.indicators}
                container={chartBoxRef.current}
                onClose={() => setCtxMenu(null)}
                onResetView={() => {
                  try {
                    const ch = wsRef.current?.chart as unknown as {
                      visibleBars?: () => Array<{ time: number }>;
                      bars?: () => Array<{ time: number }>;
                      setVisibleRange?: (r: { from: number; to: number }) => void;
                      resetView?: () => void;
                      fit?: () => void;
                      renderer?: { set?: (k: string, v: unknown) => void };
                    } | undefined;
                    if (!ch) return;
                    try { ch.renderer?.set?.('autoScale', true); } catch {}
                    const win = window as unknown as { __tvLastBars?: Array<{ t?: number }>; __tvLastBarStepMs?: number };
                    const cached = (win.__tvLastBars ?? []).filter((b) => typeof b.t === 'number' && Number.isFinite(b.t));
                    const stepMs = win.__tvLastBarStepMs || timeframeMs(activeTimeframe);
                    if (cached.length > 2 && ch.setVisibleRange) {
                      const last = cached[cached.length - 1].t!;
                      ch.setVisibleRange({ from: last - 130 * stepMs, to: last + 10 * stepMs });
                    } else if (ch.setVisibleRange) {
                      const last = Date.now();
                      ch.setVisibleRange({ from: last - 130 * stepMs, to: last + 10 * stepMs });
                    } else {
                      ch.resetView?.();
                      ch.fit?.();
                    }
                  } catch { /* ignore */ }
                }}
                onPaste={() => {
                  void navigator.clipboard?.readText?.()
                    .then((txt) => {
                      const clean = txt.trim().toUpperCase();
                      if (/^[A-Z0-9]{2,14}(USDT|USD|INR)?$/.test(clean)) {
                        const ch = wsRef.current?.chart;
                        if (ch) void ch.setMarket({ symbol: routeVelaSymbol(clean) });
                        setActiveSymbol(clean);
                        onSymbolChange?.(clean);
                      }
                    })
                    .catch(() => {});
                }}
                onAddAlert={(alertPrice) => {
                  window.dispatchEvent(new CustomEvent('tv-open-alert-modal', { detail: { price: alertPrice } }));
                }}
                onQuickOrder={(side, type, orderPrice) => {
                  window.dispatchEvent(new CustomEvent('tv-open-order-ticket', { detail: { side, type, price: orderPrice } }));
                  const btn = document.querySelector<HTMLElement>(`[data-tv-quick-trade="${side}"]`);
                  btn?.click();
                }}
                onRemoveIndicators={() => {
                  try {
                    const ch = wsRef.current?.chart as unknown as {
                      indicators?: () => Array<{ id?: string }>;
                      listIndicators?: () => Array<{ id?: string }>;
                      removeIndicator?: (id: string) => void;
                      removeNativeIndicator?: (id: string) => void;
                    } | undefined;
                    const list = ch?.listIndicators?.() ?? ch?.indicators?.() ?? [];
                    for (const ind of list) {
                      if (ind?.id) {
                        ch?.removeNativeIndicator?.(ind.id);
                        ch?.removeIndicator?.(ind.id);
                      }
                    }
                  } catch { /* ignore */ }
                }}
                onOpenObjectTree={() => {
                  setWatchlistOpen(false);
                  setAlertsPanelOpen(false);
                  setChatOpen(false);
                  setJournalOpen(false);
                  setObjectTreeOpen(true);
                }}
                onGetBars={() => {
                  try {
                    const ch = wsRef.current?.chart as unknown as {
                      bars?: () => Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>;
                      visibleBars?: () => Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>;
                    } | undefined;
                    const bars = ch?.bars?.() ?? ch?.visibleBars?.() ?? [];
                    if (bars.length > 0) return bars;
                    const cached = (window as unknown as { __tvLastBars?: Array<{ t?: number; o?: number; h?: number; l?: number; c?: number; v?: number }> }).__tvLastBars ?? [];
                    return cached
                      .filter((b) => typeof b.t === 'number')
                      .map((b) => ({ time: b.t!, open: b.o ?? 0, high: b.h ?? 0, low: b.l ?? 0, close: b.c ?? 0, volume: b.v ?? 0 }));
                  } catch {
                    return [];
                  }
                }}
                onApplyTemplate={(style) => {
                  try {
                    const ch = wsRef.current?.chart as unknown as {
                      setSeriesStyle?: (s: string) => void;
                      renderer?: { set?: (k: string, v: unknown) => void };
                    } | undefined;
                    ch?.setSeriesStyle?.(style);
                    ch?.renderer?.set?.('style', style);
                  } catch { /* ignore */ }
                }}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            )}

            {/* CursorCraft / Swarm live dashed drafting guides behind each dragging arrow */}
            {cursors.some((c) => c.drawing) && (
              <svg className="pointer-events-none absolute inset-0 z-[79] h-full w-full overflow-visible">
                {cursors.map((c, idx) => {
                  if (!c.drawing || c.originX == null || c.originY == null) return null;
                  const palette = ['#ff4da6', '#8b5cf6', '#4fa8ff', '#45efc0'];
                  const col = palette[idx % palette.length];
                  if (c.isLine) {
                    return (
                      <g key={`g-${c.id}`}>
                        <line
                          x1={c.originX}
                          y1={c.originY}
                          x2={c.x}
                          y2={c.y}
                          stroke={col}
                          strokeWidth="1.25"
                          strokeDasharray="4 3"
                          opacity="0.85"
                        />
                        <circle cx={c.originX} cy={c.originY} r="3" fill="#fff" stroke={col} strokeWidth="1.5" />
                      </g>
                    );
                  }
                  const x = Math.min(c.originX, c.x);
                  const y = Math.min(c.originY, c.y);
                  const w = Math.abs(c.x - c.originX);
                  const h = Math.abs(c.y - c.originY);
                  return (
                    <g key={`g-${c.id}`}>
                      <rect
                        x={x}
                        y={y}
                        width={w}
                        height={h}
                        fill={col}
                        fillOpacity="0.06"
                        stroke={col}
                        strokeWidth="1"
                        strokeDasharray="4 3"
                      />
                      <rect x={x - 2.5} y={y - 2.5} width="5" height="5" fill="#fff" stroke={col} strokeWidth="1.2" />
                      <rect x={x + w - 2.5} y={y - 2.5} width="5" height="5" fill="#fff" stroke={col} strokeWidth="1.2" />
                      <rect x={x - 2.5} y={y + h - 2.5} width="5" height="5" fill="#fff" stroke={col} strokeWidth="1.2" />
                      <rect x={x + w - 2.5} y={y + h - 2.5} width="5" height="5" fill="#fff" stroke={col} strokeWidth="1.2" />
                    </g>
                  );
                })}
              </svg>
            )}

            {/* Clean borderless multiplayer arrows matching Liveblocks palette */}
            {cursors.map((c, idx) => {
              const palette = ['#ff4da6', '#8b5cf6', '#4fa8ff', '#45efc0'];
              const arrowColor = palette[idx % palette.length];
              return (
                <div
                  key={c.id}
                  className="pointer-events-none absolute left-0 top-0 z-[80]"
                  style={{
                    transform: `translate3d(${c.x}px, ${c.y}px, 0)`,
                    transition: c.drawing ? 'none' : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
                    willChange: 'transform',
                  }}
                >
                  {c.pulsing && (
                    <span
                      className="absolute -left-1.5 -top-1.5 h-5 w-5 rounded-full animate-ping opacity-55"
                      style={{ backgroundColor: arrowColor }}
                    />
                  )}
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.22)]"
                  >
                    <path
                      d="M4.2 3.4C3.6 2.9 2.8 3.5 3.1 4.2L8.9 19.6C9.2 20.4 10.3 20.5 10.8 19.8L13.7 14.3L19.4 12.1C20.2 11.8 20.2 10.7 19.5 10.3L4.2 3.4Z"
                      fill={arrowColor}
                    />
                  </svg>
                </div>
              );
            })}

          </div>
          <TvTooltipProvider />
          <TvExposureSubpane getChart={() => (wsRef.current?.chart ?? null) as { getVisibleRange?: () => { from: number; to: number } | null; setVisibleRange?: (r: { from: number; to: number }) => void } | null} />
          <TvBottombar
            getChart={() => wsRef.current?.chart ?? null}
            onOpenSettings={() => setSettingsOpen(true)}
            onRangeSelect={(tf) => setActiveTimeframe(tf)}
          />
          <TvTradingPanel
            symbol={activeSymbol}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenBrokers={() => window.dispatchEvent(new CustomEvent('tv-open-brokers-modal'))}
            getBars={() => {
              try {
                const ch = wsRef.current?.chart as unknown as {
                  bars?: () => Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>;
                  visibleBars?: () => Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>;
                } | undefined;
                return ch?.bars?.() ?? ch?.visibleBars?.() ?? [];
              } catch {
                return [];
              }
            }}
          />
          </div>
        </div>

      {/* Right: TradingView Watchlist Drawer */}
      <TvWatchlistDrawer
        open={watchlistOpen}
        activeSymbol={activeSymbol}
        onSelectSymbol={(sym) => {
          const ch = wsRef.current?.chart;
          if (ch) void ch.setMarket({ symbol: routeVelaSymbol(sym) });
          setActiveSymbol(sym);
          onSymbolChange?.(sym);
        }}
        onAddSymbol={() => setSymbolSearchOpen(true)}
        onClose={() => setWatchlistOpen(false)}
      />

      <TvObjectTreeDrawer
        open={objectTreeOpen}
        symbol={activeSymbol}
        timeframe={activeTimeframe}
        getChart={() => wsRef.current?.chart ?? null}
        onClose={() => setObjectTreeOpen(false)}
      />

      <TvAlertsPanel
        open={alertsPanelOpen}
        onCreateAlert={() => window.dispatchEvent(new CustomEvent('tv-open-alert-modal'))}
      />

      {/* Right: Floating TradingView-style Trading Journal overlay on top of charts (never pushes/squishes chart) */}
      {journalOpen && (
        <aside
          ref={journalAsideRef}
          className="absolute inset-y-0 right-[45px] z-40 flex max-w-[calc(100%-45px)] flex-col border-l border-[#ebebeb] bg-white shadow-[-6px_0_24px_rgba(0,0,0,0.08)] will-change-[width]"
          style={{ width: `min(${journalWidth}px, calc(100% - 45px))` }}
        >
          {/* Sleek vertical drag-resize pill matching TV */}
          <div
            role="separator"
            aria-orientation="vertical"
            title="Drag to resize"
            onPointerDown={(e) => {
              e.preventDefault();
              const target = e.currentTarget;
              target.setPointerCapture?.(e.pointerId);
              const startX = e.clientX;
              const startW = journalAsideRef.current?.getBoundingClientRect().width ?? journalWidth;
              let lastW = startW;
              let rafId = 0;
              if (journalIframeRef.current) journalIframeRef.current.style.pointerEvents = 'none';
              document.body.style.cursor = 'col-resize';
              document.body.style.userSelect = 'none';
              const onMove = (ev: PointerEvent) => {
                const maxW = Math.max(420, (journalAsideRef.current?.parentElement?.getBoundingClientRect().width ?? window.innerWidth) - 45);
                lastW = Math.max(420, Math.min(maxW, startW + (startX - ev.clientX)));
                if (rafId) cancelAnimationFrame(rafId);
                rafId = requestAnimationFrame(() => {
                  if (journalAsideRef.current) journalAsideRef.current.style.width = `${lastW}px`;
                });
              };
              const onUp = () => {
                if (rafId) cancelAnimationFrame(rafId);
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                if (journalIframeRef.current) journalIframeRef.current.style.pointerEvents = '';
                document.body.style.cursor = '';
                document.body.style.userSelect = '';
                setJournalWidth(Math.round(lastW));
              };
              window.addEventListener('pointermove', onMove);
              window.addEventListener('pointerup', onUp);
            }}
            className="group absolute inset-y-0 -left-1.5 z-30 flex w-3 cursor-col-resize items-center justify-center"
          >
            <span className="h-[58px] w-[4px] rounded-full bg-[#9ca3af]/80 transition-colors group-hover:bg-[#131722]" />
          </div>
          <div className="flex h-[46px] shrink-0 items-center justify-between border-b border-[#f0f3fa] px-3">
            <div className="flex items-center gap-1.5">
              <a
                href="/trading-journal"
                target="_blank"
                rel="noreferrer"
                title="Move overlay to split-view"
                className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[#131722] hover:bg-[#f2f2f2]"
              >
                <svg viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" d="M21 6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM7 7a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h9v-3h1v3h4a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-4v3h-1V7zm11.998 7-3.328 3.001-.67-.743 1.95-1.758H10v-1h6.95L15 11.743l.67-.743z" /></svg>
              </a>
              <span className="text-[14px] font-medium text-[#131722]">Trading Journal</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="Collapse panel"
                onClick={() => setJournalOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[#131722] hover:bg-[#f2f2f2] cursor-pointer"
              >
                <svg viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" d="M21 22H7v-1h14z" /></svg>
              </button>
              <button
                type="button"
                title="Close"
                onClick={() => setJournalOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[#131722] hover:bg-[#f2f2f2] cursor-pointer"
              >
                <svg viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" fillRule="evenodd" d="m21.354 7.354-.707-.708L14 13.293 7.354 6.646l-.708.708L13.293 14l-6.647 6.647.708.707L14 14.707l6.647 6.647q.352-.354.707-.707L14.707 14z" /></svg>
              </button>
            </div>
          </div>
          <iframe ref={journalIframeRef} src="/trading-journal?embed=1" title="Trading Journal" className="h-full w-full flex-1 border-0 bg-white" />
        </aside>
      )}

      {/* Right: TradingView AI Copilot panel (connected to Kortix SSE agent) */}
      {chatOpen && (
        <aside
          className="relative flex h-full w-[min(500px,46vw)] min-h-0 shrink-0 flex-col overflow-hidden border-l border-[#ebebeb] bg-white text-[#000000]"
          style={{ fontFamily: '"Trebuchet MS", Arial, sans-serif' }}
        >
          {/* TV Header (clean white, plain AI Copilot title) */}
          <div className="z-10 flex h-[46px] shrink-0 items-center justify-between px-4">
            <span className="text-[14px] font-normal text-[#000000]">AI Copilot</span>

            <div className="flex items-center gap-1 shrink-0">
              {aiDrawCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearAiDrawings}
                  title={`Clear AI drawings (${aiDrawCount})`}
                  className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[#5d606b] hover:bg-[#f2f2f2] hover:text-[#f23645] cursor-pointer"
                >
                  <Trash className="size-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                title="Collapse panel"
                className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[#131722] hover:bg-[#f2f2f2] cursor-pointer"
              >
                <svg viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" d="M21 22H7v-1h14z" /></svg>
              </button>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                title="Close"
                className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[#131722] hover:bg-[#f2f2f2] cursor-pointer"
              >
                <svg viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" fillRule="evenodd" d="m21.354 7.354-.707-.708L14 13.293 7.354 6.646l-.708.708L13.293 14l-6.647 6.647.708.707L14 14.707l6.647 6.647q.352-.354.707-.707L14.707 14z" /></svg>
              </button>
            </div>
          </div>

          {/* Sub-header: New chat ⌄ */}
          <div className="flex h-[48px] shrink-0 items-center justify-between px-7">
            <button
              type="button"
              disabled={isStreaming}
              onClick={() => {
                setMessages([]);
                setInputVal('');
              }}
              className="flex items-center gap-1.5 rounded-[6px] py-[5px] pl-[2px] pr-[6px] text-[19px] font-bold tracking-[-0.015em] text-[#000000] hover:bg-[#f2f2f2] disabled:opacity-60 cursor-pointer"
            >
              <span>New chat</span>
              <svg viewBox="0 0 18 18" width="16" height="16" fill="none" className="text-[#000000]">
                <path fill="currentColor" d="M3.57 7.85 9 12.62l5.43-4.77-1.32-1.5L9 9.95l-4.11-3.6-1.32 1.5Z" />
              </svg>
            </button>
          </div>

          {/* Body: TV Empty State OR Trace + Markdown Thread */}
          {messages.length === 0 && !isStreaming ? (
            <div className="flex flex-1 min-h-0 flex-col justify-end px-7 pb-3 bg-white">
              <div className="mb-4 space-y-2.5">
                <div className="text-[14px] font-bold text-[#000000] whitespace-nowrap">
                  Hi trader, the charts are always waiting. How can I help?
                </div>
                <div className="flex flex-col items-start gap-2">
                  {[
                    'What can you do?',
                    'Is this chart bullish or bearish?',
                    'Plan entry and exit',
                    'Mark key levels on this chart',
                    'Rate my current setup',
                    `What’s the latest on ${activeSymbol.replace(/^.*:/, '').replace(/\.(NS|BO|P)$/, '')}?`,
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => setInputVal(prompt)}
                      className="flex items-center gap-2 rounded-[10px] bg-[#f2f2f2] px-3.5 py-2 text-left text-[13.5px] font-normal text-[#000000] hover:bg-[#e8e8e8] transition-colors cursor-pointer"
                    >
                      <svg viewBox="0 0 18 18" width="14" height="14" fill="currentColor" className="shrink-0 text-[#131722]">
                        <path d="M8.2 2.2 9.45 5.8a4.2 4.2 0 0 0 2.75 2.75l3.6 1.25-3.6 1.25a4.2 4.2 0 0 0-2.75 2.75L8.2 17.4l-1.25-3.6A4.2 4.2 0 0 0 4.2 11.05L.6 9.8l3.6-1.25A4.2 4.2 0 0 0 6.95 5.8L8.2 2.2ZM14.5 1.2l.55 1.45 1.45.55-1.45.55-.55 1.45-.55-1.45-1.45-.55 1.45-.55.55-1.45Z" />
                      </svg>
                      <span>{prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
              {renderKortixComposer()}
            </div>
          ) : (
            <>
              <div className="relative flex-1 min-h-0 flex flex-col">
              <div
                ref={chatScrollRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
                  const atBottom = dist < 64;
                  autoScrollRef.current = atBottom;
                  setShowScrollBtn(!atBottom);
                }}
                className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-5 py-4 space-y-6 bg-background scroll-smooth"
              >
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      'flex flex-col gap-2',
                      msg.role === 'user' ? 'items-end' : 'items-start',
                    )}
                  >
                    {msg.role === 'user' ? (
                      <div className="max-w-[85%] rounded-2xl bg-muted px-3.5 py-2 text-[14px] text-foreground leading-relaxed">
                        {msg.content}
                      </div>
                    ) : (
                      <div className="group/msg w-full space-y-2.5">
                        {/* Collapsible TradingView-style Thinking details (only when drawings were actually plotted) */}
                        {msg.drawings && msg.drawings.length > 0 && (
                          <details className="group/think text-[12.5px] text-[#787b86]">
                            <summary className="flex cursor-pointer list-none items-center gap-1 font-medium text-[#5d606b] hover:text-[#131722] transition-colors">
                              <svg viewBox="0 0 18 18" width="13" height="13" className="shrink-0 transition-transform group-open/think:rotate-90">
                                <path fill="currentColor" d="m7.38 4.67-.76.66L9.84 9l-3.22 3.67.76.66L11.16 9 7.38 4.67Z" />
                              </svg>
                              <span>Thinking details</span>
                            </summary>
                            <div className="mt-1.5 flex flex-col gap-1.5 border-l border-[#e0e3eb] pl-3 ml-1.5">
                              <div className="flex items-center gap-2">
                                <span>Loaded {activeSymbol.replace(/^.*:/, '').replace(/\.(NS|BO|P)$/, '')} ({activeTimeframe}) candles</span>
                              </div>
                              <div className="space-y-1.5">
                                <span>Plotted {msg.drawnCount ?? msg.drawings.length} SMC drawings</span>
                                <div className="flex flex-wrap gap-1.5">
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
                                        'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium',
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
                            </div>
                          </details>
                        )}
                        <div className="space-y-1.5 text-[14px] text-foreground leading-relaxed break-words overflow-hidden">
                          {renderMarkdownLite(msg.content)}
                        </div>
                        <div className="flex items-center gap-3 pt-0.5 text-[11px] text-muted-foreground opacity-70 transition-opacity group-hover/msg:opacity-100">
                          <span>{msg.timestamp}</span>
                          <button
                            type="button"
                            onClick={() => { void navigator.clipboard?.writeText(stripJsonForStreamingDisplay(msg.content)); }}
                            className="hover:text-foreground transition-colors cursor-pointer"
                          >
                            Copy
                          </button>
                          {msg.drawings && msg.drawings.length > 0 && (
                            <button
                              type="button"
                              onClick={handleClearAiDrawings}
                              className="hover:text-destructive transition-colors cursor-pointer"
                            >
                              Clear zones
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {/* Live streaming state: minimal TV dots (no fake skeleton or hardcoded steps) */}
                {isStreaming && (
                  <div className="w-full space-y-2 overflow-hidden">
                    {!streamingText ? (
                      <div className="flex items-center gap-1 py-1 text-[#787b86]" aria-label="Thinking">
                        <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
                        <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse [animation-delay:150ms]" />
                        <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse [animation-delay:300ms]" />
                      </div>
                    ) : (
                      <div className="space-y-1.5 text-[14px] text-[#000000] break-words">
                        {renderMarkdownLite(streamingText)}
                        <span className="inline-block w-1.5 h-3.5 ml-0.5 bg-[#000000]/70 animate-pulse align-middle" />
                      </div>
                    )}
                  </div>
                )}
              </div>
              {showScrollBtn && (
                <button
                  type="button"
                  title="Scroll to bottom"
                  onClick={() => {
                    const el = chatScrollRef.current;
                    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
                    autoScrollRef.current = true;
                    setShowScrollBtn(false);
                  }}
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex size-8 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-md hover:bg-muted transition-all cursor-pointer"
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 3.5v9M4 8.5l4 4 4-4" />
                  </svg>
                </button>
              )}
              </div>

              <div className="p-3 border-t border-border/70 bg-background">
                {renderKortixComposer()}
              </div>
            </>
          )}
        </aside>
      )}

      {/* TradingView 44px right-side widget rail */}
      <TvRightRail
        active={
          journalOpen
            ? 'journal'
            : chatOpen
              ? 'ai'
              : watchlistOpen
                ? 'watchlist'
                : objectTreeOpen
                  ? 'objectTree'
                  : alertsPanelOpen
                    ? 'alerts'
                    : null
        }
        onSelect={(panel: Exclude<TvRightRailPanel, null>) => {
          const nextWatch = panel === 'watchlist' ? !watchlistOpen : false;
          const nextTree = panel === 'objectTree' ? !objectTreeOpen : false;
          const nextAlerts = panel === 'alerts' ? !alertsPanelOpen : false;
          const nextJournal = panel === 'journal' ? !journalOpen : false;
          const nextChat = panel === 'ai' ? !chatOpen : false;
          setWatchlistOpen(nextWatch);
          setObjectTreeOpen(nextTree);
          setAlertsPanelOpen(nextAlerts);
          setJournalOpen(nextJournal);
          setChatOpen(nextChat);
        }}
      />
        </div>

      <TvCompareOverlay
        getChart={() => wsRef.current?.chart ?? null}
        timeframe={activeTimeframe}
      />

      <TvAlertEngine
        symbol={activeSymbol}
        getLastPrice={() => {
          try {
            const ch = wsRef.current?.chart as unknown as {
              bars?: () => Array<{ close?: number }>;
              visibleBars?: () => Array<{ close?: number }>;
            } | undefined;
            const list = ch?.bars?.() ?? ch?.visibleBars?.() ?? [];
            const last = list[list.length - 1]?.close;
            return typeof last === 'number' && Number.isFinite(last) ? last : null;
          } catch {
            return null;
          }
        }}
      />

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
          const routed = routeVelaSymbol(sym);
          if (ch) void ch.setMarket({ symbol: routed });
          setActiveSymbol(sym);
          onSymbolChange?.(sym);
        }}
      />
    </div>
  );
}
