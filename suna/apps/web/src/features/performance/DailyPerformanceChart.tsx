'use client';

import React, { useMemo, useState, useRef, useEffect, useCallback } from 'react';

export type DailyEquityPoint = {
  date: string;
  equity: number;
};

function formatInr(v: number): string {
  const abs = Math.abs(v);
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: abs >= 100 ? 0 : 2,
  }).format(abs);
  return `${v >= 0 ? '+' : '-'}₹${formatted}`;
}

function formatDateLabel(dateStr: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: '2-digit',
  });
}

function buildSmoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export function DailyPerformanceChart({
  data,
  height = 210,
}: {
  data: DailyEquityPoint[];
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isPositive = useMemo(() => {
    if (data.length === 0) return true;
    return data[data.length - 1].equity >= 0;
  }, [data]);

  const strokeHex = isPositive ? '#10b981' : '#f43f5e';

  const points = useMemo(() => {
    if (data.length === 0 || width < 10) return [];
    const padTop = 22;
    const padBottom = 18;
    const innerH = Math.max(40, height - padTop - padBottom);

    const values = data.map((d) => d.equity);
    const minVal = Math.min(0, ...values);
    const maxVal = Math.max(1, ...values);
    const span = Math.max(1, maxVal - minVal);

    return data.map((d, i) => {
      const x = data.length === 1 ? width / 2 : (i / (data.length - 1)) * width;
      const y = padTop + innerH - ((d.equity - minVal) / span) * (innerH * 0.82);
      return { x, y, ...d };
    });
  }, [data, width, height]);

  const linePath = useMemo(() => buildSmoothPath(points), [points]);
  const areaPath = useMemo(() => {
    if (points.length === 0) return '';
    const last = points[points.length - 1];
    const first = points[0];
    return `${linePath} L ${last.x} ${height} L ${first.x} ${height} Z`;
  }, [linePath, points, height]);

  const gridColumns = useMemo(() => {
    if (width < 10) return [];
    const cols = 6;
    return Array.from({ length: cols - 1 }, (_, i) => ((i + 1) / cols) * width);
  }, [width]);

  const gridRows = useMemo(() => {
    const rows = 4;
    return Array.from({ length: rows - 1 }, (_, i) => ((i + 1) / rows) * height);
  }, [height]);

  const handlePointer = useCallback(
    (clientX: number) => {
      const el = containerRef.current;
      if (!el || points.length === 0) return;
      const rect = el.getBoundingClientRect();
      const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
      let nearest = 0;
      let bestDist = Infinity;
      for (let i = 0; i < points.length; i += 1) {
        const dist = Math.abs(points[i].x - relX);
        if (dist < bestDist) {
          bestDist = dist;
          nearest = i;
        }
      }
      setHoverIdx(nearest);
    },
    [points],
  );

  const active = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div
      ref={containerRef}
      className="relative w-full select-none overflow-hidden rounded-xl border border-border/60 bg-muted/30 dark:bg-muted/20 font-sans"
      style={{ height }}
    >
      {width > 10 && (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block"
          onMouseMove={(e) => handlePointer(e.clientX)}
          onMouseLeave={() => setHoverIdx(null)}
          onTouchStart={(e) => {
            if (e.touches[0]) handlePointer(e.touches[0].clientX);
          }}
          onTouchMove={(e) => {
            if (e.touches[0]) handlePointer(e.touches[0].clientX);
          }}
        >
          <defs>
            <linearGradient id="kortix-area-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeHex} stopOpacity={0.22} />
              <stop offset="100%" stopColor={strokeHex} stopOpacity={0.01} />
            </linearGradient>
          </defs>

          {gridRows.map((gy) => (
            <line
              key={`r-${gy}`}
              x1={0}
              x2={width}
              y1={gy}
              y2={gy}
              stroke="currentColor"
              className="text-border"
              strokeOpacity={0.45}
              strokeDasharray="2,4"
              pointerEvents="none"
            />
          ))}

          {gridColumns.map((gx) => (
            <line
              key={`c-${gx}`}
              x1={gx}
              x2={gx}
              y1={0}
              y2={height}
              stroke="currentColor"
              className="text-border"
              strokeOpacity={0.45}
              strokeDasharray="2,4"
              pointerEvents="none"
            />
          ))}

          {points.length > 1 && (
            <>
              <path d={areaPath} fill="url(#kortix-area-gradient)" />
              <path
                d={linePath}
                fill="none"
                stroke={strokeHex}
                strokeWidth={2}
                strokeLinecap="round"
              />
            </>
          )}

          {active && (
            <g pointerEvents="none">
              <line
                x1={active.x}
                x2={active.x}
                y1={0}
                y2={height}
                stroke={strokeHex}
                strokeWidth={1.5}
                strokeOpacity={0.6}
                strokeDasharray="4,3"
              />
              <circle
                cx={active.x}
                cy={active.y}
                r={4.5}
                fill={strokeHex}
                stroke="currentColor"
                className="text-background"
                strokeWidth={2}
              />
            </g>
          )}
        </svg>
      )}

      {active && (
        <>
          <div
            className="pointer-events-none absolute z-10 rounded-lg border border-border bg-popover px-2.5 py-1 text-xs font-medium tabular-nums text-popover-foreground shadow-md"
            style={{
              top: Math.max(8, active.y - 18),
              left: active.x > width - 110 ? Math.max(8, active.x - 94) : active.x + 12,
            }}
          >
            {formatInr(active.equity)}
          </div>
          <div
            className="pointer-events-none absolute z-10 min-w-[72px] rounded-md bg-foreground px-2 py-0.5 text-center text-[10px] font-medium text-background shadow-sm"
            style={{
              bottom: 10,
              left: Math.max(44, Math.min(width - 44, active.x)),
              transform: 'translateX(-50%)',
            }}
          >
            {formatDateLabel(active.date)}
          </div>
        </>
      )}
    </div>
  );
}
