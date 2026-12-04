'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@kortix-components/card';
import { cn } from '@/lib/utils';
import type { JournalTrade } from '../journal/types';

type Tab = 'daily' | 'weekly' | 'monthly';
type DotCol = {
  val: number;
  type: 'light' | 'dark';
  label: string;
  amount: string;
};

const TAB_ORDER: Tab[] = ['daily', 'weekly', 'monthly'];
const easeOutQuart = (x: number) => 1 - Math.pow(1 - x, 4);

function fmtInr(v: number): string {
  const abs = Math.abs(v);
  const s = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: abs >= 100 ? 0 : 2,
  }).format(abs);
  return `${v >= 0 ? '+' : '-'}₹${s}`;
}

export function DotGraphCard({
  trades,
  capital = 100000,
  className,
}: {
  trades: JournalTrade[];
  capital?: number;
  className?: string;
}) {
  const [activeTab, setActiveTab] = useState<Tab>('monthly');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [tipX, setTipX] = useState<number>(0);
  const [displayPct, setDisplayPct] = useState(0);
  const [dhanCapital, setDhanCapital] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    try {
      const raw = localStorage.getItem('kortix_trading_dhan_funds');
      if (raw) {
        const parsed = JSON.parse(raw);
        const bal = Number(parsed?.availabelBalance || parsed?.sodLimit || parsed?.withdrawableBalance || 0);
        if (bal > 0) return bal;
      }
    } catch {}
    return 0;
  });
  const currentCounterVal = useRef(0);
  const rafRef = useRef<number | null>(null);
  const graphWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/dhan?action=funds', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (!active || !res?.data) return;
        const bal = Number(res.data?.availabelBalance || res.data?.sodLimit || res.data?.withdrawableBalance || 0);
        if (bal > 0) setDhanCapital(bal);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const dataset = useMemo(() => {
    const now = new Date();
    const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const DAY_MS = 86_400_000;

    const sorted = [...trades].sort((a, b) => (a.entryDate || '').localeCompare(b.entryDate || ''));

    const buildColumns = (windowDays: number, splitDays: number, leftTag: string, rightTag: string) => {
      const startMs = todayMs - (windowDays - 1) * DAY_MS;
      const splitMs = todayMs - (splitDays - 1) * DAY_MS;
      const byDay = new Map<string, number>();

      for (const t of sorted) {
        if (!t.entryDate) continue;
        byDay.set(t.entryDate, (byDay.get(t.entryDate) || 0) + (t.pnl || 0));
      }

      let leftSum = 0;
      let rightSum = 0;
      const entries: { date: string; pnl: number; type: 'light' | 'dark' }[] = [];

      for (let ms = startMs; ms <= todayMs; ms += DAY_MS) {
        const key = new Date(ms).toISOString().slice(0, 10);
        const pnl = byDay.get(key) || 0;
        const type: 'light' | 'dark' = ms < splitMs ? 'light' : 'dark';
        if (type === 'light') leftSum += pnl;
        else rightSum += pnl;
        entries.push({ date: key, pnl, type });
      }

      const maxAbs = Math.max(1, ...entries.map((e) => Math.abs(e.pnl)));
      const cols: DotCol[] = entries.map((e) => {
        const dots = e.pnl === 0 ? 1 : Math.max(2, Math.min(13, Math.round((Math.abs(e.pnl) / maxAbs) * 12) + 1));
        const dLabel = new Date(`${e.date}T00:00:00Z`).toLocaleDateString('en-IN', {
          month: 'short',
          day: 'numeric',
          timeZone: 'UTC',
        });
        return {
          val: dots,
          type: e.type,
          label: dLabel,
          amount: fmtInr(e.pnl),
        };
      });

      const baseCap = dhanCapital > 0 ? dhanCapital : capital > 0 ? capital : 100000;
      const totalNetPnl = sorted.reduce((acc, t) => acc + (t.pnl || 0), 0);
      const pctReturn = Number(((totalNetPnl / baseCap) * 100).toFixed(2));

      return {
        pct: pctReturn,
        labelRight: `${rightTag} ${fmtInr(rightSum)}`,
        cols,
      };
    };

    if (activeTab === 'daily') {
      return buildColumns(18, 9, 'PRIOR', 'RECENT');
    }
    if (activeTab === 'weekly') {
      return buildColumns(14, 7, 'LAST WK', 'THIS WK');
    }
    return buildColumns(42, 21, 'PRIOR 21D', 'LAST 21D');
  }, [trades, activeTab, capital, dhanCapital]);

  useEffect(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const target = dataset.pct;
    const duration = 900;
    const start = currentCounterVal.current;
    const diff = target - start;
    const t0 = performance.now();

    const step = (now: number) => {
      const p = Math.min((now - t0) / duration, 1);
      const val = Number((start + diff * easeOutQuart(p)).toFixed(2));
      currentCounterVal.current = val;
      setDisplayPct(val);
      if (p < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        currentCounterVal.current = target;
        setDisplayPct(target);
      }
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [dataset.pct]);

  const handleContainerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = graphWrapRef.current;
    if (!el || dataset.cols.length === 0) return;
    const rect = el.getBoundingClientRect();
    const relX = Math.max(0, Math.min(rect.width - 1, e.clientX - rect.left));
    const idx = Math.min(
      dataset.cols.length - 1,
      Math.max(0, Math.floor((relX / rect.width) * dataset.cols.length)),
    );
    const colWidth = rect.width / dataset.cols.length;
    setHoverIdx(idx);
    setTipX(Math.min(rect.width - 52, Math.max(52, (idx + 0.5) * colWidth)));
  };

  const hoveredCol = hoverIdx !== null ? dataset.cols[hoverIdx] : null;

  return (
    <Card
      className={cn(
        'rounded-2xl border border-border/70 bg-card shadow-sm flex flex-col justify-between overflow-hidden font-sans',
        className,
      )}
    >
      <div className="flex items-start justify-between px-6 pt-5 pb-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground font-sans">
            Net Return
          </span>
          <div className="text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums font-sans text-foreground">
            {displayPct >= 0 ? '+' : ''}
            {displayPct.toFixed(2)}%
          </div>
        </div>

        <div className="flex items-center gap-3 pt-1">
          {TAB_ORDER.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setActiveTab(t)}
              className={cn(
                'text-[11px] font-medium uppercase tracking-wider transition-colors cursor-pointer bg-transparent border-0 p-0 font-sans',
                activeTab === t
                  ? 'text-foreground'
                  : 'text-muted-foreground/60 hover:text-muted-foreground',
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="h-px w-full bg-border/60" />

      <div className="relative px-6 pt-8 pb-5">
        {hoveredCol && (
          <div
            className="pointer-events-none absolute top-1.5 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-2.5 py-1 text-[11px] font-medium text-background shadow-md font-sans tabular-nums"
            style={{ left: tipX + 24 }}
          >
            <span>{hoveredCol.label}</span>
            <span className="ml-1.5 opacity-75">{hoveredCol.amount}</span>
          </div>
        )}

        <div
          ref={graphWrapRef}
          onMouseMove={handleContainerMove}
          onMouseLeave={() => setHoverIdx(null)}
          className="flex items-end h-[120px] cursor-crosshair"
          style={{
            WebkitMaskImage: 'linear-gradient(to right, black 88%, transparent 100%)',
            maskImage: 'linear-gradient(to right, black 88%, transparent 100%)',
          }}
        >
          {dataset.cols.map((col, colIdx) => {
            const isDimmed = hoverIdx !== null && hoverIdx !== colIdx;
            const isHovered = hoverIdx === colIdx;
            return (
              <div
                key={colIdx}
                className={cn(
                  'flex-1 flex flex-col-reverse items-center gap-[4px] transition-opacity duration-150',
                  isDimmed ? 'opacity-25' : 'opacity-100',
                )}
              >
                {Array.from({ length: col.val }, (_, i) => (
                  <span
                    key={i}
                    className={cn(
                      'size-[4px] rounded-full transition-transform duration-150',
                      col.type === 'light'
                        ? 'bg-zinc-300 dark:bg-zinc-700'
                        : 'bg-zinc-800 dark:bg-zinc-200',
                      isHovered && 'scale-140',
                    )}
                  />
                ))}
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-end text-xs font-medium tabular-nums font-sans">
          <span className="text-foreground">{dataset.labelRight}</span>
        </div>
      </div>
    </Card>
  );
}

export default DotGraphCard;
