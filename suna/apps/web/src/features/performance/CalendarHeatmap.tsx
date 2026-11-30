'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { Card } from '@kortix-components/card';

export type CalendarDay = { t: number; value: number };

const DAY_MS = 86_400_000;
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const TRACK = 'color-mix(in oklch, currentColor 9%, transparent)';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_FMT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  timeZone: 'UTC',
});
const DAY_FMT = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatCount(n: number): string {
  return new Intl.NumberFormat('en-IN').format(n);
}

function intensityColor(ratio: number, hue: string): string {
  const pct = Math.round(28 + Math.max(0, Math.min(1, ratio)) * 72);
  return `color-mix(in oklch, ${hue} ${pct}%, ${TRACK})`;
}

function weekStart(t: number): number {
  return t - new Date(t).getUTCDay() * DAY_MS;
}

function useElementWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = React.useRef<T | null>(null);
  const [width, setWidth] = React.useState(0);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return [ref, width];
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

export interface CalendarHeatmapProps {
  className?: string;
  data: CalendarDay[];
  cell?: number;
  label?: string;
  hue?: string;
}

export function CalendarHeatmap({
  className,
  data,
  cell = 14,
  label = 'trades',
  hue = '#14f1d9',
}: CalendarHeatmapProps) {
  const reduce = usePrefersReducedMotion();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const [hovered, setHovered] = React.useState<CalendarDay | null>(null);

  const byDay = React.useMemo(() => {
    const map = new Map<number, CalendarDay>();
    for (const day of data) map.set(day.t, day);
    return map;
  }, [data]);

  const weeks = React.useMemo(() => {
    if (!data.length) return [];
    const sorted = [...data].sort((a, b) => a.t - b.t);
    const first = weekStart(sorted[0].t);
    const last = weekStart(sorted[sorted.length - 1].t);
    const columns: (CalendarDay | null)[][] = [];
    for (let w = first; w <= last; w += 7 * DAY_MS) {
      const column: (CalendarDay | null)[] = [];
      for (let d = 0; d < 7; d += 1) {
        const t = w + d * DAY_MS;
        column.push(
          byDay.get(t) ??
            (t >= sorted[0].t && t <= sorted[sorted.length - 1].t ? { t, value: 0 } : null),
        );
      }
      columns.push(column);
    }
    return columns;
  }, [data, byDay]);

  const max = React.useMemo(() => Math.max(1, ...data.map((d) => d.value)), [data]);
  const total = React.useMemo(() => data.reduce((sum, d) => sum + d.value, 0), [data]);

  const streaks = React.useMemo(() => {
    const sorted = [...data].sort((a, b) => a.t - b.t);
    let longest = 0;
    let run = 0;
    for (const day of sorted) {
      run = day.value > 0 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    let current = 0;
    for (let i = sorted.length - 1; i >= 0 && sorted[i].value > 0; i -= 1) {
      current += 1;
    }
    return { longest, current };
  }, [data]);

  const LABEL_W = 32;
  const MONTH_H = 20;
  const available = Math.max(240, width - LABEL_W - 8);
  const size = Math.max(
    8,
    Math.min(cell, Math.floor(available / Math.max(weeks.length, 1)) - 2),
  );
  const gapped = size + 2;

  const gridW = weeks.length * gapped;
  const gridH = 7 * gapped;
  const w = LABEL_W + gridW;
  const h = MONTH_H + gridH;

  const bucket = React.useCallback(
    (value: number) => (value <= 0 ? 0 : Math.min(4, Math.ceil((value / max) * 4))),
    [max],
  );

  const monthMarks = React.useMemo(() => {
    const marks: { x: number; label: string }[] = [];
    let lastMonth = -1;
    weeks.forEach((column, index) => {
      const day = column.find(Boolean);
      if (!day) return;
      const month = new Date(day.t).getUTCMonth();
      if (month === lastMonth) return;
      lastMonth = month;
      const x = LABEL_W + index * gapped;
      if (marks.length && x - marks[marks.length - 1].x < 28) return;
      marks.push({ x, label: MONTH_FMT.format(day.t) });
    });
    return marks;
  }, [weeks, gapped]);

  const ready = width > 0;

  return (
    <Card
      className={cn(
        'rounded-2xl border-border/70 bg-card p-5 shadow-sm font-sans',
        className,
      )}
    >
      <div
        ref={wrapRef}
        className="flex w-full flex-col text-neutral-500 dark:text-neutral-400"
      >
        <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div>
            <p className="text-[13px] font-semibold tracking-tight text-foreground tabular-nums">
              {formatCount(total)} {label} in the last year
            </p>
            <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
              {streaks.current} day current streak · {streaks.longest} day longest
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((step) => (
              <span
                key={step}
                className="size-[11px] rounded-[2.5px]"
                style={{
                  background: step === 0 ? TRACK : intensityColor(step / 4, hue),
                }}
              />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="relative w-full overflow-x-auto">
          {!ready ? (
            <div style={{ height: h }} />
          ) : (
            <svg
              width={w}
              height={h}
              viewBox={`0 0 ${w} ${h}`}
              className="block select-none"
              role="img"
              aria-label={`${formatCount(total)} ${label} over the last year. Longest streak ${streaks.longest} days.`}
              onPointerLeave={() => setHovered(null)}
            >
              <g className="font-sans">
                {monthMarks.map((mark) => (
                  <text
                    key={`${mark.x}-${mark.label}`}
                    x={mark.x}
                    y={13}
                    fontSize={10.5}
                    fontWeight={500}
                    fill="currentColor"
                  >
                    {mark.label}
                  </text>
                ))}
                {[1, 3, 5].map((row) => (
                  <text
                    key={row}
                    x={0}
                    y={MONTH_H + row * gapped + size / 2}
                    dominantBaseline="middle"
                    fontSize={10}
                    fill="currentColor"
                  >
                    {WEEKDAYS[row]}
                  </text>
                ))}
              </g>

              {weeks.map((column, col) =>
                column.map((day, row) => {
                  if (!day) return null;
                  const step = bucket(day.value);
                  const active = hovered?.t === day.t;
                  return (
                    <rect
                      key={day.t}
                      x={LABEL_W + col * gapped}
                      y={MONTH_H + row * gapped}
                      width={size}
                      height={size}
                      rx={Math.max(2, size * 0.22)}
                      fill={step === 0 ? TRACK : intensityColor(step / 4, hue)}
                      stroke={active ? 'currentColor' : 'transparent'}
                      strokeWidth={1.25}
                      className="text-neutral-900 dark:text-white"
                      onPointerEnter={() => setHovered(day)}
                      style={{
                        transition: reduce ? undefined : `stroke 120ms ${EASE}`,
                      }}
                    />
                  );
                }),
              )}
            </svg>
          )}
        </div>

        <p
          className="mt-2 h-4 text-[11px] tabular-nums text-foreground/80 transition-opacity duration-150"
          style={{ opacity: hovered ? 1 : 0 }}
          aria-live="polite"
        >
          {hovered
            ? `${hovered.value === 0 ? 'No' : hovered.value} ${label} on ${DAY_FMT.format(hovered.t)}`
            : '\u00A0'}
        </p>
      </div>
    </Card>
  );
}

export default CalendarHeatmap;
