'use client';

import React, { useEffect, useRef, useState, useMemo } from 'react';
import { Card } from '@kortix-components/card';
import { Tabs, TabsList, TabsTrigger } from '@kortix-components/tabs';
import { ChartPie } from '@phosphor-icons/react';
import StockSymbolIcon from '@/features/markets/StockSymbolIcon';
import type { JournalTrade } from '../journal/types';
import { normalizeInstrumentName } from './symbolNormalize';

function useCanvasSetup() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rect = useRef({ width: 0, height: 0 });
  const isVisible = useRef(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onMq = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onMq);

    const canvas = canvasRef.current;
    if (!canvas) {
      return () => mq.removeEventListener('change', onMq);
    }

    const updateSize = () => {
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : canvas.clientWidth;
      const h = parent ? parent.clientHeight : canvas.clientHeight;
      if (w > 0 && h > 0) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        rect.current = { width: w, height: h };
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(canvas.parentElement || canvas);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible.current = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.05 },
    );
    io.observe(canvas);

    return () => {
      mq.removeEventListener('change', onMq);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return { canvasRef, rect, isVisible, reducedMotion };
}

type SliceDef = { name: string; color: string; value: number; pnl: number };

const SLICE_COLORS = ['#18181b', '#3f3f46', '#71717a', '#a1a1aa', '#d4d4d8'];
const SLICE_COLORS_DARK = ['#FFFFFF', '#E2E8F0', '#CBD5E1', '#94A3B8', '#64748B'];

type PeriodKey = 'week' | 'month' | 'quarter' | 'year';
const PERIODS: { key: PeriodKey; label: string; days: number }[] = [
  { key: 'week', label: 'Week', days: 7 },
  { key: 'month', label: 'Month', days: 30 },
  { key: 'quarter', label: 'Quarter', days: 90 },
  { key: 'year', label: 'Year', days: 365 },
];

const smoothstep = (min: number, max: number, value: number) => {
  const x = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return x * x * (3 - 2 * x);
};

const hash = (x: number, y: number) => {
  const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return h - Math.floor(h);
};

const hexToRgba = (hex: string, alpha: number) => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const drawRoundedWedge = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rIn: number,
  rOut: number,
  aStart: number,
  aEnd: number,
  cr: number,
) => {
  const sweep = aEnd - aStart;
  const maxCr = Math.min(cr, (rOut - rIn) / 2, (sweep * rIn) / 2);
  if (sweep <= 0.001) return;
  const crIn = maxCr;
  const crOut = maxCr;

  const aStartIn = aStart + crIn / rIn;
  const aEndIn = aEnd - crIn / rIn;
  const aStartOut = aStart + crOut / rOut;
  const aEndOut = aEnd - crOut / rOut;

  ctx.moveTo(cx + rIn * Math.cos(aStartIn), cy + rIn * Math.sin(aStartIn));
  ctx.arc(cx, cy, rIn, aStartIn, aEndIn);
  ctx.arcTo(
    cx + rIn * Math.cos(aEnd),
    cy + rIn * Math.sin(aEnd),
    cx + rOut * Math.cos(aEnd),
    cy + rOut * Math.sin(aEnd),
    crIn,
  );
  ctx.arcTo(
    cx + rOut * Math.cos(aEnd),
    cy + rOut * Math.sin(aEnd),
    cx + rOut * Math.cos(aEndOut),
    cy + rOut * Math.sin(aEndOut),
    crOut,
  );
  ctx.arc(cx, cy, rOut, aEndOut, aStartOut, true);
  ctx.arcTo(
    cx + rOut * Math.cos(aStart),
    cy + rOut * Math.sin(aStart),
    cx + rIn * Math.cos(aStart),
    cy + rIn * Math.sin(aStart),
    crOut,
  );
  ctx.arcTo(
    cx + rIn * Math.cos(aStart),
    cy + rIn * Math.sin(aStart),
    cx + rIn * Math.cos(aStartIn),
    cy + rIn * Math.sin(aStartIn),
    crIn,
  );
};

interface DitherDonutChartProps {
  trades: JournalTrade[];
  compact?: boolean;
}

