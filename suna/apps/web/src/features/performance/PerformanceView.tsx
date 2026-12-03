'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Card } from '@kortix-components/card';
import { Badge } from '@kortix-components/badge';
import { Button } from '@kortix-components/button';
import { Tabs, TabsList, TabsTrigger } from '@kortix-components/tabs';
import { Calendar } from '@kortix-components/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@kortix-components/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@kortix-components/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@kortix-components/table';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@kortix-components/empty';
import { SidebarToggle } from '@kortix/ui/workspace';
import {
  Wallet,
  TrendUp,
  Target,
  ShieldWarning,
  Brain,
  Clock,
  Compass,
  Trophy,
  Gauge,
  Scales,
  ChartBar,
  ChartScatter,
  DownloadSimple,
  Funnel,
  X,
  ArrowsLeftRight,
  CalendarBlank,
  MagnifyingGlass,
  ListBullets,
  ArrowSquareOut,
} from '@phosphor-icons/react';
import StockSymbolIcon from '@/features/markets/StockSymbolIcon';
import { ChartCandlestickIcon } from './ChartCandlestickIcon';
import { DitherDonutChart } from './DitherDonutChart';
import { EmotionWheel, type EmotionSegment } from './EmotionWheel';
import ContributionSkyline from './ContributionSkyline';
import { DailyPerformanceChart } from './DailyPerformanceChart';
import { Vo2MaxCard } from './Vo2MaxCard';
import { WallpaperBackground } from '@/components/ui/wallpaper-background';
import { normalizeInstrumentName } from './symbolNormalize';
import { EquityCurveChart } from './EquityCurveChart';
import { getJournalTrades, getLocalTrades, sortJournalTrades } from '../journal/storage';
import { JournalTrade } from '../journal/types';
import { getIndianTradingSession, syncDhanTradesToJournal } from '../journal/dhanSync';

type RangeKey = 'all' | '30d' | '7d' | 'today';
type AccountFilter = 'all' | 'live' | 'paper';
type SectionTab = 'overview' | 'metrics' | 'breakdowns' | 'trades';

