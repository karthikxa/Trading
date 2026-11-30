'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@kortix-components/card';
import { Badge } from '@kortix-components/badge';
import { Tabs, TabsList, TabsTrigger } from '@kortix-components/tabs';
import { Pulse } from '@phosphor-icons/react';

export interface EquityPoint {
  idx: number;
  label: string;
  equity: number;
  drawdown: number;
  pnl: number;
}

interface EquityCurveChartProps {
  points: EquityPoint[];
  startingBalance: number;
  peak: number;
  trough: number;
  maxDrawdown: number;
}

function fmtInr(val: number): string {
  if (val === 0) return '₹0.00';
  const sign = val > 0 ? '+' : '-';
  return `${sign}₹${Math.abs(val).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtCompactInr(val: number): string {
  const abs = Math.abs(val);
  const sign = val > 0 ? '+' : val < 0 ? '-' : '';
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  return `${sign}₹${abs.toFixed(0)}`;
}

/**
 * Fritsch-Carlson monotone cubic Hermite spline:
 * Smooth like a Bezier curve, but strictly bounded between neighboring points
 * so it NEVER overshoots above peaks or below troughs.
 */
function buildMonotonePath(coords: { x: number; y: number }[]): string {
  const n = coords.length;
  if (n === 0) return '';
  if (n === 1) return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  if (n === 2) {
    return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)} L ${coords[1].x.toFixed(1)} ${coords[1].y.toFixed(1)}`;
  }

  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const ddx = Math.max(1e-6, coords[i + 1].x - coords[i].x);
    const ddy = coords[i + 1].y - coords[i].y;
    dx.push(ddx);
    dy.push(ddy);
    slopes.push(ddy / ddx);
  }

  const tangents: number[] = [slopes[0]];
  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents.push(0);
    } else {
      tangents.push((slopes[i - 1] + slopes[i]) / 2);
    }
  }
  tangents.push(slopes[n - 2]);

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slopes[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / slopes[i];
      const b = tangents[i + 1] / slopes[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const s = 3 / h;
        tangents[i] = s * a * slopes[i];
        tangents[i + 1] = s * b * slopes[i];
      }
    }
  }

  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    const cp1x = coords[i].x + h;
    const cp1y = coords[i].y + h * tangents[i];
    const cp2x = coords[i + 1].x - h;
    const cp2y = coords[i + 1].y - h * tangents[i + 1];
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${coords[i + 1].x.toFixed(1)} ${coords[i + 1].y.toFixed(1)}`;
  }
  return d;
}

export function EquityCurveChart({
  points,
  startingBalance,
  peak,
  trough,
  maxDrawdown,
}: EquityCurveChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [mode, setMode] = useState<'equity' | 'drawdown'>('equity');

  const W = 820;
  const H = 220;
  const padLeft = 58;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 18;

  const chart = useMemo(() => {
    if (points.length === 0) return null;
    const allPts = [
      { idx: -1, label: 'Start Baseline', equity: 0, drawdown: 0, pnl: 0 },
      ...points,
    ];

    const values = allPts.map((p) => (mode === 'equity' ? p.equity : p.drawdown));
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const padSpan = Math.max(10, (rawMax - rawMin) * 0.1);
    const minVal = rawMin - padSpan * 0.5;
    const maxVal = rawMax + padSpan * 0.5;
    const span = Math.max(1, maxVal - minVal);

    const toY = (v: number) =>
      padTop + ((maxVal - v) / span) * (H - padTop - padBottom);
    const toX = (i: number) =>
      allPts.length === 1
        ? W - padRight
        : padLeft + (i / (allPts.length - 1)) * (W - padLeft - padRight);

    const coords = allPts.map((p, i) => {
      const val = mode === 'equity' ? p.equity : p.drawdown;
      return {
        x: toX(i),
        y: toY(val),
        val,
        point: p,
      };
    });

    const linePath = buildMonotonePath(coords);
    const bottomY = H - padBottom;
    const baselineY = Math.min(bottomY, Math.max(padTop, toY(0)));
    const areaPath =
      mode === 'equity'
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${bottomY} L ${coords[0].x.toFixed(1)} ${bottomY} Z`
        : `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`;

    const yTicks = [maxVal, (maxVal + minVal) / 2, minVal].map((v) => ({
      v,
      y: toY(v),
    }));

    return {
      coords,
      linePath,
      areaPath,
      baselineY,
      bottomY,
      yTicks,
      gridXs: [0.25, 0.5, 0.75].map((r) => padLeft + r * (W - padLeft - padRight)),
    };
  }, [points, mode]);

  // Animated wavy dithered dot matrix clipped under the equity curve
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas || !chart) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    let raf = 0;
    let phase = 0;
    let isVisible = true;
    const area2d = new Path2D(chart.areaPath);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.05 },
    );
    io.observe(canvas);

    const draw = () => {
      if (!isVisible || document.visibilityState !== 'visible') {
        raf = requestAnimationFrame(draw);
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      phase += 0.035;
      const isDark = document.documentElement.classList.contains('dark');
      ctx.save();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.scale(dpr, dpr);
      ctx.clip(area2d);
      ctx.fillStyle = isDark ? '#fafafa' : '#18181b';

      const step = 6;
      for (let x = padLeft; x <= W - padRight; x += step) {
        for (let y = padTop; y <= H - padBottom; y += step) {
          const wave =
            0.5 +
            0.5 *
              Math.sin(x * 0.035 - phase + Math.cos(y * 0.05 + phase * 0.6));
          const verticalFade = Math.max(0.15, 1 - (y - padTop) / (H - padTop));
          const dotSize = (0.7 + 1.5 * wave) * verticalFade;
          ctx.globalAlpha = 0.07 + 0.14 * wave * verticalFade;
          ctx.fillRect(x - dotSize / 2, y - dotSize / 2, dotSize, dotSize);
        }
      }
      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [chart]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!chart || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * W;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < chart.coords.length; i++) {
      const d = Math.abs(chart.coords[i].x - relX);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    setHoverIdx(best);
  };

  const activeCoord =
    chart && hoverIdx !== null && chart.coords[hoverIdx]
      ? chart.coords[hoverIdx]
      : chart
        ? chart.coords[chart.coords.length - 1]
        : null;

  return (
    <Card className="bg-card border-border/70 rounded-2xl p-5 shadow-2xs flex flex-col gap-4 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="size-7 rounded-full bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
            <Pulse className="size-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-foreground tracking-tight">
              {mode === 'equity' ? 'Cumulative Equity Curve' : 'Underwater Drawdown'}
            </h2>
            <p className="text-[11px] text-muted-foreground font-sans tabular-nums">
              Baseline: ₹{startingBalance.toLocaleString('en-IN')} · Peak {fmtCompactInr(peak)} · Max DD{' '}
              {maxDrawdown > 0 ? `-${fmtCompactInr(maxDrawdown).replace(/^[+-]/, '')}` : '₹0'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="text-[11px] font-sans tabular-nums rounded-md hidden sm:inline-flex">
            Trough {fmtCompactInr(trough)}
          </Badge>
          <Tabs value={mode} onValueChange={(v) => setMode(v as 'equity' | 'drawdown')}>
            <TabsList>
              <TabsTrigger value="equity" size="xs">
                Equity
              </TabsTrigger>
              <TabsTrigger value="drawdown" size="xs">
                Drawdown
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      {chart && activeCoord ? (
        <div
          ref={containerRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          className="relative w-full h-56 select-none cursor-crosshair overflow-hidden"
        >
          <canvas
            ref={waveCanvasRef}
            className="pointer-events-none absolute inset-0 w-full h-full"
          />
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="relative w-full h-full"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="kortixBwEqGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.16" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0.01" />
              </linearGradient>
              <pattern id="kortixEqDots" width="6" height="6" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="0.9" fill="currentColor" fillOpacity="0.16" />
              </pattern>
            </defs>

            {/* Horizontal & vertical dashed gridlines */}
            {chart.yTicks.map((tick, idx) => (
              <line
                key={`hy-${idx}`}
                x1={padLeft}
                x2={W - padRight}
                y1={tick.y}
                y2={tick.y}
                stroke="currentColor"
                strokeOpacity="0.08"
                strokeDasharray="3 4"
              />
            ))}
            {chart.gridXs.map((gx, idx) => (
              <line
                key={`vx-${idx}`}
                x1={gx}
                x2={gx}
                y1={padTop}
                y2={chart.bottomY}
                stroke="currentColor"
                strokeOpacity="0.07"
                strokeDasharray="3 4"
              />
            ))}

            {/* Starting balance zero baseline */}
            <line
              x1={padLeft}
              x2={W - padRight}
              y1={chart.baselineY}
              y2={chart.baselineY}
              stroke="currentColor"
              strokeOpacity="0.2"
              strokeDasharray="4 4"
            />

            {/* Gradient area fill (animated wavy dots rendered in waveCanvasRef below) */}
            <path d={chart.areaPath} fill="url(#kortixBwEqGrad)" className="text-foreground" />

            {/* Smooth monotone monochrome line */}
            <path
              d={chart.linePath}
              fill="none"
              stroke="currentColor"
              className="text-foreground"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />

            {/* Hover vertical crosshair */}
            {hoverIdx !== null && (
              <line
                x1={activeCoord.x}
                x2={activeCoord.x}
                y1={padTop}
                y2={chart.bottomY}
                stroke="currentColor"
                className="text-foreground"
                strokeOpacity="0.3"
                strokeDasharray="3 3"
              />
            )}
          </svg>

          {/* Crisp non-stretched Y-axis labels */}
          <div className="pointer-events-none absolute left-0 top-0 bottom-0 w-14 flex flex-col justify-between py-2 text-[10px] font-sans tabular-nums text-muted-foreground">
            {chart.yTicks.map((t, i) => (
              <span key={i} className="leading-none">
                {fmtCompactInr(t.v)}
              </span>
            ))}
          </div>

          {/* Crisp active point indicator */}
          <div
            style={{
              left: `${(activeCoord.x / W) * 100}%`,
              top: `${(activeCoord.y / H) * 100}%`,
            }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 size-2.5 rounded-full bg-foreground ring-4 ring-foreground/15 shadow-sm transition-[left,top] duration-75"
          />

          {/* Floating Kortix tooltip pill */}
          {hoverIdx !== null && (
            <div
              style={{
                left: `${Math.min(86, Math.max(16, (activeCoord.x / W) * 100))}%`,
                top: `${Math.max(22, (activeCoord.y / H) * 100 - 8)}%`,
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-full z-10 rounded-xl border border-border/80 bg-popover px-3 py-1.5 shadow-lg text-left"
            >
              <div className="text-[10px] font-medium text-muted-foreground whitespace-nowrap">
                {activeCoord.point.label}
              </div>
              <div className="text-xs font-sans tabular-nums font-semibold text-foreground whitespace-nowrap">
                {fmtInr(activeCoord.val)}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </Card>
  );
}

export default EquityCurveChart;