export function DitherDonutChart({ trades, compact = false }: DitherDonutChartProps) {
  const [periodIndex, setPeriodIndex] = useState(1); // Month
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const checkDark = () => setIsDark(document.documentElement.classList.contains('dark'));
    checkDark();
    const mo = new MutationObserver(checkDark);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    return () => mo.disconnect();
  }, []);

  const { canvasRef, rect, isVisible, reducedMotion } = useCanvasSetup();
  const period = PERIODS[periodIndex];

  const { slices, shares, total } = useMemo(() => {
    const nowMs = Date.now();
    const inPeriod = trades.filter((t) => {
      if (!t.entryDate) return false;
      const ms = new Date(t.entryDate).getTime();
      return !Number.isNaN(ms) && nowMs - ms <= period.days * 86_400_000;
    });

    const palette = isDark ? SLICE_COLORS_DARK : SLICE_COLORS;
    const distinctPlans = new Set(inPeriod.map((t) => (t.planName || '').trim()).filter(Boolean));
    const groupByPlan = distinctPlans.size > 1;
    const map = new Map<string, { count: number; pnl: number }>();
    for (const t of inPeriod) {
      const key = groupByPlan
        ? (t.planName && t.planName.trim()) || 'Other'
        : normalizeInstrumentName(t.instrument) || 'Other';
      const cur = map.get(key) || { count: 0, pnl: 0 };
      cur.count += 1;
      cur.pnl += t.pnl || 0;
      map.set(key, cur);
    }

    const sorted = Array.from(map.entries()).sort((a, b) => b[1].count - a[1].count);
    let entries = sorted.slice(0, 4);
    if (sorted.length > 4) {
      const rest = sorted.slice(4).reduce(
        (acc, [, v]) => ({ count: acc.count + v.count, pnl: acc.pnl + v.pnl }),
        { count: 0, pnl: 0 },
      );
      entries.push(['Other', rest]);
    }

    if (entries.length === 0) {
      entries = [['No trades in period', { count: 1, pnl: 0 }]];
    }

    const built: SliceDef[] = entries.map(([name, stats], i) => ({
      name,
      color: palette[i % palette.length],
      value: stats.count,
      pnl: stats.pnl,
    }));

    const sum = built.reduce((acc, s) => acc + s.value, 0) || 1;
    return {
      slices: built,
      shares: built.map((s) => s.value / sum),
      total: inPeriod.length,
    };
  }, [trades, period.days, isDark]);

  const slicesRef = useRef<SliceDef[]>(slices);
  slicesRef.current = slices;

  const timeRef = useRef(0);
  const requestRef = useRef<number | undefined>(undefined);
  const morphStartTimeRef = useRef<number>(0);
  const fromSharesRef = useRef<number[]>([]);
  const targetSharesRef = useRef<number[]>([]);
  const dispSharesRef = useRef<number[]>([]);

  const hoverRef = useRef(hoverIndex);
  useEffect(() => {
    hoverRef.current = hoverIndex;
  }, [hoverIndex]);

  useEffect(() => {
    if (dispSharesRef.current.length !== shares.length) {
      dispSharesRef.current = [...shares];
      fromSharesRef.current = [...shares];
      targetSharesRef.current = [...shares];
    } else {
      fromSharesRef.current = [...dispSharesRef.current];
      targetSharesRef.current = [...shares];
      morphStartTimeRef.current = performance.now();
    }
  }, [shares]);

  useEffect(() => {
    const draw = () => {
      if (!isVisible.current) {
        requestRef.current = requestAnimationFrame(draw);
        return;
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { width: logW, height: logH } = rect.current;
      if (logW === 0 || logH === 0) {
        requestRef.current = requestAnimationFrame(draw);
        return;
      }

      timeRef.current += reducedMotion ? 0 : 0.02;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const logicalSize = 200;

      ctx.save();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.scale((logW * dpr) / logicalSize, (logH * dpr) / logicalSize);

      let t = 0;
      if (reducedMotion) {
        t = 1;
      } else if (morphStartTimeRef.current > 0) {
        t = (performance.now() - morphStartTimeRef.current) / 500;
        if (t > 1) t = 1;
      } else {
        t = 1;
      }

      const e = 1 - Math.pow(2, -10 * t);
      for (let i = 0; i < targetSharesRef.current.length; i++) {
        dispSharesRef.current[i] =
          (fromSharesRef.current[i] ?? 0) +
          (targetSharesRef.current[i] - (fromSharesRef.current[i] ?? 0)) * e;
      }

      let startAngle = -Math.PI / 2;
      const gap = dispSharesRef.current.length > 1 ? 0.07 : 0;
      const currentHover = hoverRef.current;
      const curSlices = slicesRef.current;

      for (let i = 0; i < dispSharesRef.current.length; i++) {
        const share = dispSharesRef.current[i];
        if (share <= 0 || !curSlices[i]) continue;

        const sweep = share * Math.PI * 2;
        const aStart = startAngle + gap / 2;
        let aEnd = startAngle + sweep - gap / 2;
        if (aEnd < aStart) aEnd = aStart;

        ctx.save();
        const isHovered = currentHover === i;
        const isAnyHovered = currentHover !== null;

        if (isHovered) {
          const mid = (aStart + aEnd) / 2;
          ctx.translate(Math.cos(mid) * 6, Math.sin(mid) * 6);
        }

        ctx.beginPath();
        drawRoundedWedge(ctx, 100, 100, 55, 86, aStart, aEnd, 6);
        ctx.clip();

        ctx.globalAlpha = isHovered ? 1.0 : isAnyHovered ? 0.3 * 0.78 : 0.84;
        ctx.fillStyle = curSlices[i].color;

        if (isHovered) {
          ctx.shadowColor = hexToRgba(curSlices[i].color, 0.45);
          ctx.shadowBlur = 5;
        }

        const cell = 4.6;
        const t2 = timeRef.current;
        for (let x = 14; x <= 186; x += cell) {
          for (let y = 14; y <= 186; y += cell) {
            const dx = x - 100;
            const dy = y - 100;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 55 - cell || dist > 86 + cell) continue;

            const a = Math.atan2(dy, dx);
            let normalizedA = a - aStart;
            while (normalizedA < 0) normalizedA += Math.PI * 2;
            while (normalizedA >= Math.PI * 2) normalizedA -= Math.PI * 2;
            if (normalizedA > aEnd - aStart) continue;

            const fullness = smoothstep(0.62, 1.0, (dist - 55) / (86 - 55));
            const waveRaw = reducedMotion
              ? 0
              : Math.sin(dist * 0.1 - t2) +
                Math.sin(a * 3 + t2 * 1.5) +
                Math.sin(dx * 0.05 + dy * 0.05 + t2 * 2);
            const wave = smoothstep(-1.5, 1.5, waveRaw);
            const jitter = hash(x, y);

            const size =
              cell *
              ((isHovered ? 0.46 : 0.34) + 0.36 * fullness + 0.26 * wave) *
              (0.78 + 0.42 * jitter);

            ctx.fillRect(x - size / 2, y - size / 2, size, size);
          }
        }

        ctx.restore();
        startAngle += sweep;
      }

      ctx.restore();
      requestRef.current = requestAnimationFrame(draw);
    };

    requestRef.current = requestAnimationFrame(draw);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [reducedMotion, canvasRef, isVisible, rect]);

  if (compact) {
    return (
      <div className="relative w-full h-full flex items-center justify-center p-2">
        <div className="relative w-[130px] h-[130px]">
          <canvas ref={canvasRef} className="w-full h-full block" />
        </div>
      </div>
    );
  }

  return (
    <Card className="w-full h-full bg-card border-border/70 rounded-2xl p-5 shadow-2xs flex flex-col gap-4 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="size-7 rounded-full bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
            <ChartPie className="size-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-foreground tracking-tight">
              Trade Distribution
            </h2>
            <p className="text-[11px] text-muted-foreground">
              {total} {total === 1 ? 'trade' : 'trades'} across {period.label.toLowerCase()}
            </p>
          </div>
        </div>

        <Tabs
          value={period.key}
          onValueChange={(val) => {
            const idx = PERIODS.findIndex((p) => p.key === val);
            if (idx >= 0) setPeriodIndex(idx);
          }}
        >
          <TabsList>
            {PERIODS.map((p) => (
              <TabsTrigger key={p.key} value={p.key} size="xs">
                {p.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-5 my-auto">
        <div className="relative w-[176px] h-[176px] shrink-0">
          <canvas ref={canvasRef} className="w-full h-full block" />
        </div>

        <div className="flex-1 w-full space-y-1.5">
          {slices.map((slice, idx) => {
            const pct = total > 0 ? Math.round(shares[idx] * 100) : 0;
            const isHovered = hoverIndex === idx;
            return (
              <div
                key={slice.name}
                onMouseEnter={() => setHoverIndex(idx)}
                onMouseLeave={() => setHoverIndex(null)}
                className={`flex items-center justify-between px-3 py-2 rounded-xl transition-colors cursor-pointer border ${
                  isHovered
                    ? 'bg-muted/60 border-border'
                    : 'border-transparent hover:bg-muted/30'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <StockSymbolIcon symbol={slice.name} size="sm" className="shrink-0" />
                  <span className="text-xs font-medium text-foreground truncate">{slice.name}</span>
                </div>
                <div className="flex items-center gap-3 text-xs shrink-0">
                  <span
                    className={`font-sans tabular-nums font-semibold ${
                      total === 0
                        ? 'text-muted-foreground'
                        : slice.pnl > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : slice.pnl < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-foreground'
                    }`}
                  >
                    {total > 0
                      ? `${slice.pnl > 0 ? '+' : slice.pnl < 0 ? '-' : ''}₹${Math.abs(slice.pnl).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : '₹0.00'}
                  </span>
                  <span className="font-sans tabular-nums font-medium text-muted-foreground">
                    {total > 0 ? `${slice.value}T` : '0T'}
                  </span>
                  <span className="text-[11px] w-8 text-right font-sans tabular-nums text-muted-foreground">
                    {pct}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}

export default DitherDonutChart;