function fmtInr(val: number, showPlus = true): string {
  if (val === 0) return '₹0.00';
  const sign = val > 0 ? (showPlus ? '+' : '') : '-';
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

function parseDurationMinutes(t: JournalTrade): number {
  if (t.duration) {
    const h = t.duration.match(/(\d+)\s*h/i);
    const m = t.duration.match(/(\d+)\s*m/i);
    const s = t.duration.match(/(\d+)\s*s/i);
    const mins = (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0) + (s ? Number(s[1]) / 60 : 0);
    if (mins > 0) return mins;
  }
  if (t.entryDate && t.entryTime && t.exitDate && t.exitTime) {
    const start = new Date(`${t.entryDate}T${t.entryTime}`).getTime();
    const end = new Date(`${t.exitDate}T${t.exitTime}`).getTime();
    if (!Number.isNaN(start) && !Number.isNaN(end) && end >= start) {
      return Math.max(1, (end - start) / 60000);
    }
  }
  return 0;
}

function fmtDuration(mins: number): string {
  if (!mins || mins <= 0) return '—';
  if (mins < 60) return `${Math.round(mins)}m`;
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function computePeriodSummary(list: JournalTrade[], startingBalance: number) {
  const total = list.length;
  const wins = list.filter((t) => (t.pnl || 0) > 0);
  const losses = list.filter((t) => (t.pnl || 0) < 0);
  const netPnl = list.reduce((acc, t) => acc + (t.pnl || 0), 0);
  const grossProfit = wins.reduce((acc, t) => acc + (t.pnl || 0), 0);
  const grossLoss = Math.abs(losses.reduce((acc, t) => acc + (t.pnl || 0), 0));
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;
  const winRate = total > 0 ? (wins.length / total) * 100 : 0;
  const avgR = total > 0 ? list.reduce((acc, t) => acc + (t.returnR ?? 0), 0) / total : 0;
  const netPct = startingBalance > 0 ? (netPnl / startingBalance) * 100 : 0;
  return { total, netPnl, netPct, winRate, profitFactor, avgR };
}

function CircleGauge({ value, label, caption, tone = 'emerald' }: { value: number; label: string; caption: string; tone?: 'emerald' | 'violet' }) {
  const safe = Math.max(0, Math.min(100, value));
  const color = tone === 'violet' ? '#7c3aed' : '#10b981';
  return (
    <div className="relative size-24 shrink-0 rounded-full p-[6px]" style={{ background: `conic-gradient(${color} ${safe * 3.6}deg, color-mix(in srgb, ${color} 12%, transparent) 0deg)` }}>
      <div className="flex size-full flex-col items-center justify-center rounded-full bg-card">
        <span className="text-lg font-semibold tabular-nums text-foreground">{label}</span>
        <span className="text-[10px] text-muted-foreground">{caption}</span>
      </div>
    </div>
  );
}

function GuardrailDonut({ items, total }: { items: { label: string; count: number; color: string }[]; total: number }) {
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="relative size-40 shrink-0">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="currentColor" strokeOpacity=".08" strokeWidth="12" />
        {items.filter((item) => item.count > 0).map((item) => {
          const length = total > 0 ? (item.count / total) * circumference : 0;
          const circle = <circle key={item.label} cx="60" cy="60" r={radius} fill="none" stroke={item.color} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${Math.max(0, length - 3)} ${circumference}`} strokeDashoffset={-offset} className="transition-all duration-700" />;
          offset += length;
          return circle;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold tabular-nums">{total}</span>
        <span className="text-[10px] text-muted-foreground">Total</span>
      </div>
    </div>
  );
}

export default function PerformanceView({ projectId }: { projectId: string }) {
  const [trades, setTrades] = useState<JournalTrade[]>(() => {
    const local = getLocalTrades();
    return local.length > 0 ? sortJournalTrades(local) : [];
  });
  const [range, setRange] = useState<RangeKey>('all');
  const sectionTab: SectionTab = 'overview';
  const [strategyFilter, setStrategyFilter] = useState<string>('ALL');
  const [symbolFilter, setSymbolFilter] = useState<string>('ALL');
  const [accountFilter, setAccountFilter] = useState<AccountFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [showCompare, setShowCompare] = useState<boolean>(false);
  const [targetGoal, setTargetGoal] = useState<number>(125000);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(trades.length === 0);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        try {
          const rawGoal = localStorage.getItem('kortix_trading_goal_v1');
          if (rawGoal) {
            const parsed = JSON.parse(rawGoal);
            if (Number(parsed?.targetAmount) > 0 && mounted) {
              setTargetGoal(Number(parsed.targetAmount));
            }
          }
        } catch {}

        const [loaded, goalData, ordersData] = await Promise.all([
          getJournalTrades(projectId),
          fetch('/api/journal/supabase')
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          fetch('/api/dhan?action=orders', { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);
        if (!mounted) return;
        if (Array.isArray(loaded) && loaded.length > 0) {
          setTrades(sortJournalTrades(loaded));
        }
        const remoteTarget = Number(goalData?.snapshot?.summary?.tradingGoal?.targetAmount);
        if (remoteTarget > 0) {
          setTargetGoal(remoteTarget);
        }
        if (Array.isArray(ordersData?.data)) setOrders(ordersData.data);

        // Sync latest Dhan executions into the journal store so Performance never stays empty after connecting Dhan
        const synced = await syncDhanTradesToJournal(projectId, true);
        if (mounted && Array.isArray(synced.trades) && synced.trades.length > 0) {
          const fresh = getLocalTrades();
          setTrades(sortJournalTrades(fresh.length > 0 ? fresh : synced.trades));
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();

    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<JournalTrade[]>).detail;
      const fresh = Array.isArray(detail) && detail.length > 0 ? detail : getLocalTrades();
      if (fresh.length > 0) setTrades(sortJournalTrades(fresh));
    };
    const onDhanTokenUpdated = (e: Event) => {
      const detail = e instanceof CustomEvent ? e.detail : undefined;
      if (detail && detail.connected === false) return;
      void syncDhanTradesToJournal(projectId, true).then((res) => {
        if (mounted && res?.trades?.length) {
          const fresh = getLocalTrades();
          setTrades(sortJournalTrades(fresh.length > 0 ? fresh : res.trades));
        }
      });
    };
    window.addEventListener('trading-journal-updated', onUpdated);
    window.addEventListener('dhan-records-updated', onUpdated);
    window.addEventListener('dhan-token-updated', onDhanTokenUpdated);
    return () => {
      mounted = false;
      window.removeEventListener('trading-journal-updated', onUpdated);
      window.removeEventListener('dhan-records-updated', onUpdated);
      window.removeEventListener('dhan-token-updated', onDhanTokenUpdated);
    };
  }, [projectId]);

  const filterOptions = useMemo(() => {
    const strategies = Array.from(
      new Set(trades.map((t) => (t.planName || '').trim()).filter(Boolean)),
    ).sort();
    const symbols = Array.from(
      new Set(trades.map((t) => normalizeInstrumentName(t.instrument)).filter((s) => s && s !== 'UNKNOWN')),
    ).sort();
    return { strategies, symbols };
  }, [trades]);

  const filteredTrades = useMemo(() => {
    const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const selectedDateStr = selectedDate
      ? selectedDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
      : null;
    const q = searchQuery.trim().toLowerCase();
    const nowMs = Date.now();
    const days = range === 'today' ? 0 : range === '7d' ? 7 : 30;

    return trades.filter((t) => {
      if (selectedDateStr) {
        if (t.entryDate !== selectedDateStr) return false;
      } else if (range !== 'all') {
        if (!t.entryDate) return false;
        if (range === 'today') {
          if (t.entryDate !== todayStr) return false;
        } else {
          const tMs = new Date(t.entryDate).getTime();
          if (Number.isNaN(tMs) || nowMs - tMs > days * 86_400_000) return false;
        }
      }
      if (q) {
        const matchSym = (t.instrument || '').toLowerCase().includes(q);
        const matchStrat = (t.planName || '').toLowerCase().includes(q);
        const matchSess = (t.session || '').toLowerCase().includes(q);
        if (!matchSym && !matchStrat && !matchSess) return false;
      }
      if (strategyFilter !== 'ALL' && (t.planName || '').trim() !== strategyFilter) {
        return false;
      }
      if (symbolFilter !== 'ALL' && normalizeInstrumentName(t.instrument) !== symbolFilter) {
        return false;
      }
      if (accountFilter === 'live' && t.source !== 'auto' && !t.id.startsWith('dhan_')) {
        return false;
      }
      if (accountFilter === 'paper' && (t.source === 'auto' || t.id.startsWith('dhan_'))) {
        return false;
      }
      return true;
    });
  }, [trades, range, strategyFilter, symbolFilter, accountFilter, selectedDate, searchQuery]);

  const startingBalance = targetGoal > 0 ? targetGoal : 125000;

  const analytics = useMemo(() => {
    const chronological = [...filteredTrades].sort((a, b) => {
      const da = `${a.entryDate || ''} ${a.entryTime || ''}`;
      const db = `${b.entryDate || ''} ${b.entryTime || ''}`;
      return da.localeCompare(db);
    });

    const total = chronological.length;
    const wins = chronological.filter((t) => (t.pnl || 0) > 0);
    const losses = chronological.filter((t) => (t.pnl || 0) < 0);
    const netPnl = chronological.reduce((acc, t) => acc + (t.pnl || 0), 0);
    const netR = chronological.reduce((acc, t) => acc + (t.returnR ?? 0), 0);
    const netPct = startingBalance > 0 ? (netPnl / startingBalance) * 100 : 0;
    const grossProfit = wins.reduce((acc, t) => acc + (t.pnl || 0), 0);
    const grossLoss = Math.abs(losses.reduce((acc, t) => acc + (t.pnl || 0), 0));
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;
    const winRate = total > 0 ? (wins.length / total) * 100 : 0;
    const avgWin = wins.length > 0 ? grossProfit / wins.length : 0;
    const avgLoss = losses.length > 0 ? -grossLoss / losses.length : 0;
    const avgWinR =
      wins.length > 0 ? wins.reduce((acc, t) => acc + (t.returnR ?? 0), 0) / wins.length : 0;
    const avgLossR =
      losses.length > 0 ? losses.reduce((acc, t) => acc + (t.returnR ?? 0), 0) / losses.length : 0;
    const payoffRatio = avgLoss !== 0 ? Math.abs(avgWin / avgLoss) : avgWin > 0 ? Infinity : 0;
    const expectancy = total > 0 ? netPnl / total : 0;
    const avgR = total > 0 ? netR / total : 0;
    const avgRiskPerTrade =
      total > 0
        ? chronological.reduce((acc, t) => acc + Math.abs(t.riskR ?? 0), 0) / total
        : 0;
    const totalFees = chronological.reduce(
      (acc, t) => acc + (t.commission || 0) + (t.swap || 0),
      0,
    );

    const ruleBreakTrades = chronological.filter(
      (t) => !t.followedPlan || (Array.isArray(t.mistakes) && t.mistakes.length > 0),
    );
    const ruleBreaks = ruleBreakTrades.length;
    const followedCount = chronological.filter((t) => t.followedPlan !== false).length;
    const planFollowRate = total > 0 ? Math.round((followedCount / total) * 100) : 100;

    // Guardrail violations breakdown
    const violationMap = new Map<string, number>();
    for (const t of chronological) {
      if (Array.isArray(t.mistakes) && t.mistakes.length > 0) {
        for (const m of t.mistakes) {
          const label = String(m || '').trim();
          if (label) violationMap.set(label, (violationMap.get(label) || 0) + 1);
        }
      } else if (t.followedPlan === false) {
        violationMap.set('Plan rule deviation', (violationMap.get('Plan rule deviation') || 0) + 1);
      }
    }
    const violations = Array.from(violationMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
    const totalViolations = violations.reduce((acc, v) => acc + v.count, 0);

    // Weekly comparison (last 7d vs prior 7d)
    const nowMs = Date.now();
    const thisWeek = chronological.filter((t) => {
      if (!t.entryDate) return false;
      const ms = new Date(t.entryDate).getTime();
      return !Number.isNaN(ms) && nowMs - ms <= 7 * 86_400_000;
    });
    const prevWeek = chronological.filter((t) => {
      if (!t.entryDate) return false;
      const ms = new Date(t.entryDate).getTime();
      return !Number.isNaN(ms) && nowMs - ms > 7 * 86_400_000 && nowMs - ms <= 14 * 86_400_000;
    });
    const thisWeekPnl = thisWeek.reduce((a, t) => a + (t.pnl || 0), 0);
    const prevWeekPnl = prevWeek.reduce((a, t) => a + (t.pnl || 0), 0);
    const deltaWeekPnl = thisWeekPnl - prevWeekPnl;
    const deltaWeekR =
      thisWeek.reduce((a, t) => a + (t.returnR ?? 0), 0) -
      prevWeek.reduce((a, t) => a + (t.returnR ?? 0), 0);
    const deltaWeekTrades = thisWeek.length - prevWeek.length;

    const durations = chronological.map(parseDurationMinutes).filter((d) => d > 0);
    const avgDurationMins =
      durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;

    // Equity curve, Max Drawdown depth & duration, Sharpe / Sortino / Calmar
    let equity = 0;
    let peak = 0;
    let maxDrawdown = 0;
    let eqR = 0;
    let peakR = 0;
    let maxDrawdownR = 0;
    let ddDurationTrades = 0;
    let maxDdDurationTrades = 0;
    let curWinStreak = 0;
    let curLossStreak = 0;
    let bestWinStreak = 0;
    let worstLossStreak = 0;

    const curve = chronological.map((t, idx) => {
      const pnl = t.pnl || 0;
      const rVal = t.returnR ?? 0;
      equity += pnl;
      eqR += rVal;
      if (eqR > peakR) peakR = eqR;
      const ddR = peakR - eqR;
      if (ddR > maxDrawdownR) maxDrawdownR = ddR;

      if (equity >= peak) {
        peak = equity;
        ddDurationTrades = 0;
      } else {
        ddDurationTrades += 1;
        if (ddDurationTrades > maxDdDurationTrades) maxDdDurationTrades = ddDurationTrades;
      }
      const dd = peak - equity;
      if (dd > maxDrawdown) maxDrawdown = dd;

      if (pnl > 0) {
        curWinStreak += 1;
        curLossStreak = 0;
        if (curWinStreak > bestWinStreak) bestWinStreak = curWinStreak;
      } else if (pnl < 0) {
        curLossStreak += 1;
        curWinStreak = 0;
        if (curLossStreak > worstLossStreak) worstLossStreak = curLossStreak;
      }

      return {
        idx,
        label: `${t.entryDate || ''} · ${t.instrument}`,
        equity,
        drawdown: -dd,
        pnl,
      };
    });

    const maxDrawdownPct = startingBalance > 0 ? (maxDrawdown / startingBalance) * 100 : 0;
    const returnToDrawdown = maxDrawdown > 0 ? netPnl / maxDrawdown : netPnl > 0 ? 1 : 0;

    // Sharpe & Sortino (per-trade returns normalized by startingBalance)
    const returns = chronological.map((t) => (t.pnl || 0) / startingBalance);
    const meanRet = returns.length > 0 ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
    const variance =
      returns.length > 1
        ? returns.reduce((acc, r) => acc + (r - meanRet) ** 2, 0) / (returns.length - 1)
        : 0;
    const stdDev = Math.sqrt(variance);
    const downsideVar =
      returns.length > 1
        ? returns.reduce((acc, r) => acc + (r < 0 ? r ** 2 : 0), 0) / returns.length
        : 0;
    const downsideDev = Math.sqrt(downsideVar);
    const sharpe = stdDev > 0 ? (meanRet / stdDev) * Math.sqrt(returns.length) : 0;
    const sortino = downsideDev > 0 ? (meanRet / downsideDev) * Math.sqrt(returns.length) : 0;
    const calmar = maxDrawdownPct > 0 ? netPct / maxDrawdownPct : 0;

    // Exposure (% of active trading days in span)
    const uniqueActiveDays = new Set(chronological.map((t) => t.entryDate).filter(Boolean)).size;
    let spanDays = uniqueActiveDays;
    if (chronological.length >= 2 && chronological[0].entryDate && chronological[chronological.length - 1].entryDate) {
      const firstMs = new Date(chronological[0].entryDate).getTime();
      const lastMs = new Date(chronological[chronological.length - 1].entryDate).getTime();
      if (!Number.isNaN(firstMs) && !Number.isNaN(lastMs)) {
        spanDays = Math.max(1, Math.round((lastMs - firstMs) / 86_400_000) + 1);
      }
    }
    const exposurePct = spanDays > 0 ? Math.min(100, (uniqueActiveDays / spanDays) * 100) : 0;

    const bestTrade = total > 0 ? Math.max(...chronological.map((t) => t.pnl || 0)) : 0;
    const worstTrade = total > 0 ? Math.min(...chronological.map((t) => t.pnl || 0)) : 0;

    // Session breakdown
    const sessionMap = new Map<string, { name: string; count: number; wins: number; pnl: number; totalR: number }>();
    for (const t of chronological) {
      const name = t.session || getIndianTradingSession(t.entryTime || '');
      const cur = sessionMap.get(name) || { name, count: 0, wins: 0, pnl: 0, totalR: 0 };
      cur.count += 1;
      if ((t.pnl || 0) > 0) cur.wins += 1;
      cur.pnl += t.pnl || 0;
      cur.totalR += t.returnR ?? 0;
      sessionMap.set(name, cur);
    }
    const sessions = Array.from(sessionMap.values()).sort((a, b) => b.pnl - a.pnl);

    // Day of week breakdown
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dowMap = new Map<string, { day: string; count: number; wins: number; pnl: number }>();
    for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']) {
      dowMap.set(d, { day: d, count: 0, wins: 0, pnl: 0 });
    }
    for (const t of chronological) {
      if (!t.entryDate) continue;
      const idx = new Date(`${t.entryDate}T00:00:00Z`).getUTCDay();
      const label = dayNames[idx] || 'Mon';
      const cur = dowMap.get(label) || { day: label, count: 0, wins: 0, pnl: 0 };
      cur.count += 1;
      if ((t.pnl || 0) > 0) cur.wins += 1;
      cur.pnl += t.pnl || 0;
      dowMap.set(label, cur);
    }
    const dayOfWeek = Array.from(dowMap.values());

    // Strategy cumulative P&L
    const stratMap = new Map<string, { name: string; count: number; wins: number; pnl: number }>();
    for (const t of chronological) {
      const name = (t.planName || 'Unassigned').trim() || 'Unassigned';
      const cur = stratMap.get(name) || { name, count: 0, wins: 0, pnl: 0 };
      cur.count += 1;
      if ((t.pnl || 0) > 0) cur.wins += 1;
      cur.pnl += t.pnl || 0;
      stratMap.set(name, cur);
    }
    const strategies = Array.from(stratMap.values()).sort((a, b) => b.pnl - a.pnl);

    // P&L distribution histogram (5 buckets)
    const histBuckets = [
      { label: '< -₹1k', count: chronological.filter((t) => (t.pnl || 0) < -1000).length },
      { label: '-₹1k..0', count: chronological.filter((t) => (t.pnl || 0) >= -1000 && (t.pnl || 0) < 0).length },
      { label: '₹0', count: chronological.filter((t) => (t.pnl || 0) === 0).length },
      { label: '0..₹1k', count: chronological.filter((t) => (t.pnl || 0) > 0 && (t.pnl || 0) <= 1000).length },
      { label: '> ₹1k', count: chronological.filter((t) => (t.pnl || 0) > 1000).length },
    ];
    const histMax = Math.max(1, ...histBuckets.map((b) => b.count));

    // Scatter points (duration mins vs P&L)
    const scatterPoints = chronological.map((t, i) => ({
      id: t.id,
      symbol: t.instrument,
      mins: parseDurationMinutes(t) || (i % 5 + 1) * 5,
      pnl: t.pnl || 0,
    }));

    // Direction breakdown
    const longs = chronological.filter((t) => t.direction === 'Buy');
    const shorts = chronological.filter((t) => t.direction === 'Sell');
    const longPnl = longs.reduce((acc, t) => acc + (t.pnl || 0), 0);
    const shortPnl = shorts.reduce((acc, t) => acc + (t.pnl || 0), 0);
    const longWinRate = longs.length > 0 ? (longs.filter((t) => t.pnl > 0).length / longs.length) * 100 : 0;
    const shortWinRate = shorts.length > 0 ? (shorts.filter((t) => t.pnl > 0).length / shorts.length) * 100 : 0;

    // Symbol leaderboard
    const symMap = new Map<
      string,
      { symbol: string; count: number; wins: number; pnl: number; totalR: number; best: number }
    >();
    for (const t of chronological) {
      const sym = normalizeInstrumentName(t.instrument);
      const cur = symMap.get(sym) || { symbol: sym, count: 0, wins: 0, pnl: 0, totalR: 0, best: -Infinity };
      cur.count += 1;
      if ((t.pnl || 0) > 0) cur.wins += 1;
      cur.pnl += t.pnl || 0;
      cur.totalR += t.returnR ?? 0;
      if ((t.pnl || 0) > cur.best) cur.best = t.pnl || 0;
      symMap.set(sym, cur);
    }
    const symbols = Array.from(symMap.values()).sort((a, b) => b.pnl - a.pnl);

    const peakVal = Math.max(0, ...curve.map((c) => c.equity));
    const troughVal = Math.min(0, ...curve.map((c) => c.equity));

    return {
      total,
      winsCount: wins.length,
      lossesCount: losses.length,
      netPnl,
      grossProfit,
      netR,
      netPct,
      profitFactor,
      winRate,
      avgWin,
      avgLoss,
      avgWinR,
      avgLossR,
      payoffRatio,
      expectancy,
      avgR,
      avgRiskPerTrade,
      avgDurationMins,
      maxDrawdown,
      maxDrawdownR,
      maxDrawdownPct,
      maxDdDurationTrades,
      returnToDrawdown,
      ruleBreaks,
      planFollowRate,
      violations,
      totalViolations,
      deltaWeekPnl,
      deltaWeekR,
      deltaWeekTrades,
      sharpe,
      sortino,
      calmar,
      exposurePct,
      totalFees,
      bestTrade,
      worstTrade,
      bestWinStreak,
      worstLossStreak,
      curve,
      peakVal,
      troughVal,
      sessions,
      dayOfWeek,
      strategies,
      histBuckets,
      histMax,
      scatterPoints,
      longsCount: longs.length,
      shortsCount: shorts.length,
      longPnl,
      shortPnl,
      longWinRate,
      shortWinRate,
      symbols,
    };
  }, [filteredTrades, startingBalance]);

  const comparePeriods = useMemo(() => {
    const nowMs = Date.now();
    const cur30 = trades.filter((t) => {
      if (!t.entryDate) return false;
      const ms = new Date(t.entryDate).getTime();
      return !Number.isNaN(ms) && nowMs - ms <= 30 * 86_400_000;
    });
    const prev30 = trades.filter((t) => {
      if (!t.entryDate) return false;
      const ms = new Date(t.entryDate).getTime();
      return !Number.isNaN(ms) && nowMs - ms > 30 * 86_400_000 && nowMs - ms <= 60 * 86_400_000;
    });
    return {
      current: computePeriodSummary(cur30, startingBalance),
      previous: computePeriodSummary(prev30, startingBalance),
    };
  }, [trades, startingBalance]);

  const emotionSegments = useMemo<EmotionSegment[]>(() => {
    const buckets: { id: string; label: string; match: (t: JournalTrade) => boolean }[] = [
      { id: 'disciplined', label: 'Disciplined', match: (t) => t.followedPlan },
      { id: 'focused', label: 'Focused', match: (t) => /focus|calm|plan/i.test(`${t.entryEmotion || ''} ${t.exitEmotion || ''}`) },
      { id: 'confident', label: 'Confident', match: (t) => /confiden|strong|convic/i.test(`${t.entryEmotion || ''} ${t.exitEmotion || ''}`) },
      { id: 'patient', label: 'Patient', match: (t) => /patien|wait/i.test(`${t.entryEmotion || ''} ${t.exitEmotion || ''}`) },
      { id: 'fomo', label: 'FOMO', match: (t) => /fomo|chase|rush/i.test(`${t.entryEmotion || ''} ${t.exitEmotion || ''} ${(t.mistakes || []).join(' ')}`) },
      { id: 'fear', label: 'Fear', match: (t) => /fear|anxi|scared|panic/i.test(`${t.entryEmotion || ''} ${t.exitEmotion || ''} ${(t.mistakes || []).join(' ')}`) },
      { id: 'anger', label: 'Revenge', match: (t) => /anger|revenge|frustrat|tilt/i.test(`${t.entryEmotion || ''} ${t.exitEmotion || ''} ${(t.mistakes || []).join(' ')}`) },
      { id: 'hesitation', label: 'Hesitation', match: (t) => /hesitat|doubt|early/i.test(`${t.entryEmotion || ''} ${t.exitEmotion || ''} ${(t.mistakes || []).join(' ')}`) },
    ];
    const counts = buckets.map((b) => ({
      id: b.id,
      label: b.label,
      value: filteredTrades.filter(b.match).length,
    }));
    const maxVal = Math.max(4, ...counts.map((c) => c.value));
    return counts.map((c) => ({ ...c, maxValue: maxVal }));
  }, [filteredTrades]);

  const contributionDays = useMemo<{ date: string; count: number }[]>(() => {
    const map = new Map<string, number>();
    for (const t of trades) {
      if (!t.entryDate) continue;
      const d = t.entryDate.slice(0, 10);
      map.set(d, (map.get(d) || 0) + 1);
    }
    return Array.from(map.entries()).map(([date, count]) => ({ date, count }));
  }, [trades]);

  const dailyPerformance = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const trade of filteredTrades) {
      const day = trade.entryDate || 'Unknown';
      byDay.set(day, (byDay.get(day) || 0) + (trade.pnl || 0));
    }
    let running = 0;
    return Array.from(byDay.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([date, pnl]) => {
      running += pnl;
      return { date, pnl, equity: running };
    });
  }, [filteredTrades]);

  const ruleBreaks = filteredTrades.filter((trade) => trade.followedPlan === false || (trade.mistakes || []).length > 0).length;
  const planFollowRate = filteredTrades.length > 0
    ? (filteredTrades.filter((trade) => trade.followedPlan !== false).length / filteredTrades.length) * 100
    : 0;
  const guardrailItems = [
    { label: 'Rule breaks', count: ruleBreaks, color: '#8b5cf6' },
    { label: 'Losses', count: analytics.lossesCount, color: '#f43f5e' },
    { label: 'Stop/target issues', count: filteredTrades.filter((trade) => (trade.mistakes || []).some((m) => /stop|target|exit/i.test(m))).length, color: '#f59e0b' },
    { label: 'Plan followed', count: filteredTrades.filter((trade) => trade.followedPlan !== false).length, color: '#10b981' },
  ];
  const weekComparison = useMemo(() => {
    const now = Date.now();
    const thisWeek = trades.filter((trade) => trade.entryDate && now - new Date(trade.entryDate).getTime() <= 7 * 86_400_000);
    const previousWeek = trades.filter((trade) => {
      if (!trade.entryDate) return false;
      const age = now - new Date(trade.entryDate).getTime();
      return age > 7 * 86_400_000 && age <= 14 * 86_400_000;
    });
    const sum = (items: JournalTrade[]) => items.reduce((total, trade) => total + (trade.pnl || 0), 0);
    return { pnlDelta: sum(thisWeek) - sum(previousWeek), countDelta: thisWeek.length - previousWeek.length };
  }, [trades]);

  const handleExportCsv = () => {
    const headers = [
      'Entry Date',
      'Entry Time',
      'Exit Date',
      'Exit Time',
      'Instrument',
      'Direction',
      'Size',
      'Entry Price',
      'Exit Price',
      'Net PnL',
      'Return R',
      'Fees',
      'Strategy',
      'Session',
      'Account',
    ];
    const rows = filteredTrades.map((t) => [
      t.entryDate || '',
      t.entryTime || '',
      t.exitDate || '',
      t.exitTime || '',
      t.instrument || '',
      t.direction || '',
      String(t.lots ?? 0),
      String(t.entryPrice ?? 0),
      String(t.exitPrice ?? 0),
      String(t.pnl ?? 0),
      String(t.returnR ?? ''),
      String((t.commission || 0) + (t.swap || 0)),
      (t.planName || '').replace(/,/g, ' '),
      (t.session || '').replace(/,/g, ' '),
      t.source === 'auto' || t.id.startsWith('dhan_') ? 'Live (Dhan)' : 'Paper/Manual',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `performance-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportDoc = () => {
    const html = `<html><head><meta charset="utf-8"><title>Performance Report</title></head><body style="font-family:Inter,Arial,sans-serif;padding:24px;">
      <h1>Trading Performance Report</h1>
      <p><strong>Trades:</strong> ${analytics.total} | <strong>Win Rate:</strong> ${analytics.winRate.toFixed(1)}% | <strong>Net P&amp;L:</strong> ${fmtInr(analytics.netPnl)} | <strong>Profit Factor:</strong> ${analytics.profitFactor === Infinity ? '∞' : analytics.profitFactor.toFixed(2)} | <strong>Max Drawdown:</strong> -${fmtInr(analytics.maxDrawdown, false)}</p>
      <table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;width:100%;font-size:12px;">
        <thead><tr><th>Date</th><th>Symbol</th><th>Side</th><th>Size</th><th>Entry</th><th>Exit</th><th>Net P&amp;L</th><th>Strategy</th></tr></thead>
        <tbody>${filteredTrades.map((t) => `<tr><td>${t.entryDate} ${t.entryTime}</td><td>${t.instrument}</td><td>${t.direction}</td><td>${t.lots}</td><td>${t.entryPrice}</td><td>${t.exitPrice}</td><td>${fmtInr(t.pnl)}</td><td>${t.planName || '—'}</td></tr>`).join('')}</tbody>
      </table></body></html>`;
    const blob = new Blob([html], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `performance-report-${new Date().toISOString().slice(0, 10)}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeFilterCount =
    (range !== 'all' ? 1 : 0) +
    (strategyFilter !== 'ALL' ? 1 : 0) +
    (symbolFilter !== 'ALL' ? 1 : 0) +
    (accountFilter !== 'all' ? 1 : 0) +
    (showCompare ? 1 : 0);

  return (
    <div className="w-full h-full flex-1 p-3 sm:p-6 lg:p-8 flex flex-col gap-4 sm:gap-6 overflow-y-auto bg-background text-foreground font-sans [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
      {/* 1. Clean Header */}
      <div className="flex items-center justify-between gap-3 pb-2 border-b border-border/40 font-sans">
        <div className="flex items-center gap-2">
          <div className="sm:hidden">
            <SidebarToggle className="-ml-2" />
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground font-sans">
            Performance
          </h1>
        </div>
      </div>

      {/* 2. Top Summary KPI Cards (Orders menu style with WallpaperBackground) */}
      <div className="relative p-3.5 sm:p-4 rounded-2xl border border-border/70 overflow-hidden shadow-2xs font-sans">
        <div className="absolute inset-0 pointer-events-none opacity-85 overflow-hidden">
          <WallpaperBackground />
        </div>
        <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 font-sans">
          {[
            {
              label: 'Win Rate',
              value: `${analytics.winRate.toFixed(1)}%`,
              icon: Trophy,
              tone: analytics.winRate >= 50 ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground',
            },
            {
              label: 'Trades',
              value: String(analytics.total),
              icon: ChartBar,
              tone: 'text-foreground',
            },
            {
              label: 'Average R:R',
              value: analytics.payoffRatio === Infinity ? '∞' : `1 : ${analytics.payoffRatio.toFixed(2)}`,
              icon: Scales,
              tone: analytics.payoffRatio >= 1.5 ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground',
            },
            {
              label: 'Net P&L',
              value: fmtCompactInr(analytics.netPnl),
              icon: Wallet,
              tone: analytics.netPnl >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className="rounded-xl border border-border/70 bg-card/85 backdrop-blur-md p-3 sm:p-4 shadow-2xs transition-all hover:border-border flex flex-col justify-between font-sans"
              >
                <div className="flex items-center gap-2 text-muted-foreground">
                  <span className="size-6 rounded-full bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                    <Icon className="size-3.5 text-muted-foreground" />
                  </span>
                  <span className="text-xs font-medium text-muted-foreground font-sans">{kpi.label}</span>
                </div>
                <div className="mt-2.5 sm:mt-3">
                  <div className={`text-xl sm:text-2xl font-normal tracking-tight tabular-nums font-sans ${kpi.tone}`}>
                    {kpi.value}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {!loading && analytics.total === 0 ? (
        <Card className="bg-card border-border/70 rounded-2xl p-10 shadow-2xs">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ChartCandlestickIcon size={22} />
              </EmptyMedia>
              <EmptyTitle>No trades match these filters</EmptyTitle>
              <EmptyDescription>
                Adjust your date, strategy, symbol, or account filter, or log a trade in your Journal.
              </EmptyDescription>
            </EmptyHeader>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setRange('all');
                setStrategyFilter('ALL');
                setSymbolFilter('ALL');
                setAccountFilter('all');
              }}
            >
              Reset Filters
            </Button>
          </Empty>
        </Card>
      ) : (
        <>
          {/* Optional Side-by-Side Period Comparison */}
          {false && showCompare && (
            <Card className="bg-card border-border/70 rounded-2xl p-5 shadow-2xs flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="size-7 rounded-full bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                    <ArrowsLeftRight className="size-4" />
                  </span>
                  <h2 className="text-sm font-semibold text-foreground tracking-tight">
                    Period Comparison (Last 30D vs Prior 30D)
                  </h2>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { title: 'Current 30 Days', data: comparePeriods.current },
                  { title: 'Previous 30 Days (31–60D)', data: comparePeriods.previous },
                ].map((col) => (
                  <div
                    key={col.title}
                    className="rounded-xl border border-border/60 bg-muted/20 p-4 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">{col.title}</span>
                      <Badge variant="secondary" className="text-[10px] font-sans">
                        {col.data.total}T
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                      <div>
                        <div className="text-[11px] text-muted-foreground">Net P&amp;L</div>
                        <div className="font-sans font-semibold tabular-nums text-foreground">
                          {fmtCompactInr(col.data.netPnl)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-muted-foreground">Win Rate</div>
                        <div className="font-sans font-semibold tabular-nums text-foreground">
                          {col.data.winRate.toFixed(1)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-muted-foreground">Profit Factor</div>
                        <div className="font-sans font-semibold tabular-nums text-foreground">
                          {col.data.profitFactor === Infinity ? '∞' : col.data.profitFactor.toFixed(2)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Filters remain available without secondary performance tabs. */}
          <div className="flex flex-wrap items-center justify-end gap-3 border-b border-border/60 pb-1">
            <div className="flex flex-wrap items-center gap-2 pb-1">
              {selectedDate && (
                <Badge variant="secondary" className="text-[11px] font-sans gap-1 rounded-lg px-2 py-0.5">
                  <span>{selectedDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
                  <button type="button" onClick={() => setSelectedDate(undefined)} className="hover:text-foreground cursor-pointer">
                    <X className="size-3" />
                  </button>
                </Badge>
              )}
              {range !== 'all' && (
                <Badge variant="secondary" className="text-[11px] font-sans gap-1 rounded-lg px-2 py-0.5">
                  <span>{range.toUpperCase()}</span>
                  <button type="button" onClick={() => setRange('all')} className="hover:text-foreground cursor-pointer">
                    <X className="size-3" />
                  </button>
                </Badge>
              )}
              {strategyFilter !== 'ALL' && (
                <Badge variant="secondary" className="text-[11px] font-sans gap-1 rounded-lg px-2 py-0.5">
                  <span>{strategyFilter}</span>
                  <button type="button" onClick={() => setStrategyFilter('ALL')} className="hover:text-foreground cursor-pointer">
                    <X className="size-3" />
                  </button>
                </Badge>
              )}
              {symbolFilter !== 'ALL' && (
                <Badge variant="secondary" className="text-[11px] font-sans gap-1 rounded-lg px-2 py-0.5">
                  <span>{symbolFilter}</span>
                  <button type="button" onClick={() => setSymbolFilter('ALL')} className="hover:text-foreground cursor-pointer">
                    <X className="size-3" />
                  </button>
                </Badge>
              )}
              {accountFilter !== 'all' && (
                <Badge variant="secondary" className="text-[11px] font-sans gap-1 rounded-lg px-2 py-0.5">
                  <span>{accountFilter === 'live' ? 'Live (Dhan)' : 'Paper'}</span>
                  <button type="button" onClick={() => setAccountFilter('all')} className="hover:text-foreground cursor-pointer">
                    <X className="size-3" />
                  </button>
                </Badge>
              )}
              {false && showCompare && (
                <Badge variant="secondary" className="text-[11px] font-sans gap-1 rounded-lg px-2 py-0.5">
                  <span>Compare</span>
                  <button type="button" onClick={() => setShowCompare(false)} className="hover:text-foreground cursor-pointer">
                    <X className="size-3" />
                  </button>
                </Badge>
              )}

              <Popover>
                <PopoverTrigger asChild>
                  <Button variant={selectedDate ? 'default' : 'outline'} size="sm" className="h-8 rounded-xl text-xs gap-1.5">
                    <CalendarBlank className="size-3.5" />
                    <span>
                      {selectedDate
                        ? selectedDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
                        : 'Date'}
                    </span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-auto p-2 rounded-2xl border border-border/80 bg-popover shadow-xl">
                  <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={setSelectedDate}
                  />
                  {selectedDate && (
                    <div className="pt-2 border-t border-border/60 flex justify-end px-1">
                      <Button variant="ghost" size="sm" onClick={() => setSelectedDate(undefined)} className="h-7 text-xs">
                        Clear Date
                      </Button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>

              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 rounded-xl text-xs gap-1.5">
                    <Funnel className="size-3.5" />
                    <span>Filter</span>
                    {activeFilterCount > 0 && (
                      <Badge variant="secondary" className="text-[10px] font-sans tabular-nums px-1.5 py-0 rounded-md ml-0.5">
                        {activeFilterCount}
                      </Badge>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-72 p-4 rounded-2xl border border-border/80 bg-popover shadow-xl flex flex-col gap-3 font-sans">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">Filter Performance</span>
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setRange('all');
                          setStrategyFilter('ALL');
                          setSymbolFilter('ALL');
                          setAccountFilter('all');
                          setShowCompare(false);
                        }}
                        className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        Reset all
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground">Date Range</span>
                    <Tabs value={range} onValueChange={(v) => setRange(v as RangeKey)}>
                      <TabsList className="w-full">
                        <TabsTrigger value="all" size="xs" className="flex-1">All</TabsTrigger>
                        <TabsTrigger value="30d" size="xs" className="flex-1">30D</TabsTrigger>
                        <TabsTrigger value="7d" size="xs" className="flex-1">7D</TabsTrigger>
                        <TabsTrigger value="today" size="xs" className="flex-1">Today</TabsTrigger>
                      </TabsList>
                    </Tabs>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground">Strategy</span>
                    <Select value={strategyFilter} onValueChange={(v) => setStrategyFilter(v ?? 'ALL')}>
                      <SelectTrigger className="h-8 text-xs rounded-xl">
                        <SelectValue placeholder="All Strategies" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All Strategies</SelectItem>
                        {filterOptions.strategies.map((s) => (
                          <SelectItem key={s} value={s}>{s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground">Symbol</span>
                    <Select value={symbolFilter} onValueChange={(v) => setSymbolFilter(v ?? 'ALL')}>
                      <SelectTrigger className="h-8 text-xs rounded-xl">
                        <SelectValue placeholder="All Symbols" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All Symbols</SelectItem>
                        {filterOptions.symbols.map((s) => (
                          <SelectItem key={s} value={s}>{s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground">Account</span>
                    <Select value={accountFilter} onValueChange={(v) => setAccountFilter((v as AccountFilter) ?? 'all')}>
                      <SelectTrigger className="h-8 text-xs rounded-xl">
                        <SelectValue placeholder="All Accounts" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Accounts</SelectItem>
                        <SelectItem value="live">Live (Dhan)</SelectItem>
                        <SelectItem value="paper">Paper / Manual</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {false && <Button
                    variant={showCompare ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setShowCompare((v) => !v)}
                    className="h-8 rounded-xl text-xs gap-1.5 w-full justify-center mt-1"
                  >
                    <ArrowsLeftRight className="size-3.5" />
                    <span>Compare 30D vs Prior 30D</span>
                  </Button>}
                </PopoverContent>
              </Popover>

              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 rounded-xl text-xs gap-1.5">
                    <DownloadSimple className="size-3.5" />
                    <span>Download</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-44 p-1.5 rounded-xl border border-border/80 bg-popover shadow-xl flex flex-col gap-0.5 font-sans">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-lg hover:bg-muted/60 text-foreground cursor-pointer transition-colors w-full text-left"
                  >
                    <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none">
                      <path d="M5 2h9l5 5v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" fill="#E5483F" />
                      <path d="M14 2v5h5" fill="#B82B23" />
                      <text x="12" y="16" textAnchor="middle" fill="#FFFFFF" fontSize="6.5" fontWeight="700" fontFamily="Inter,sans-serif">PDF</text>
                    </svg>
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-lg hover:bg-muted/60 text-foreground cursor-pointer transition-colors w-full text-left"
                  >
                    <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none">
                      <path d="M6 2h8l5 5v11H6V2Z" fill="#E2E8F0" />
                      <path d="M14 2v5h5" fill="#94A3B8" />
                      <path d="M8 9h6M8 12h7" stroke="#16A34A" strokeWidth="1.5" strokeLinecap="round" />
                      <rect x="3" y="13" width="18" height="8" rx="2" fill="#16A34A" />
                      <text x="12" y="19" textAnchor="middle" fill="#FFFFFF" fontSize="6" fontWeight="700" fontFamily="Inter,sans-serif">CSV</text>
                    </svg>
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportDoc}
                    className="flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-lg hover:bg-muted/60 text-foreground cursor-pointer transition-colors w-full text-left"
                  >
                    <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none">
                      <path d="M5 2h9l5 5v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" fill="#3B82F6" />
                      <path d="M14 2v5h5" fill="#93C5FD" />
                      <path d="M7.5 11h9M7.5 14h9M7.5 17h5.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
                    </svg>
                    <span>DOC</span>
                  </button>
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {sectionTab === 'overview' && (
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 xl:grid-cols-[1fr_1.1fr]">
                <Card className="rounded-2xl border-border/70 bg-gradient-to-b from-zinc-950/[0.03] via-card to-card dark:from-white/[0.04] p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between border-b border-border/60 pb-3">
                    <div>
                      <h2 className="text-base font-semibold text-foreground">Trading Plan Performance</h2>
                      <p className="text-[11px] text-muted-foreground">Execution &amp; expectancy</p>
                    </div>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border/50 hover:bg-transparent">
                        <TableHead className="h-8 text-[11px] font-medium text-muted-foreground">Metric</TableHead>
                        <TableHead className="h-8 text-right text-[11px] font-medium text-muted-foreground">Value</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {[
                        [
                          'Profit Factor',
                          analytics.profitFactor === Infinity ? '∞' : analytics.profitFactor.toFixed(2),
                          analytics.profitFactor >= 1,
                        ],
                        [
                          'Max Drawdown',
                          analytics.maxDrawdown > 0
                            ? `-${fmtCompactInr(analytics.maxDrawdown).replace(/^[+-]/, '')}`
                            : '₹0',
                          analytics.maxDrawdown === 0,
                        ],
                        ['Expectancy', fmtCompactInr(analytics.expectancy), analytics.expectancy >= 0],
                        [
                          'Recovery Factor',
                          analytics.maxDrawdown > 0 ? (analytics.netPnl / analytics.maxDrawdown).toFixed(2) : '—',
                          analytics.maxDrawdown > 0 && analytics.netPnl > 0,
                        ],
                        [
                          'Avg Hold Time',
                          analytics.avgDurationMins > 0 ? `${Math.round(analytics.avgDurationMins)}m` : '—',
                          true,
                        ],
                      ].map(([label, value, positive]) => (
                        <TableRow key={String(label)} className="border-border/40">
                          <TableCell className="py-2 text-xs text-muted-foreground">{label}</TableCell>
                          <TableCell
                            className={`py-2 text-right text-xs font-medium tabular-nums ${
                              positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground'
                            }`}
                          >
                            {value}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Card>

                <Card className="rounded-2xl border-border/70 bg-gradient-to-b from-emerald-500/[0.04] via-card to-card p-4 shadow-sm hover:shadow-md transition-shadow">
                  <div className="flex items-center justify-between border-b border-border/60 pb-3">
                    <div>
                      <h2 className="text-base font-semibold text-foreground">Daily Performance</h2>
                      <p className="text-[11px] text-muted-foreground">Cumulative P&amp;L over time</p>
                    </div>
                  </div>
                  <div className="mt-3">
                    <DailyPerformanceChart data={dailyPerformance} height={210} />
                  </div>
                </Card>
              </div>

              {/* Row 4: Symbol Performance Table (Best to Worst) */}
              <Card className="rounded-2xl border-border/70 bg-gradient-to-b from-zinc-950/[0.03] via-card to-card dark:from-white/[0.04] p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col gap-3">
                <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
                  <div>
                    <h2 className="text-base font-semibold text-foreground">Market &amp; Symbol Performance</h2>
                    <p className="text-[11px] text-muted-foreground">Ranked from best to worst by net P&amp;L</p>
                  </div>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow className="border-border/50 hover:bg-transparent">
                      <TableHead className="h-8 text-[11px] font-medium text-muted-foreground">Symbol</TableHead>
                      <TableHead className="h-8 text-right text-[11px] font-medium text-muted-foreground">Trades</TableHead>
                      <TableHead className="h-8 text-right text-[11px] font-medium text-muted-foreground">Win Rate</TableHead>
                      <TableHead className="h-8 text-right text-[11px] font-medium text-muted-foreground">Avg R/trade</TableHead>
                      <TableHead className="h-8 text-right text-[11px] font-medium text-muted-foreground">Net P&amp;L</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {analytics.symbols.map((row, index) => {
                      const wr = ((row.wins / Math.max(1, row.count)) * 100).toFixed(1);
                      const avgR = row.totalR / Math.max(1, row.count);
                      const isBest = index === 0 && analytics.symbols.length > 1;
                      const isWorst = index === analytics.symbols.length - 1 && analytics.symbols.length > 1;
                      return (
                        <TableRow key={row.symbol} className="border-border/40">
                          <TableCell className="py-2 text-xs font-medium text-foreground">
                            <div className="flex items-center gap-2">
                              <StockSymbolIcon symbol={row.symbol} size="xs" className="shrink-0" />
                              <span>{row.symbol}</span>
                              {isBest && (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] font-sans rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 px-1.5 py-0"
                                >
                                  Best
                                </Badge>
                              )}
                              {isWorst && (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] font-sans rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-400 px-1.5 py-0"
                                >
                                  Worst
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="py-2 text-right text-xs font-sans tabular-nums text-foreground">
                            {row.count}
                          </TableCell>
                          <TableCell className="py-2 text-right text-xs font-sans tabular-nums text-foreground">
                            {wr}%
                          </TableCell>
                          <TableCell
                            className={`py-2 text-right text-xs font-sans tabular-nums font-medium ${
                              avgR >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {avgR >= 0 ? '+' : ''}
                            {avgR.toFixed(2)}R
                          </TableCell>
                          <TableCell
                            className={`py-2 text-right text-xs font-sans tabular-nums font-semibold ${
                              row.pnl >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {fmtCompactInr(row.pnl)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>

              {/* Row 5: The Two Circles (Trade Distribution + Trading Psychology) */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <div className="min-h-[360px] flex">
                  <DitherDonutChart trades={filteredTrades} />
                </div>
                <Card className="rounded-2xl border-border/70 bg-card p-5 shadow-2xs flex flex-col justify-between">
                  <div className="flex items-center justify-between border-b border-border/60 pb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="size-7 rounded-full bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                        <Brain className="size-4" />
                      </span>
                      <div>
                        <h2 className="text-sm font-semibold text-foreground">Trading Psychology</h2>
                        <p className="text-[11px] text-muted-foreground">Emotions and discipline from logged trades</p>
                      </div>
                    </div>
                    <Badge variant="secondary" className="text-[11px] font-sans tabular-nums rounded-md">
                      {filteredTrades.length}T
                    </Badge>
                  </div>
                  <div className="flex min-h-[300px] items-center justify-center">
                    <EmotionWheel
                      segments={emotionSegments}
                      maxValue={Math.max(4, ...emotionSegments.map((s) => s.value))}
                      size={280}
                    />
                  </div>
                </Card>
              </div>

              {/* Row 6: 2D Contribution Skyline (GitHub palette, Kortix UI font style) */}
              <ContributionSkyline
                data={contributionDays}
                endDate={new Date()}
                unit="trade"
                unitPlural="trades"
                view="2d"
                defaultView="2d"
                showToggle={false}
                palette="github"
                footer={null}
              />
            </div>
          )}

          {false && sectionTab === 'metrics' && (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <Card className="lg:col-span-6 bg-card border-border/70 rounded-2xl p-5 shadow-2xs flex flex-col gap-2">
                  <div className="flex items-center gap-2.5 border-b border-border/60 pb-3">
                    <span className="size-7 rounded-full bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                      <Gauge className="size-4" />
                    </span>
                    <h2 className="text-sm font-semibold text-foreground tracking-tight">
                      Core Performance Metrics
                    </h2>
                  </div>
                  <div className="divide-y divide-border/50">
                    {[
                      { label: 'Average Win', val: fmtInr(analytics.avgWin) },
                      { label: 'Average Loss', val: fmtInr(analytics.avgLoss) },
                      {
                        label: 'Payoff Ratio',
                        val: analytics.payoffRatio === Infinity ? '∞' : `${analytics.payoffRatio.toFixed(2)} : 1`,
                      },
                      { label: 'Expectancy per Trade', val: fmtInr(analytics.expectancy) },
                      { label: 'Largest Win', val: fmtInr(analytics.bestTrade) },
                      { label: 'Largest Loss', val: fmtInr(analytics.worstTrade) },
                      { label: 'Average Trade Duration', val: fmtDuration(analytics.avgDurationMins) },
                      {
                        label: 'Consecutive Streaks (Win / Loss)',
                        val: `${analytics.bestWinStreak}W / ${analytics.worstLossStreak}L`,
                      },
                      { label: 'Total Fees & Taxes', val: fmtInr(analytics.totalFees, false) },
                    ].map((m) => (
                      <div key={m.label} className="flex items-center justify-between py-2.5 text-sm">
                        <span className="text-muted-foreground font-normal">{m.label}</span>
                        <span className="font-sans tabular-nums font-medium text-foreground">
                          {m.val}
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card className="lg:col-span-6 bg-card border-border/70 rounded-2xl p-5 shadow-2xs flex flex-col gap-2">
                  <div className="flex items-center gap-2.5 border-b border-border/60 pb-3">
                    <span className="size-7 rounded-full bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                      <Scales className="size-4" />
                    </span>
                    <h2 className="text-sm font-semibold text-foreground tracking-tight">
                      Risk &amp; Return Ratios
                    </h2>
                  </div>
                  <div className="divide-y divide-border/50">
                    {[
                      {
                        label: 'Max Drawdown (Depth)',
                        val: `${analytics.maxDrawdown > 0 ? `-${fmtCompactInr(analytics.maxDrawdown).replace(/^[+-]/, '')}` : '₹0'} (${analytics.maxDrawdownPct.toFixed(1)}%)`,
                      },
                      { label: 'Max Drawdown Duration', val: `${analytics.maxDdDurationTrades} trades` },
                      {
                        label: 'Return / Drawdown Ratio',
                        val: analytics.returnToDrawdown === Infinity ? '∞' : analytics.returnToDrawdown.toFixed(2),
                      },
                      { label: 'Sharpe Ratio', val: analytics.sharpe.toFixed(2) },
                      { label: 'Sortino Ratio', val: analytics.sortino.toFixed(2) },
                      { label: 'Calmar Ratio', val: analytics.calmar.toFixed(2) },
                      {
                        label: 'Average R-Multiple',
                        val: `${analytics.avgR >= 0 ? '+' : ''}${analytics.avgR.toFixed(2)}R`,
                      },
                      {
                        label: 'Average Risk per Trade',
                        val: analytics.avgRiskPerTrade > 0 ? fmtInr(analytics.avgRiskPerTrade, false) : '—',
                      },
                      { label: 'Market Exposure', val: `${analytics.exposurePct.toFixed(1)}%` },
                    ].map((m) => (
                      <div key={m.label} className="flex items-center justify-between py-2.5 text-sm">
                        <span className="text-muted-foreground font-normal">{m.label}</span>
                        <span className="font-sans tabular-nums font-medium text-foreground">
                          {m.val}
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <Card className="lg:col-span-6 bg-card border-border/70 rounded-2xl p-5 shadow-2xs flex flex-col gap-4">
                  <div className="flex items-center gap-2.5 border-b border-border/60 pb-3">
                    <span className="size-7 rounded-full bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                      <ChartBar className="size-4" />
                    </span>
                    <h2 className="text-sm font-semibold text-foreground tracking-tight">
                      P&amp;L Distribution Histogram
                    </h2>
                  </div>
                  <div className="flex items-end justify-between gap-3 h-36 px-2 border-b border-border/60 pb-1">
                    {analytics.histBuckets.map((b) => {
                      const hPct = b.count > 0 ? Math.max(14, Math.round((b.count / analytics.histMax) * 100)) : 6;
                      return (
                        <div key={b.label} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                          <span className="text-[10px] font-sans tabular-nums text-muted-foreground">
                            {b.count}
                          </span>
                          <div
                            style={{ height: `${hPct}%` }}
                            className={`w-full max-w-[44px] rounded-t-md ${b.count > 0 ? 'bg-foreground' : 'bg-muted/70'}`}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-3 px-2 text-[10px] font-sans text-muted-foreground">
                    {analytics.histBuckets.map((b) => (
                      <span key={b.label} className="flex-1 text-center truncate">
                        {b.label}
                      </span>
                    ))}
                  </div>
                </Card>

                <Card className="lg:col-span-6 bg-card border-border/70 rounded-2xl p-5 shadow-2xs flex flex-col gap-4">
                  <div className="flex items-center gap-2.5 border-b border-border/60 pb-3">
                    <span className="size-7 rounded-full bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                      <ChartScatter className="size-4" />
                    </span>
                    <h2 className="text-sm font-semibold text-foreground tracking-tight">
                      Win / Loss Scatter (Duration vs Profit)
                    </h2>
                  </div>
                  <div className="w-full h-40 relative">
                    {(() => {
                      const pts = analytics.scatterPoints;
                      const maxM = Math.max(30, ...pts.map((p) => p.mins));
                      const maxAbsP = Math.max(50, ...pts.map((p) => Math.abs(p.pnl)));
                      return (
                        <svg viewBox="0 0 400 150" className="w-full h-full">
                          <line x1="20" x2="390" y1="75" y2="75" stroke="currentColor" strokeOpacity="0.18" strokeDasharray="3 3" />
                          {pts.map((p) => {
                            const cx = 24 + (p.mins / maxM) * 356;
                            const cy = 75 - (p.pnl / maxAbsP) * 60;
                            return (
                              <circle
                                key={p.id}
                                cx={cx}
                                cy={cy}
                                r="4"
                                fill="currentColor"
                                className={p.pnl >= 0 ? 'text-foreground' : 'text-muted-foreground'}
                                fillOpacity={p.pnl >= 0 ? 0.85 : 0.45}
                              >
                                <title>{`${p.symbol}: ${fmtInr(p.pnl)} (${Math.round(p.mins)}m)`}</title>
                              </circle>
                            );
                          })}
                        </svg>
                      );
                    })()}
                  </div>
                </Card>
              </div>
            </div>
          )}

          {false && sectionTab === 'breakdowns' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <Card className="lg:col-span-5 bg-card border-border/70 rounded-2xl p-5 shadow-2xs flex flex-col gap-3">
                <div className="flex items-center gap-2.5 border-b border-border/60 pb-3">
                  <span className="size-7 rounded-full bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                    <Clock className="size-4" />
                  </span>
                  <h2 className="text-sm font-semibold text-foreground tracking-tight">
                    Time &amp; Session Breakdown
                  </h2>
                </div>
                <div className="divide-y divide-border/50">
                  {analytics.sessions.map((s) => (
                    <div key={s.name} className="flex items-center justify-between py-2.5 text-sm">
                      <span className="font-medium text-foreground truncate">{s.name}</span>
                      <span className="font-sans tabular-nums font-medium text-foreground">
                        {fmtInr(s.pnl)} ({s.count}T)
                      </span>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-5 gap-2 pt-2">
                  {analytics.dayOfWeek.map((d) => (
                    <div key={d.day} className="rounded-xl border border-border/60 bg-muted/20 p-2.5 text-center">
                      <div className="text-[10px] text-muted-foreground">{d.day}</div>
                      <div className="text-xs font-sans font-semibold text-foreground mt-0.5">
                        {fmtCompactInr(d.pnl)}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              <Card className="lg:col-span-4 bg-card border-border/70 rounded-2xl p-5 shadow-2xs flex flex-col gap-3">
                <div className="flex items-center gap-2.5 border-b border-border/60 pb-3">
                  <span className="size-7 rounded-full bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                    <Compass className="size-4" />
                  </span>
                  <h2 className="text-sm font-semibold text-foreground tracking-tight">
                    Strategy &amp; Direction
                  </h2>
                </div>
                <div className="divide-y divide-border/50">
                  {analytics.strategies.map((s) => (
                    <div key={s.name} className="flex items-center justify-between py-2.5 text-sm">
                      <span className="font-medium text-foreground truncate">{s.name}</span>
                      <span className="font-sans tabular-nums font-medium text-foreground">
                        {fmtInr(s.pnl)} ({s.count}T)
                      </span>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  <div className="rounded-xl border border-border/60 bg-muted/20 p-3">
                    <div className="text-[10px] font-semibold text-muted-foreground">LONG ({analytics.longsCount}T)</div>
                    <div className="text-xs font-sans font-semibold text-foreground mt-0.5">{fmtInr(analytics.longPnl)}</div>
                    <div className="text-[10px] font-sans text-muted-foreground">{analytics.longWinRate.toFixed(0)}% WR</div>
                  </div>
                  <div className="rounded-xl border border-border/60 bg-muted/20 p-3">
                    <div className="text-[10px] font-semibold text-muted-foreground">SHORT ({analytics.shortsCount}T)</div>
                    <div className="text-xs font-sans font-semibold text-foreground mt-0.5">{fmtInr(analytics.shortPnl)}</div>
                    <div className="text-[10px] font-sans text-muted-foreground">{analytics.shortWinRate.toFixed(0)}% WR</div>
                  </div>
                </div>
              </Card>

              <Card className="lg:col-span-3 bg-card border-border/70 rounded-2xl p-5 shadow-2xs flex flex-col gap-3">
                <div className="flex items-center gap-2.5 border-b border-border/60 pb-3">
                  <span className="size-7 rounded-full bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                    <Trophy className="size-4" />
                  </span>
                  <h2 className="text-sm font-semibold text-foreground tracking-tight">
                    Top Symbols
                  </h2>
                </div>
                <div className="divide-y divide-border/50">
                  {analytics.symbols.slice(0, 8).map((row) => (
                    <div key={row.symbol} className="flex items-center justify-between py-2.5 text-sm gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <StockSymbolIcon symbol={row.symbol} size="xs" className="shrink-0" />
                        <span className="font-medium text-foreground truncate">{row.symbol}</span>
                      </div>
                      <span className="font-sans tabular-nums font-medium text-foreground shrink-0">
                        {fmtInr(row.pnl)}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}

          {false && sectionTab === 'trades' && (
            <Card className="bg-card border-border/70 rounded-2xl p-5 shadow-2xs flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="size-7 rounded-full bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                    <ListBullets className="size-4" />
                  </span>
                  <h2 className="text-sm font-semibold text-foreground tracking-tight">
                    Trade List (Journal)
                  </h2>
                </div>
                <Badge variant="secondary" className="text-[11px] font-sans tabular-nums rounded-md">
                  {filteredTrades.length} Trades
                </Badge>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Time</TableHead>
                    <TableHead className="text-xs">Symbol</TableHead>
                    <TableHead className="text-xs">Side</TableHead>
                    <TableHead className="text-xs text-right">Size</TableHead>
                    <TableHead className="text-xs text-right">Entry / Exit</TableHead>
                    <TableHead className="text-xs text-right">Fees</TableHead>
                    <TableHead className="text-xs">Strategy</TableHead>
                    <TableHead className="text-xs text-right">Net P&amp;L</TableHead>
                    <TableHead className="text-xs text-right">Chart</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTrades.map((t) => {
                    const fees = (t.commission || 0) + (t.swap || 0);
                    return (
                      <TableRow key={t.id}>
                        <TableCell className="text-xs font-sans tabular-nums text-muted-foreground">
                          {t.entryDate} {t.entryTime}
                        </TableCell>
                        <TableCell className="font-medium text-xs text-foreground">
                          <div className="flex items-center gap-2">
                            <StockSymbolIcon symbol={t.instrument} size="xs" className="shrink-0" />
                            <span>{t.instrument}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <Badge variant="secondary" className="text-[10px] font-medium rounded-md">
                            {t.direction === 'Buy' ? 'LONG' : 'SHORT'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-sans tabular-nums text-xs text-muted-foreground">
                          {t.lots}
                        </TableCell>
                        <TableCell className="text-right font-sans tabular-nums text-xs text-muted-foreground">
                          ₹{t.entryPrice?.toFixed(2)} → ₹{t.exitPrice?.toFixed(2)}
                        </TableCell>
                        <TableCell className="text-right font-sans tabular-nums text-xs text-muted-foreground">
                          ₹{fees.toFixed(2)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[180px] truncate">
                          {t.planName || '—'}
                        </TableCell>
                        <TableCell
                          className={`text-right font-sans tabular-nums text-xs font-semibold ${
                            t.pnl > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : t.pnl < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-foreground'
                          }`}
                        >
                          {fmtInr(t.pnl)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Link
                            href={`/projects/${projectId}?tab=journal&trade=${encodeURIComponent(t.id)}`}
                            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                          >
                            <span>View</span>
                            <ArrowSquareOut className="size-3.5" />
                          </Link>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
