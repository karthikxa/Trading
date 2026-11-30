'use client';

import React, { useMemo, useState, useRef, useEffect, useCallback } from 'react';

export type DailyEquityPoint = {
  date: string;
  equity: number;
};

const BACKGROUND = '#3b6978';
const BACKGROUND_2 = '#204051';
const ACCENT_COLOR = '#edffea';
const ACCENT_COLOR_DARK = '#75daad';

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

/**
 * Generates a smooth monotone cubic SVG path through ordered (x, y) points.
 */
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
      className="relative w-full select-none overflow-hidden rounded-[14px]"
      style={{ height, background: BACKGROUND }}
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
            <linearGradient id="area-background-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={BACKGROUND} />
              <stop offset="100%" stopColor={BACKGROUND_2} />
            </linearGradient>
            <linearGradient id="area-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ACCENT_COLOR} stopOpacity={0.9} />
              <stop offset="100%" stopColor={ACCENT_COLOR} stopOpacity={0.1} />
            </linearGradient>
          </defs>

          <rect
            x={0}
            y={0}
            width={width}
            height={height}
            fill="url(#area-background-gradient)"
            rx={14}
          />

          {gridColumns.map((gx) => (
            <line
              key={gx}
              x1={gx}
              x2={gx}
              y1={0}
              y2={height}
              stroke={ACCENT_COLOR}
              strokeOpacity={0.2}
              strokeDasharray="1,3"
              pointerEvents="none"
            />
          ))}

          {points.length > 1 && (
            <>
              <path d={areaPath} fill="url(#area-gradient)" />
              <path
                d={linePath}
                fill="none"
                stroke={ACCENT_COLOR}
                strokeWidth={1.5}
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
                stroke={ACCENT_COLOR_DARK}
                strokeWidth={2}
                strokeDasharray="5,2"
              />
              <circle
                cx={active.x}
                cy={active.y + 1}
                r={4}
                fill="black"
                fillOpacity={0.15}
              />
              <circle
                cx={active.x}
                cy={active.y}
                r={4}
                fill={ACCENT_COLOR_DARK}
                stroke="white"
                strokeWidth={2}
              />
            </g>
          )}
        </svg>
      )}

      {active && (
        <>
          <div
            className="pointer-events-none absolute z-10 rounded px-2 py-1 text-[11px] font-medium tabular-nums shadow-md"
            style={{
              top: Math.max(8, active.y - 16),
              left: active.x > width - 105 ? Math.max(8, active.x - 88) : active.x + 12,
              background: BACKGROUND,
              border: '1px solid white',
              color: 'white',
            }}
          >
            {formatInr(active.equity)}
          </div>
          <div
            className="pointer-events-none absolute z-10 min-w-[72px] rounded bg-white px-2 py-0.5 text-center text-[10px] font-medium text-zinc-900 shadow-sm"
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
