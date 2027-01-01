'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

const TV_FONT: React.CSSProperties = {
  fontFamily: '"Trebuchet MS", Arial, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
};

interface JournalTrade {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  qty: number;
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  entryTime: number;
  exitTime: number;
  note?: string;
  tags?: string[];
  rating?: number;
}

const NOTES_KEY = 'tv_journal_notes_v1';

function loadTrades(): JournalTrade[] {
  if (typeof window === 'undefined') return [];
  const out: JournalTrade[] = [];
  try {
    const raw =
      window.localStorage.getItem('tv_paper_trades_v1') ||
      window.localStorage.getItem('tv_paper_history_v1');
    if (raw) {
      const arr = JSON.parse(raw) as Array<Record<string, unknown>>;
      if (Array.isArray(arr)) {
        for (let i = 0; i < arr.length; i++) {
          const r = arr[i];
          const pnl = Number(r.pnl ?? r.realizedPnl ?? 0);
          out.push({
            id: String(r.id ?? `pt_${i}`),
            symbol: String(r.symbol ?? 'BTCUSDT'),
            side: String(r.side ?? 'buy').toLowerCase().startsWith('s') ? 'sell' : 'buy',
            qty: Number(r.qty ?? r.quantity ?? 1),
            entryPrice: Number(r.entryPrice ?? r.price ?? 0),
            exitPrice: Number(r.exitPrice ?? r.closePrice ?? r.price ?? 0),
            pnl: Number.isFinite(pnl) ? pnl : 0,
            entryTime: Number(r.entryTime ?? r.createdAt ?? r.time ?? Date.now()),
            exitTime: Number(r.exitTime ?? r.closedAt ?? r.time ?? Date.now()),
          });
        }
      }
    }
  } catch { /* ignore */ }
  try {
    const manual = window.localStorage.getItem(NOTES_KEY);
    if (manual) {
      const arr = JSON.parse(manual) as JournalTrade[];
      if (Array.isArray(arr)) out.push(...arr);
    }
  } catch { /* ignore */ }
  return out.sort((a, b) => a.exitTime - b.exitTime);
}

const ChevronDown = () => (
  <svg viewBox="0 0 18 18" width="14" height="14" fill="none" className="text-[#5d606b]">
    <path fill="currentColor" d="m14.078 7.827-.99-1.128L9 10.29 4.911 6.7l-.99 1.128L9 12.285z" />
  </svg>
);

const TvInfoIcon = () => (
  <svg viewBox="0 0 18 18" width="18" height="18" className="shrink-0 text-[#b2b5be]" aria-hidden="true">
    <path fill="currentColor" d="M9 17A8 8 0 1 0 9 1a8 8 0 0 0 0 16Zm1-12a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM8.5 9.5H7V8h3v6H8.5V9.5Z" />
  </svg>
);

function calcSideStats(list: JournalTrade[]) {
  let cum = 0;
  let peak = 0;
  let maxDd = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let wins = 0;
  let losses = 0;
  let holdMs = 0;
  let holdCount = 0;
  for (const t of list) {
    cum += t.pnl;
    if (cum > peak) peak = cum;
    const dd = peak - cum;
    if (dd > maxDd) maxDd = dd;
    if (t.pnl >= 0) {
      wins += 1;
      grossProfit += t.pnl;
    } else {
      losses += 1;
      grossLoss += Math.abs(t.pnl);
    }
    if (t.exitTime > t.entryTime) {
      holdMs += t.exitTime - t.entryTime;
      holdCount += 1;
    }
  }
  const avgHoldMin = holdCount > 0 ? Math.round(holdMs / holdCount / 60000) : 0;
  const avgHoldText =
    holdCount === 0
      ? '—'
      : avgHoldMin >= 60
        ? `${Math.floor(avgHoldMin / 60)}h ${avgHoldMin % 60}m`
        : `${avgHoldMin}m`;
  return {
    netPnl: cum,
    maxDd,
    wins,
    losses,
    total: list.length,
    winRate: list.length ? (wins / list.length) * 100 : 0,
    pf: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.99 : 0,
    grossProfit,
    grossLoss,
    avgWin: wins ? grossProfit / wins : 0,
    avgLoss: losses ? grossLoss / losses : 0,
    avgHoldText,
  };
}

export default function TradingJournalPage() {
  const [embed, setEmbed] = useState(false);
  const [tab, setTab] = useState<'analytics' | 'journal' | 'calendar' | 'trades'>('analytics');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [trades, setTrades] = useState<JournalTrade[]>([]);
  const [sideFilter, setSideFilter] = useState<'all' | 'buy' | 'sell'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'win' | 'loss'>('all');
  const [symbolFilter, setSymbolFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [ratingFilter, setRatingFilter] = useState<string>('all');
  const [showMetrics, setShowMetrics] = useState(false);
  const [overviewSection, setOverviewSection] = useState<'overview' | 'performance' | 'trades' | 'risk'>('overview');
  const [pnlPeriod, setPnlPeriod] = useState<'daily' | 'weekly' | 'quarterly' | 'yearly'>('daily');
  const [streaksMode, setStreaksMode] = useState<'trades' | 'pnl'>('trades');
  const [timePatternMode, setTimePatternMode] = useState<'days' | 'months'>('days');
  const [hoveredTpIdx, setHoveredTpIdx] = useState<number | null>(null);
  const [mcHoverIdx, setMcHoverIdx] = useState<number | null>(null);
  const [journalDayOffset, setJournalDayOffset] = useState(0);
  const [dayStarted, setDayStarted] = useState(false);
  const [dayLogInput, setDayLogInput] = useState('');
  const [dayLogs, setDayLogs] = useState<Array<{ time: string; text: string; kind?: 'start' | 'note' }>>([]);
  const [plannedSymInput, setPlannedSymInput] = useState('');
  const [showAddSymInput, setShowAddSymInput] = useState(false);
  const [addSymMenuOpen, setAddSymMenuOpen] = useState(false);
  const [fromYesterdayOpen, setFromYesterdayOpen] = useState(false);
  const [symQuery, setSymQuery] = useState('');
  const [symCat, setSymCat] = useState<'All' | 'Stocks' | 'Futures' | 'Forex' | 'Crypto' | 'Indices'>('All');
  const [symDraft, setSymDraft] = useState<string[]>([]);
  const [journalCalOpen, setJournalCalOpen] = useState(false);
  const [journalCalOffset, setJournalCalOffset] = useState(0);
  const [plannedSyms, setPlannedSyms] = useState<string[]>([]);
  const [dailyLimits, setDailyLimits] = useState({ target: '2', loss: '68', maxDd: '63', maxTrades: '3', maxConsecLoss: '1' });
  const [dailyMoods, setDailyMoods] = useState<string[]>([]);
  const [dailySleep, setDailySleep] = useState<string>('7h');
  const [dailyNote, setDailyNote] = useState('');
  const [insertMenuOpen, setInsertMenuOpen] = useState(false);
  const [tradeMenuOpen, setTradeMenuOpen] = useState(false);
  const [tradeSearch, setTradeSearch] = useState('');
  const [linkMenuOpen, setLinkMenuOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const planEditorRef = React.useRef<HTMLDivElement | null>(null);
  const planImgInputRef = React.useRef<HTMLInputElement | null>(null);
  const dragBlockRef = React.useRef<HTMLElement | null>(null);
  const [gripTop, setGripTop] = useState<number | null>(null);
  const [gripBlock, setGripBlock] = useState<HTMLElement | null>(null);
  const [openFilter, setOpenFilter] = useState<'period' | 'tags' | 'symbol' | 'side' | 'status' | 'rating' | 'plus' | 'more' | null>(null);
  const [plusView, setPlusView] = useState<'root' | 'holding' | 'dow' | 'tod'>('root');
  const [filterSearch, setFilterSearch] = useState('');
  const [periodFilter, setPeriodFilter] = useState<'all' | 'today' | '7d' | '30d' | '90d' | '365d' | 'ytd'>('all');
  const [holdingFilter, setHoldingFilter] = useState<'all' | 'intraday' | 'multiday'>('all');
  const [dowFilter, setDowFilter] = useState<number[]>([]);
  const [todFilter, setTodFilter] = useState<number[]>([]);
  const [customTags, setCustomTags] = useState<string[]>(['Breakout', 'Pullback', 'Reversal']);
  const [tvTip, setTvTip] = useState<{ x: number; y: number; content: React.ReactNode } | null>(null);
  const showTip = (e: React.MouseEvent, content: React.ReactNode) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setTvTip({ x: r.left + r.width / 2, y: r.top, content });
  };
  const hideTip = () => setTvTip(null);
  const [calMonthOffset, setCalMonthOffset] = useState(0);
  const [calSelectedDay, setCalSelectedDay] = useState<number | null>(null);
  const [calExpandedIds, setCalExpandedIds] = useState<string[]>([]);
  const [calColMenuOpen, setCalColMenuOpen] = useState(false);
  const [calShowQuickNotes, setCalShowQuickNotes] = useState(false);
  const [calGroupByDay, setCalGroupByDay] = useState(false);
  const [calExitSortDesc, setCalExitSortDesc] = useState(true);
  const [calOrderSortDesc, setCalOrderSortDesc] = useState(true);
  const [tradesSearchOpen, setTradesSearchOpen] = useState(false);
  const [tradesSearch, setTradesSearch] = useState('');
  const [tradeMeta, setTradeMeta] = useState<Record<string, { rating?: number; tags?: string[]; note?: string }>>({});
  const [tagPopoverId, setTagPopoverId] = useState<string | null>(null);
  const [tagQuery, setTagQuery] = useState('');
  const [noteTradeId, setNoteTradeId] = useState<string | null>(null);
  const [noteExpanded, setNoteExpanded] = useState(false);
  const updateTradeMeta = (id: string, patch: { rating?: number; tags?: string[]; note?: string }) => {
    setTradeMeta((prev) => {
      const next = { ...prev, [id]: { ...prev[id], ...patch } };
      try { window.localStorage.setItem('tv_journal_trade_meta_v1', JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('tv_journal_trade_meta_v1');
      if (raw) setTradeMeta(JSON.parse(raw));
    } catch { /* ignore */ }
  }, []);
  const [calCols, setCalCols] = useState({
    status: true,
    entryDate: false,
    exitDate: true,
    hold: true,
    filledOrders: false,
    qty: true,
    volume: true,
    fees: true,
    rating: true,
    tags: true,
    pnlPct: true,
    pnl: true,
  });
  const [activityMode, setActivityMode] = useState<'pnl' | 'winrate' | 'trades'>('pnl');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [draft, setDraft] = useState({
    symbol: 'BTCUSDT',
    side: 'buy' as 'buy' | 'sell',
    pnl: '',
    note: '',
    tag: '',
    rating: '5',
  });

  useEffect(() => {
    setEmbed(new URLSearchParams(window.location.search).get('embed') === '1');
    const syncSidebar = () => setSidebarCollapsed(window.innerWidth < 920);
    syncSidebar();
    window.addEventListener('resize', syncSidebar);
    setTrades(loadTrades());
    return () => window.removeEventListener('resize', syncSidebar);
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('tv_journal_daily_v1');
      if (saved) {
        const d = JSON.parse(saved) as {
          plannedSyms?: string[];
          dailyLimits?: typeof dailyLimits;
          dailyMoods?: string[];
          dailySleep?: string;
          dailyNote?: string;
          dayStarted?: boolean;
        };
        if (Array.isArray(d.plannedSyms)) setPlannedSyms(d.plannedSyms);
        if (d.dailyLimits) setDailyLimits(d.dailyLimits);
        if (Array.isArray(d.dailyMoods)) setDailyMoods(d.dailyMoods);
        if (d.dailySleep) setDailySleep(d.dailySleep);
        if (typeof d.dailyNote === 'string') setDailyNote(d.dailyNote);
        if (typeof d.dayStarted === 'boolean') setDayStarted(d.dayStarted);
      }
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        'tv_journal_daily_v1',
        JSON.stringify({ plannedSyms, dailyLimits, dailyMoods, dailySleep, dailyNote, dayStarted }),
      );
    } catch { /* ignore */ }
  }, [plannedSyms, dailyLimits, dailyMoods, dailySleep, dailyNote, dayStarted]);

  const symbols = useMemo(() => ['all', ...new Set(trades.map((t) => t.symbol))], [trades]);
  const tags = useMemo(
    () => ['all', ...new Set(trades.flatMap((t) => t.tags ?? []).filter(Boolean))],
    [trades],
  );

  const filtered = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const minTs =
      periodFilter === 'today' ? startOfToday :
      periodFilter === '7d' ? Date.now() - 7 * 86400000 :
      periodFilter === '30d' ? Date.now() - 30 * 86400000 :
      periodFilter === '90d' ? Date.now() - 90 * 86400000 :
      periodFilter === '365d' ? Date.now() - 365 * 86400000 :
      periodFilter === 'ytd' ? new Date(now.getFullYear(), 0, 1).getTime() : 0;
    return trades.filter((t) => {
      if (minTs > 0 && t.exitTime < minTs) return false;
      if (sideFilter !== 'all' && t.side !== sideFilter) return false;
      if (statusFilter === 'win' && t.pnl < 0) return false;
      if (statusFilter === 'loss' && t.pnl >= 0) return false;
      if (symbolFilter !== 'all' && t.symbol !== symbolFilter) return false;
      if (tagFilter !== 'all' && !(t.tags ?? []).includes(tagFilter)) return false;
      if (ratingFilter !== 'all' && String(t.rating ?? '') !== ratingFilter) return false;
      if (holdingFilter === 'intraday' && t.exitTime - t.entryTime >= 86400000) return false;
      if (holdingFilter === 'multiday' && t.exitTime - t.entryTime < 86400000) return false;
      if (dowFilter.length > 0 && !dowFilter.includes(new Date(t.exitTime).getDay())) return false;
      if (todFilter.length > 0 && !todFilter.includes(new Date(t.exitTime).getHours())) return false;
      return true;
    });
  }, [trades, periodFilter, sideFilter, statusFilter, symbolFilter, tagFilter, ratingFilter, holdingFilter, dowFilter, todFilter]);

  const stats = useMemo(() => {
    const all = calcSideStats(filtered);
    const long = calcSideStats(filtered.filter((t) => t.side === 'buy'));
    const short = calcSideStats(filtered.filter((t) => t.side === 'sell'));
    let cum = 0;
    const curve: Array<{ time: number; val: number; pnl: number }> = [];
    for (const t of filtered) {
      cum += t.pnl;
      curve.push({ time: t.exitTime, val: cum, pnl: t.pnl });
    }
    return { ...all, long, short, curve };
  }, [filtered]);

  const monteCarlo = useMemo(() => {
    const pnls = filtered.map((t) => t.pnl);
    const n = pnls.length;
    if (n === 0) return null;
    const toCurve = (arr: number[]) => {
      const pts: number[] = [0];
      let cum = 0;
      let peak = 0;
      let maxDd = 0;
      for (const p of arr) {
        cum += p;
        if (cum > peak) peak = cum;
        if (peak - cum > maxDd) maxDd = peak - cum;
        pts.push(cum);
      }
      return { pts, maxDd };
    };
    const actual = toCurve(pnls);
    // Deterministic PRNG so shuffling stays stable across re-renders
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const sims: Array<{ pts: number[]; maxDd: number }> = [];
    for (let s = 0; s < 40; s++) {
      const copy = [...pnls];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      sims.push(toCurve(copy));
    }
    const sorted = [...sims].sort((a, b) => a.maxDd - b.maxDd);
    const typical = sorted[Math.floor(sorted.length * 0.5)];
    const unlucky = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
    let minV = 0;
    let maxV = 0;
    for (const c of [actual, ...sims]) {
      for (const v of c.pts) {
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
    }
    return { actual, typical, unlucky, sims, minV, maxV, n };
  }, [filtered]);

  const addManualTrade = () => {
    const pnl = Number(draft.pnl) || 0;
    const entry: JournalTrade = {
      id: `jt_${Date.now()}`,
      symbol: draft.symbol.trim().toUpperCase() || 'BTCUSDT',
      side: draft.side,
      qty: 1,
      entryPrice: 0,
      exitPrice: 0,
      pnl,
      entryTime: Date.now(),
      exitTime: Date.now(),
      note: draft.note.trim(),
      tags: draft.tag.trim() ? [draft.tag.trim()] : [],
      rating: Number(draft.rating) || 0,
    };
    try {
      const prev = JSON.parse(window.localStorage.getItem(NOTES_KEY) || '[]');
      const next = Array.isArray(prev) ? [...prev, entry] : [entry];
      window.localStorage.setItem(NOTES_KEY, JSON.stringify(next));
    } catch { /* ignore */ }
    setTrades(loadTrades());
    setDraft({ symbol: 'BTCUSDT', side: 'buy', pnl: '', note: '', tag: '', rating: '5' });
    setAddOpen(false);
  };

  const curveMin = Math.min(0, ...stats.curve.map((c) => c.val));
  const curveMax = Math.max(0, ...stats.curve.map((c) => c.val));
  const span = Math.max(10, curveMax - curveMin);
  const yOf = (v: number) => 100 - ((v - curveMin) / span) * 86 - 7;
  const zeroY = yOf(0);
  const activeIdx =
    hoverIdx != null && hoverIdx < stats.curve.length ? hoverIdx : stats.curve.length - 1;
  const activePt = stats.curve[activeIdx];

  const today = new Date();
  const calY = today.getFullYear();
  const calM = today.getMonth();
  const daysInMonth = new Date(calY, calM + 1, 0).getDate();
  const dailyPnl = useMemo(() => {
    const m = new Map<number, number>();
    for (const t of filtered) {
      const d = new Date(t.exitTime);
      if (d.getFullYear() === calY && d.getMonth() === calM) {
        m.set(d.getDate(), (m.get(d.getDate()) ?? 0) + t.pnl);
      }
    }
    return m;
  }, [filtered, calY, calM]);

  const navItems: Array<{ id: typeof tab; label: string; icon: React.ReactNode }> = [
    {
      id: 'analytics',
      label: 'Analytics',
      icon: (
        <svg viewBox="0 0 28 28" width="26" height="26" fill="none">
          <path
            fill="currentColor"
            d="M13.638 5.094a.75.75 0 0 1 .833.073l7.25 5.845a.75.75 0 0 1 .279.584v9.656a.75.75 0 0 1-.75.75h-4.5a.75.75 0 0 1-.75-.75v-5.254h-4v5.254a.75.75 0 0 1-.75.75h-4.5a.75.75 0 0 1-.75-.75v-9.656a.75.75 0 0 1 .28-.584l7.25-5.845zM7.5 11.954v8.548h3v-5.254a.75.75 0 0 1 .75-.75h5.5a.75.75 0 0 1 .75.75v5.254h3v-8.547L14 6.713z"
          />
        </svg>
      ),
    },
    {
      id: 'journal',
      label: 'Journal',
      icon: (
        <svg viewBox="0 0 28 28" width="26" height="26" fill="none">
          <path
            fill="currentColor"
            d="M21.5 4A2.5 2.5 0 0 1 24 6.5V13h-1V6.5A1.5 1.5 0 0 0 21.5 5h-15A1.5 1.5 0 0 0 5 6.5v15A1.5 1.5 0 0 0 6.5 23h15a1.5 1.5 0 0 0 1.5-1.5V20h1v1.5a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 4 21.5v-15A2.5 2.5 0 0 1 6.5 4zm-.501 15.224-.314.39-.314.389L17 17.284l-3.371 2.719-.627-.78 3.685-2.971.314-.253zm5.685-4.834.314.39-3.999 3.224-.314-.253L19 14.779l.627-.779 3.371 2.719L26.37 14zM14 15H8v-1h6zm6-5H8V9h12z"
          />
        </svg>
      ),
    },
    {
      id: 'calendar',
      label: 'Calendar',
      icon: (
        <svg viewBox="0 0 28 28" width="26" height="26" fill="none">
          <path
            fill="currentColor"
            d="M10 6h8V4h1v2h1.5A2.5 2.5 0 0 1 23 8.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 5 19.5v-11A2.5 2.5 0 0 1 7.5 6H9V4h1zM6 19.5A1.5 1.5 0 0 0 7.5 21h13a1.5 1.5 0 0 0 1.5-1.5V11H6zM7.5 7A1.5 1.5 0 0 0 6 8.5V10h16V8.5A1.5 1.5 0 0 0 20.5 7H19v1h-1V7h-8v1H9V7z"
          />
        </svg>
      ),
    },
    {
      id: 'trades',
      label: 'Trades',
      icon: (
        <svg viewBox="0 0 28 28" width="26" height="26" fill="none">
          <path
            fill="currentColor"
            d="M21 18a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1zM7 21h14v-2H7zm14-9a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1zM7 13v2h14v-2zm14-7a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM7 9h14V7H7z"
          />
        </svg>
      ),
    },
  ];

  return (
    <div style={TV_FONT} className="journal-tv-root flex h-screen flex-col bg-white text-[#000000] overflow-hidden">
      <style jsx global>{`
        .journal-tv-root,
        .journal-tv-root *,
        .journal-tv-root input::placeholder,
        .journal-tv-root textarea::placeholder {
          font-family: "Trebuchet MS", Arial, sans-serif !important;
          font-variant: normal !important;
          font-feature-settings: "smcp" 0, "c2sc" 0 !important;
          -webkit-font-smoothing: antialiased !important;
          scrollbar-width: none !important;
          -ms-overflow-style: none !important;
        }
        .journal-tv-root th {
          font-weight: 400 !important;
          -webkit-text-stroke: 0 !important;
          text-shadow: none !important;
        }
        .journal-tv-root *::-webkit-scrollbar {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }
        .journal-tv-root .rounded-\[12px\].border {
          border-color: #f2f2f2 !important;
        }
        .journal-plan-card:hover {
          border-color: #b2b5be !important;
        }
        .journal-plan-editor [data-drop-target="true"] {
          border-top: 2px solid #2962ff !important;
        }
        .journal-plan-editor h1 {
          font-size: 24px !important;
          font-weight: 600 !important;
          line-height: 28px !important;
          color: #000000 !important;
          margin: 0 0 12px !important;
        }
        .journal-plan-editor h3 {
          font-size: 16px !important;
          font-weight: 600 !important;
          line-height: 22px !important;
          color: #000000 !important;
          margin: 12px 0 6px !important;
        }
        .journal-plan-editor ul {
          list-style: disc !important;
          padding-left: 20px !important;
          margin: 0 0 10px !important;
          color: #000000 !important;
          font-size: 14px !important;
          font-weight: 400 !important;
          line-height: 18px !important;
        }
        .journal-plan-editor li {
          display: list-item !important;
          margin-bottom: 4px !important;
          color: #000000 !important;
          font-size: 14px !important;
          font-weight: 400 !important;
          line-height: 18px !important;
        }
        .journal-plan-editor li b,
        .journal-plan-editor li strong {
          color: #000000 !important;
          font-weight: 600 !important;
        }
      `}</style>
      {/* Standalone Top Bar (hidden when embedded in chart split-view) */}
      {!embed && (
        <header className="flex h-[46px] shrink-0 items-center justify-between border-b border-[#ebebeb] px-4">
          <Link
            href="/projects/trading?tab=chart"
            className="flex items-center gap-1.5 rounded-[6px] px-2 py-1 text-[14px] font-medium hover:bg-[#f2f2f2]"
          >
            <svg viewBox="0 0 28 28" width="22" height="22" fill="none">
              <path
                fill="currentColor"
                d="M21 6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM7 7a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h9v-3h1v3h4a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-4v3h-1V7zm11.998 7-3.328 3.001-.67-.743 1.95-1.758H10v-1h6.95L15 11.743l.67-.743z"
              />
            </svg>
            <span>Trading Journal</span>
          </Link>
          <Link
            href="/projects/trading?tab=chart"
            className="flex h-7 w-7 items-center justify-center rounded-[6px] hover:bg-[#f2f2f2]"
            title="Close"
          >
            <svg viewBox="0 0 28 28" width="26" height="26" fill="none">
              <path
                fill="currentColor"
                fillRule="evenodd"
                d="m21.354 7.354-.707-.708L14 13.293 7.354 6.646l-.708.708L13.293 14l-6.647 6.647.708.707L14 14.707l6.647 6.647q.352-.354.707-.707L14.707 14z"
              />
            </svg>
          </Link>
        </header>
      )}

      {/* Account Header + Filter Row (exact tv-journal-spec.json) */}
      <div className="shrink-0 border-b border-[#f0f3fa] px-5 pt-3 pb-3">
        <div className="flex items-center gap-1.5 text-[19px] font-bold text-[#000000]">
          <span>Trading Journal</span>
          <ChevronDown />
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {/* Period filter popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => { setOpenFilter(openFilter === 'period' ? null : 'period'); setFilterSearch(''); }}
              className={cn('flex h-[34px] items-center gap-1.5 rounded-[8px] border border-[#ebebeb] px-2.5 text-[16px] font-normal cursor-pointer transition-colors', openFilter === 'period' || periodFilter !== 'all' ? 'bg-[#f2f2f2] text-[#000000]' : 'bg-white text-[#707070] hover:bg-[#f2f2f2]')}
            >
              <svg viewBox="0 0 28 28" width="18" height="18" fill="none"><path fill="currentColor" d="M10 6h8V4h1v2h1.5A2.5 2.5 0 0 1 23 8.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 5 19.5v-11A2.5 2.5 0 0 1 7.5 6H9V4h1zM6 19.5A1.5 1.5 0 0 0 7.5 21h13a1.5 1.5 0 0 0 1.5-1.5V11H6zM7.5 7A1.5 1.5 0 0 0 6 8.5V10h16V8.5A1.5 1.5 0 0 0 20.5 7H19v1h-1V7h-8v1H9V7z" /></svg>
              <span>Period</span>
              <ChevronDown />
            </button>
            {openFilter === 'period' && (
              <div className="absolute left-0 top-full z-40 mt-1.5 w-[230px] rounded-[12px] border border-[#ebebeb] bg-white p-2 shadow-[0_8px_28px_rgba(0,0,0,0.12)] text-[14px]">
                <div className="px-2.5 py-1.5 font-semibold text-[#000000]">Period</div>
                {([
                  ['today', 'Today'],
                  ['7d', 'Last 7 days'],
                  ['30d', 'Last 30 days'],
                  ['90d', 'Last 90 days'],
                  ['365d', 'Last 365 days'],
                  ['ytd', 'Year to date'],
                  ['all', 'Entire history'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => { setPeriodFilter(id); setOpenFilter(null); }}
                    className={cn('flex w-full items-center justify-between rounded-[8px] px-2.5 py-1.5 text-left cursor-pointer', periodFilter === id ? 'bg-[#222222] text-white' : 'text-[#000000] hover:bg-[#f2f2f2]')}
                  >
                    <span>{label}</span>
                    {id === 'all' && <span className={cn('text-[11.5px]', periodFilter === 'all' ? 'text-white/80' : 'text-[#787b86]')}>Default</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Tags filter popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => { setOpenFilter(openFilter === 'tags' ? null : 'tags'); setFilterSearch(''); }}
              className={cn('flex h-[34px] items-center gap-1 rounded-[8px] border border-[#ebebeb] px-2.5 text-[16px] font-normal cursor-pointer transition-colors', openFilter === 'tags' || tagFilter !== 'all' ? 'bg-[#f2f2f2] text-[#000000]' : 'bg-white text-[#707070] hover:bg-[#f2f2f2]')}
            >
              <span>{tagFilter === 'all' ? 'Tags' : tagFilter}</span>
              <ChevronDown />
            </button>
            {openFilter === 'tags' && (() => {
              const allTagList = [...new Set([...customTags, ...tags.filter((t) => t !== 'all')])];
              const shown = allTagList.filter((t) => t.toLowerCase().includes(filterSearch.trim().toLowerCase()));
              const dotCol = (t: string) => t.toLowerCase().includes('break') ? '#f23645' : t.toLowerCase().includes('pull') ? '#2962ff' : '#089981';
              return (
                <div className="absolute left-0 top-full z-40 mt-1.5 w-[228px] rounded-[12px] border border-[#ebebeb] bg-white p-2 shadow-[0_8px_28px_rgba(0,0,0,0.12)] text-[14px]">
                  <div className="flex items-center justify-between px-2 py-1">
                    <span className="font-semibold text-[#000000]">Tags</span>
                    {tagFilter !== 'all' && <button type="button" onClick={() => setTagFilter('all')} className="text-[12px] text-[#787b86] hover:text-[#f23645] cursor-pointer">Clear</button>}
                  </div>
                  <input
                    autoFocus
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && filterSearch.trim()) {
                        const nt = filterSearch.trim();
                        setCustomTags((prev) => (prev.includes(nt) ? prev : [...prev, nt]));
                        setTagFilter(nt);
                        setFilterSearch('');
                      }
                    }}
                    placeholder="Search or add a tag"
                    className="my-1 h-[36px] w-full rounded-[8px] border border-[#e0e3eb] px-3 text-[14.5px] outline-none placeholder:text-[#787b86]"
                  />
                  <div className="max-h-[200px] overflow-y-auto space-y-0.5">
                    {shown.map((t) => (
                      <button key={t} type="button" onClick={() => { setTagFilter(tagFilter === t ? 'all' : t); setOpenFilter(null); }} className="flex w-full items-center gap-2.5 rounded-[7px] px-2 py-1.5 text-left hover:bg-[#f2f2f2] cursor-pointer">
                        <span className={cn('flex h-[16px] w-[16px] items-center justify-center rounded-[4px] border text-[10px]', tagFilter === t ? 'border-[#1a1a1a] bg-[#1a1a1a] text-white' : 'border-[#b2b5be]')}>{tagFilter === t ? '✓' : ''}</span>
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: dotCol(t) }} />
                        <span>{t}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Symbol filter popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => { setOpenFilter(openFilter === 'symbol' ? null : 'symbol'); setFilterSearch(''); }}
              className={cn('flex h-[34px] items-center gap-1 rounded-[8px] border border-[#ebebeb] px-2.5 text-[16px] font-normal cursor-pointer transition-colors', openFilter === 'symbol' || symbolFilter !== 'all' ? 'bg-[#f2f2f2] text-[#000000]' : 'bg-white text-[#707070] hover:bg-[#f2f2f2]')}
            >
              <span>{symbolFilter === 'all' ? 'Symbol' : symbolFilter}</span>
              <ChevronDown />
            </button>
            {openFilter === 'symbol' && (
              <div className="absolute left-0 top-full z-40 mt-1.5 w-[238px] rounded-[12px] border border-[#ebebeb] bg-white p-2 shadow-[0_8px_28px_rgba(0,0,0,0.12)] text-[14px]">
                <div className="flex items-center justify-between px-2 py-1">
                  <span className="font-semibold text-[#000000]">Symbol</span>
                  <button type="button" onClick={() => setSymbolFilter('all')} title="Clear" className="text-[#5d606b] hover:text-[#f23645] cursor-pointer">🗑</button>
                </div>
                <input autoFocus value={filterSearch} onChange={(e) => setFilterSearch(e.target.value)} placeholder="Search" className="my-1 h-[36px] w-full rounded-[8px] border border-[#e0e3eb] px-3 text-[14.5px] outline-none placeholder:text-[#787b86]" />
                <div className="max-h-[220px] overflow-y-auto space-y-0.5">
                  {symbols.filter((s) => s !== 'all' && s.toLowerCase().includes(filterSearch.trim().toLowerCase())).map((s) => (
                    <button key={s} type="button" onClick={() => { setSymbolFilter(symbolFilter === s ? 'all' : s); setOpenFilter(null); }} className="flex w-full items-center gap-2.5 rounded-[7px] px-2 py-1.5 text-left hover:bg-[#f2f2f2] cursor-pointer">
                      <span className={cn('flex h-[16px] w-[16px] items-center justify-center rounded-[4px] border text-[10px]', symbolFilter === s ? 'border-[#1a1a1a] bg-[#1a1a1a] text-white' : 'border-[#b2b5be]')}>{symbolFilter === s ? '✓' : ''}</span>
                      <span className="font-medium">{s}</span>
                    </button>
                  ))}
                  {symbols.length <= 1 && <div className="px-2 py-2 text-[12.5px] text-[#787b86]">No traded symbols yet</div>}
                </div>
              </div>
            )}
          </div>

          {/* Side filter popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenFilter(openFilter === 'side' ? null : 'side')}
              className={cn('flex h-[34px] items-center gap-1 rounded-[8px] border border-[#ebebeb] px-2.5 text-[16px] font-normal cursor-pointer transition-colors', openFilter === 'side' || sideFilter !== 'all' ? 'bg-[#f2f2f2] text-[#000000]' : 'bg-white text-[#707070] hover:bg-[#f2f2f2]')}
            >
              <span>{sideFilter === 'all' ? 'Side' : sideFilter === 'buy' ? 'Long' : 'Short'}</span>
              <ChevronDown />
            </button>
            {openFilter === 'side' && (
              <div className="absolute left-0 top-full z-40 mt-1.5 w-[180px] rounded-[12px] border border-[#ebebeb] bg-white p-2 shadow-[0_8px_28px_rgba(0,0,0,0.12)] text-[14px]">
                <div className="flex items-center justify-between border-b border-[#f0f3fa] px-2 pb-1.5 mb-1">
                  <span className="font-semibold text-[#000000]">Side</span>
                  <button type="button" onClick={() => setSideFilter('all')} title="Clear" className="text-[#5d606b] hover:text-[#f23645] cursor-pointer">🗑</button>
                </div>
                {([['buy', 'Long'], ['sell', 'Short']] as const).map(([id, label]) => (
                  <button key={id} type="button" onClick={() => { setSideFilter(sideFilter === id ? 'all' : id); setOpenFilter(null); }} className={cn('flex w-full items-center rounded-[7px] px-2.5 py-1.5 text-left cursor-pointer', sideFilter === id ? 'bg-[#f2f2f2] font-semibold' : 'hover:bg-[#f2f2f2]')}>
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Status filter popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenFilter(openFilter === 'status' ? null : 'status')}
              className={cn('flex h-[34px] items-center gap-1 rounded-[8px] border border-[#ebebeb] px-2.5 text-[16px] font-normal cursor-pointer transition-colors', openFilter === 'status' || statusFilter !== 'all' ? 'bg-[#f2f2f2] text-[#000000]' : 'bg-white text-[#707070] hover:bg-[#f2f2f2]')}
            >
              <span>{statusFilter === 'all' ? 'Status' : statusFilter === 'win' ? 'Win' : 'Loss'}</span>
              <ChevronDown />
            </button>
            {openFilter === 'status' && (
              <div className="absolute left-0 top-full z-40 mt-1.5 w-[180px] rounded-[12px] border border-[#ebebeb] bg-white p-2 shadow-[0_8px_28px_rgba(0,0,0,0.12)] text-[14px]">
                <div className="flex items-center justify-between border-b border-[#f0f3fa] px-2 pb-1.5 mb-1">
                  <span className="font-semibold text-[#000000]">Status</span>
                  <button type="button" onClick={() => setStatusFilter('all')} title="Clear" className="text-[#5d606b] hover:text-[#f23645] cursor-pointer">🗑</button>
                </div>
                {([['open', 'Open'], ['win', 'Win'], ['loss', 'Loss'], ['even', 'Breakeven']] as const).map(([id, label]) => {
                  const active = statusFilter === id;
                  return (
                    <button key={id} type="button" onClick={() => { if (id === 'win' || id === 'loss') setStatusFilter(active ? 'all' : id); setOpenFilter(null); }} className="flex w-full items-center gap-2.5 rounded-[7px] px-2 py-1.5 text-left hover:bg-[#f2f2f2] cursor-pointer">
                      <span className={cn('flex h-[16px] w-[16px] items-center justify-center rounded-[4px] border text-[10px]', active ? 'border-[#1a1a1a] bg-[#1a1a1a] text-white' : 'border-[#b2b5be]')}>{active ? '✓' : ''}</span>
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Rating filter popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => { setOpenFilter(openFilter === 'rating' ? null : 'rating'); setFilterSearch(''); }}
              className={cn('flex h-[34px] items-center gap-1 rounded-[8px] border border-[#ebebeb] px-2.5 text-[16px] font-normal cursor-pointer transition-colors', openFilter === 'rating' || ratingFilter !== 'all' ? 'bg-[#f2f2f2] text-[#000000]' : 'bg-white text-[#707070] hover:bg-[#f2f2f2]')}
            >
              <span>{ratingFilter === 'all' ? 'Rating' : `${ratingFilter}★`}</span>
              <ChevronDown />
            </button>
            {openFilter === 'rating' && (
              <div className="absolute left-0 top-full z-40 mt-1.5 w-[200px] rounded-[12px] border border-[#ebebeb] bg-white p-2 shadow-[0_8px_28px_rgba(0,0,0,0.12)] text-[14px]">
                <div className="flex items-center justify-between px-2 py-1">
                  <span className="font-semibold text-[#000000]">Rating</span>
                  <button type="button" onClick={() => setRatingFilter('all')} title="Clear" className="text-[#5d606b] hover:text-[#f23645] cursor-pointer">🗑</button>
                </div>
                <input autoFocus value={filterSearch} onChange={(e) => setFilterSearch(e.target.value)} placeholder="Search" className="my-1 h-[36px] w-full rounded-[8px] border border-[#e0e3eb] px-3 text-[14.5px] outline-none placeholder:text-[#787b86]" />
                {([['0', 'No rating'], ['1', '1 star'], ['2', '2 stars'], ['3', '3 stars'], ['4', '4 stars'], ['5', '5 stars']] as const).filter(([, l]) => l.toLowerCase().includes(filterSearch.trim().toLowerCase())).map(([id, label]) => (
                  <button key={id} type="button" onClick={() => { setRatingFilter(ratingFilter === id ? 'all' : id); setOpenFilter(null); }} className="flex w-full items-center gap-2.5 rounded-[7px] px-2 py-1.5 text-left hover:bg-[#f2f2f2] cursor-pointer">
                    <span className={cn('flex h-[16px] w-[16px] items-center justify-center rounded-[4px] border text-[10px]', ratingFilter === id ? 'border-[#1a1a1a] bg-[#1a1a1a] text-white' : 'border-[#b2b5be]')}>{ratingFilter === id ? '✓' : ''}</span>
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* + Filters menu (with Holding time / Day of week / Time of day subviews) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => { setOpenFilter(openFilter === 'plus' ? null : 'plus'); setPlusView('root'); setFilterSearch(''); }}
              title="Filters"
              className={cn('flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[#ebebeb] text-[#000000] cursor-pointer', openFilter === 'plus' ? 'bg-[#f2f2f2]' : 'bg-white hover:bg-[#f2f2f2]')}
            >
              <svg viewBox="0 0 28 28" width="20" height="20"><path fill="currentColor" d="M13.9 14.1V22h1.2v-7.9H23v-1.2h-7.9V5h-1.2v7.9H6v1.2h7.9Z" /></svg>
            </button>
            {openFilter === 'plus' && (
              <div className="absolute left-0 top-full z-40 mt-1.5 w-[228px] rounded-[12px] border border-[#ebebeb] bg-white p-2 shadow-[0_8px_28px_rgba(0,0,0,0.12)] text-[14px]">
                {plusView === 'root' && (
                  <>
                    <div className="px-2 py-1 font-semibold text-[#000000]">Filters</div>
                    <input autoFocus value={filterSearch} onChange={(e) => setFilterSearch(e.target.value)} placeholder="Search" className="my-1 h-[34px] w-full rounded-[8px] border border-[#2962ff] px-2.5 text-[13.5px] outline-none" />
                    {[
                      { label: 'Period', go: () => setOpenFilter('period') },
                      { label: 'Tags', go: () => setOpenFilter('tags') },
                      { label: 'Symbol', go: () => setOpenFilter('symbol') },
                      { label: 'Side', go: () => setOpenFilter('side') },
                      { label: 'Status', go: () => setOpenFilter('status') },
                      { label: 'Rating', go: () => setOpenFilter('rating') },
                      { label: 'Holding time', go: () => setPlusView('holding') },
                      { label: 'Day of week', go: () => setPlusView('dow') },
                      { label: 'Time of day', go: () => setPlusView('tod') },
                    ].filter((x) => x.label.toLowerCase().includes(filterSearch.trim().toLowerCase())).map((x) => (
                      <button key={x.label} type="button" onClick={x.go} className="flex w-full items-center rounded-[7px] px-2.5 py-1.5 text-left text-[#000000] hover:bg-[#f2f2f2] cursor-pointer">
                        {x.label}
                      </button>
                    ))}
                    <div className="my-1 border-t border-[#f0f3fa]" />
                    <button type="button" onClick={() => { setOpenFilter(null); setAddOpen(true); }} className="flex w-full items-center rounded-[7px] px-2.5 py-1.5 text-left font-medium text-[#2962ff] hover:bg-[#f2f2f2] cursor-pointer">
                      + Log trade
                    </button>
                  </>
                )}
                {plusView === 'holding' && (
                  <>
                    <button type="button" onClick={() => setPlusView('root')} className="mb-1 flex w-full items-center gap-1.5 border-b border-[#f0f3fa] px-2 pb-1.5 font-semibold text-[#000000] cursor-pointer">
                      <span>‹</span><span>Holding time</span>
                    </button>
                    {([['intraday', 'Intraday'], ['multiday', 'Multiday']] as const).map(([id, label]) => (
                      <button key={id} type="button" onClick={() => { setHoldingFilter(holdingFilter === id ? 'all' : id); setOpenFilter(null); }} className={cn('flex w-full items-center rounded-[7px] px-2.5 py-1.5 text-left cursor-pointer', holdingFilter === id ? 'bg-[#f2f2f2] font-semibold' : 'hover:bg-[#f2f2f2]')}>
                        {label}
                      </button>
                    ))}
                  </>
                )}
                {plusView === 'dow' && (
                  <>
                    <button type="button" onClick={() => setPlusView('root')} className="mb-1 flex w-full items-center gap-1.5 border-b border-[#f0f3fa] px-2 pb-1.5 font-semibold text-[#000000] cursor-pointer">
                      <span>‹</span><span>Day of week</span>
                    </button>
                    {[['Monday', 1], ['Tuesday', 2], ['Wednesday', 3], ['Thursday', 4], ['Friday', 5], ['Saturday', 6], ['Sunday', 0]].map(([label, d]) => {
                      const dn = d as number;
                      const active = dowFilter.includes(dn);
                      return (
                        <button key={String(label)} type="button" onClick={() => setDowFilter((prev) => (active ? prev.filter((x) => x !== dn) : [...prev, dn]))} className="flex w-full items-center gap-2.5 rounded-[7px] px-2 py-1.5 text-left hover:bg-[#f2f2f2] cursor-pointer">
                          <span className={cn('flex h-[16px] w-[16px] items-center justify-center rounded-[4px] border text-[10px]', active ? 'border-[#1a1a1a] bg-[#1a1a1a] text-white' : 'border-[#b2b5be]')}>{active ? '✓' : ''}</span>
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </>
                )}
                {plusView === 'tod' && (
                  <>
                    <button type="button" onClick={() => setPlusView('root')} className="mb-1 flex w-full items-center gap-1.5 border-b border-[#f0f3fa] px-2 pb-1.5 font-semibold text-[#000000] cursor-pointer">
                      <span>‹</span><span>Time of day</span>
                    </button>
                    <div className="max-h-[240px] overflow-y-auto space-y-0.5">
                      {Array.from({ length: 24 }, (_, h) => {
                        const fmt = (hr: number) => `${hr % 12 === 0 ? 12 : hr % 12}:00 ${hr < 12 ? 'AM' : 'PM'}`;
                        const active = todFilter.includes(h);
                        return (
                          <button key={h} type="button" onClick={() => setTodFilter((prev) => (active ? prev.filter((x) => x !== h) : [...prev, h]))} className="flex w-full items-center gap-2.5 rounded-[7px] px-2 py-1.5 text-left hover:bg-[#f2f2f2] cursor-pointer">
                            <span className={cn('flex h-[16px] w-[16px] items-center justify-center rounded-[4px] border text-[10px]', active ? 'border-[#1a1a1a] bg-[#1a1a1a] text-white' : 'border-[#b2b5be]')}>{active ? '✓' : ''}</span>
                            <span>{fmt(h)} - {fmt((h + 1) % 24)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* ··· More menu (Reset / Remove all filters) */}
          <div className="relative">
            <button
              type="button"
              title="More options"
              onClick={() => setOpenFilter(openFilter === 'more' ? null : 'more')}
              className={cn('flex h-[34px] w-[34px] items-center justify-center rounded-[8px] text-[#000000] cursor-pointer', openFilter === 'more' ? 'bg-[#f2f2f2]' : 'hover:bg-[#f2f2f2]')}
            >
              <svg viewBox="0 0 18 18" width="18" height="18"><path fill="currentColor" fillRule="evenodd" d="M3 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm0 1a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm6-1a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm0 1a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm7-2a1 1 0 1 1-2 0 1 1 0 0 1 2 0zm1 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0z" /></svg>
            </button>
            {openFilter === 'more' && (
              <div className="absolute left-0 top-full z-40 mt-1.5 w-[196px] rounded-[12px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_8px_28px_rgba(0,0,0,0.12)] text-[14px]">
                <button
                  type="button"
                  onClick={() => {
                    setPeriodFilter('all');
                    setSymbolFilter('all');
                    setSideFilter('all');
                    setStatusFilter('all');
                    setTagFilter('all');
                    setRatingFilter('all');
                    setHoldingFilter('all');
                    setDowFilter([]);
                    setTodFilter([]);
                    setOpenFilter(null);
                  }}
                  className="flex w-full items-center rounded-[7px] px-2.5 py-1.5 text-left text-[#707070] hover:bg-[#f2f2f2] hover:text-[#000000] cursor-pointer"
                >
                  Reset all filters
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPeriodFilter('all');
                    setSymbolFilter('all');
                    setSideFilter('all');
                    setStatusFilter('all');
                    setTagFilter('all');
                    setRatingFilter('all');
                    setHoldingFilter('all');
                    setDowFilter([]);
                    setTodFilter([]);
                    setOpenFilter(null);
                  }}
                  className="flex w-full items-center rounded-[7px] px-2.5 py-1.5 text-left text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                >
                  Remove all filters
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Split */}
      <div className="flex flex-1 min-h-0">
        {/* Left Nav Sidebar */}
        <aside
          className={cn(
            'flex shrink-0 flex-col justify-between border-r border-[#f0f3fa] p-3 transition-all',
            sidebarCollapsed ? 'w-[66px]' : 'w-[178px]',
          )}
        >
          <div className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => setTab(item.id)}
                className={cn(
                  'flex h-[44px] w-full items-center gap-2.5 rounded-[10px] text-[16px] text-[#000000] cursor-pointer transition-colors',
                  sidebarCollapsed ? 'justify-center px-0' : 'pl-[12px] pr-[16px]',
                  tab === item.id
                    ? 'bg-[#f2f2f2] font-semibold'
                    : 'font-normal hover:bg-[#f2f2f2]',
                )}
              >
                {item.icon}
                {!sidebarCollapsed && <span>{item.label}</span>}
              </button>
            ))}
          </div>
          <button
            type="button"
            title="Collapse sidebar"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="flex h-[40px] w-[42px] items-center justify-center rounded-[8px] px-[11px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
          >
            <svg viewBox="0 0 28 28" width="26" height="26" fill="none">
              <path
                fill="currentColor"
                d="M20.5 5.5A2.5 2.5 0 0 1 23 8v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 5 19V8a2.5 2.5 0 0 1 2.5-2.5zm-13 1A1.5 1.5 0 0 0 6 8v11a1.5 1.5 0 0 0 1.5 1.5H8v-14zm1.5 14h11.5A1.5 1.5 0 0 0 22 19V8a1.5 1.5 0 0 0-1.5-1.5H9z"
              />
            </svg>
          </button>
        </aside>

        {/* Body */}
        <main
          className="flex-1 overflow-y-auto p-5 space-y-4 scroll-smooth"
          onScroll={(e) => {
            if (tab !== 'analytics') return;
            const top = e.currentTarget.scrollTop;
            const ids = ['risk', 'trades', 'performance', 'overview'] as const;
            for (const id of ids) {
              const el = document.getElementById(`sec-${id}`);
              if (el && el.offsetTop - 160 <= top) {
                setOverviewSection(id);
                break;
              }
            }
          }}
        >
          {tab === 'analytics' && (
            <>
              <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5">
                <div className="mb-3 flex items-start justify-between">
                  <div>
                    <div className="text-[16px] font-bold text-[#000000]">Performance</div>
                    <div className="mt-2 flex items-center gap-1.5 text-[13px]">
                      <span
                        className={cn(
                          'h-2.5 w-2.5 rounded-full',
                          (activePt?.val ?? stats.netPnl) >= 0 ? 'bg-[#089981]' : 'bg-[#f23645]',
                        )}
                      />
                      <span className="text-[#000000]">Cumulative PnL</span>
                      <span
                        className={cn(
                          'font-medium tabular-nums',
                          (activePt?.val ?? stats.netPnl) >= 0 ? 'text-[#089981]' : 'text-[#f23645]',
                        )}
                      >
                        {(activePt?.val ?? stats.netPnl) >= 0 ? '+' : '−'}
                        {Math.abs(activePt?.val ?? stats.netPnl).toFixed(2)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    title="Enter advanced mode"
                    onClick={() => setShowMetrics((v) => !v)}
                    className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#ebebeb] text-[#5d606b] hover:bg-[#f2f2f2] cursor-pointer"
                  >
                    <svg viewBox="0 0 18 18" width="16" height="16" fill="none">
                      <path fill="currentColor" d="M3 15h5v1H2v-6h1zm13-7h-1V3h-5V2h6z" />
                    </svg>
                  </button>
                </div>

                {stats.curve.length === 0 ? (
                  <div className="flex h-[320px] items-center justify-center text-[13.5px] text-[#787b86]">
                    No closed trades logged yet. Close a paper trade or click <strong className="mx-1">+</strong> to log one.
                  </div>
                ) : (
                  <div
                    className="relative w-full select-none cursor-crosshair"
                    onMouseMove={(e) => {
                      const r = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(
                        0,
                        Math.min(1, (e.clientX - r.left) / Math.max(1, r.width - 78)),
                      );
                      setHoverIdx(Math.round(ratio * Math.max(0, stats.curve.length - 1)));
                    }}
                    onMouseLeave={() => setHoverIdx(null)}
                  >
                    <div className="relative h-[320px] w-full">
                      <svg
                        viewBox="0 0 1000 100"
                        preserveAspectRatio="none"
                        className="h-full w-[calc(100%-78px)] overflow-visible"
                      >
                        {/* Subtle dotted horizontal gridlines */}
                        {[15, 35, 55, 75, 90].map((gy) => (
                          <line
                            key={gy}
                            x1="0"
                            y1={gy}
                            x2="1000"
                            y2={gy}
                            stroke="#f0f3fa"
                            strokeDasharray="2 2"
                            strokeWidth="0.8"
                            vectorEffect="non-scaling-stroke"
                          />
                        ))}
                        {/* Zero baseline */}
                        <line
                          x1="0"
                          y1={zeroY}
                          x2="1000"
                          y2={zeroY}
                          stroke="#b2b5be"
                          strokeWidth="0.8"
                          vectorEffect="non-scaling-stroke"
                        />
                        {/* Soft green/red area fills between curve and zero */}
                        {stats.curve.slice(1).map((p, i) => {
                          const prev = stats.curve[i];
                          const x1 = (i / Math.max(1, stats.curve.length - 1)) * 1000;
                          const x2 = ((i + 1) / Math.max(1, stats.curve.length - 1)) * 1000;
                          const fill = p.val >= 0 ? 'rgba(8,153,129,0.09)' : 'rgba(242,54,69,0.09)';
                          return (
                            <polygon
                              key={`fill-${i}`}
                              points={`${x1},${zeroY} ${x1},${yOf(prev.val)} ${x2},${yOf(p.val)} ${x2},${zeroY}`}
                              fill={fill}
                            />
                          );
                        })}
                        {/* Green/red line segments */}
                        {stats.curve.slice(1).map((p, i) => {
                          const prev = stats.curve[i];
                          const x1 = (i / Math.max(1, stats.curve.length - 1)) * 1000;
                          const x2 = ((i + 1) / Math.max(1, stats.curve.length - 1)) * 1000;
                          return (
                            <line
                              key={`seg-${i}`}
                              x1={x1}
                              y1={yOf(prev.val)}
                              x2={x2}
                              y2={yOf(p.val)}
                              stroke={p.val >= 0 ? '#089981' : '#f23645'}
                              strokeWidth="1.6"
                              vectorEffect="non-scaling-stroke"
                            />
                          );
                        })}
                        {/* Vertical crosshair on hover */}
                        {hoverIdx != null && activePt && (
                          <line
                            x1={(hoverIdx / Math.max(1, stats.curve.length - 1)) * 1000}
                            y1="0"
                            x2={(hoverIdx / Math.max(1, stats.curve.length - 1)) * 1000}
                            y2="100"
                            stroke="#9598a1"
                            strokeWidth="0.9"
                            vectorEffect="non-scaling-stroke"
                          />
                        )}
                      </svg>
                      {/* Circular trade nodes (HTML overlay so dots stay perfectly round) */}
                      {stats.curve.length <= 80 && (
                        <div className="pointer-events-none absolute inset-y-0 left-0 w-[calc(100%-78px)]">
                          {stats.curve.map((p, i) => {
                            const leftPct = (i / Math.max(1, stats.curve.length - 1)) * 100;
                            const topPct = yOf(p.val);
                            const isActive = i === activeIdx;
                            return (
                              <span
                                key={`pt-${i}`}
                                style={{
                                  left: `${leftPct}%`,
                                  top: `${topPct}%`,
                                  backgroundColor: p.val >= 0 ? '#089981' : '#f23645',
                                }}
                                className={cn(
                                  'absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white transition-transform',
                                  isActive ? 'h-2.5 w-2.5 scale-125' : 'h-2 w-2',
                                )}
                              />
                            );
                          })}
                        </div>
                      )}
                      {/* Right price axis (78px wide, matching TV 80px) */}
                      <div className="pointer-events-none absolute inset-y-0 right-0 flex w-[74px] flex-col justify-between py-1 pl-2 text-left text-[11px] text-[#5d606b] tabular-nums">
                        <span>{curveMax.toFixed(0)}</span>
                        <span>0</span>
                        <span>{curveMin.toFixed(2)}</span>
                      </div>
                      {activePt && (
                        <div
                          className="pointer-events-none absolute right-0 rounded-[4px] px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums"
                          style={{
                            top: `${Math.min(88, Math.max(4, yOf(activePt.val)))}%`,
                            transform: 'translateY(-50%)',
                            backgroundColor: activePt.val >= 0 ? '#089981' : '#f23645',
                          }}
                        >
                          {activePt.val >= 0 ? '' : '−'}
                          {Math.abs(activePt.val).toFixed(2)}
                        </div>
                      )}
                    </div>
                    {/* Bottom time axis (40px tall, matching TV 46px) + dark crosshair date pill */}
                    <div className="relative flex h-[38px] w-[calc(100%-78px)] items-center justify-between pt-2 text-[11px] text-[#5d606b] tabular-nums">
                      {[0, 0.25, 0.5, 0.75, 1].map((r) => {
                        const pt = stats.curve[Math.round(r * Math.max(0, stats.curve.length - 1))];
                        if (!pt) return null;
                        return (
                          <span key={r}>
                            {new Date(pt.time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                          </span>
                        );
                      })}
                      {hoverIdx != null && activePt && (
                        <div
                          className="pointer-events-none absolute top-1 z-20 -translate-x-1/2 rounded-[6px] bg-[#262626] px-2.5 py-1 text-[11px] font-medium text-white whitespace-nowrap shadow-md"
                          style={{ left: `${Math.max(12, Math.min(88, (hoverIdx / Math.max(1, stats.curve.length - 1)) * 100))}%` }}
                        >
                          {new Date(activePt.time).toLocaleString(undefined, { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 min-[540px]:grid-cols-4">
                <div className="rounded-[12px] border border-[#ebebeb] p-4">
                  <div className="text-[14px] font-normal text-[#000000]">Net PnL</div>
                  <div
                    className={cn(
                      'mt-1 text-[18px] font-bold tabular-nums',
                      stats.netPnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]',
                    )}
                  >
                    {stats.netPnl >= 0 ? '+' : '−'}
                    {Math.abs(stats.netPnl).toFixed(2)}{' '}
                    <span className="text-[11px] font-normal">USD</span>
                  </div>
                </div>
                <div className="rounded-[12px] border border-[#ebebeb] p-4">
                  <div className="text-[14px] font-normal text-[#000000]">Max drawdown</div>
                  <div className="mt-1 text-[18px] font-bold tabular-nums text-[#000000]">
                    {stats.maxDd.toFixed(2)}{' '}
                    <span className="text-[11px] font-normal text-[#707070]">USD</span>
                  </div>
                </div>
                <div className="rounded-[12px] border border-[#ebebeb] p-4">
                  <div className="text-[14px] font-normal text-[#000000]">Profitable trades</div>
                  <div className="mt-1 text-[18px] font-bold tabular-nums text-[#000000]">
                    {stats.winRate.toFixed(2)}%{' '}
                    <span className="text-[13px] font-normal text-[#707070]">
                      {stats.wins}/{stats.total}
                    </span>
                  </div>
                </div>
                <div className="rounded-[12px] border border-[#ebebeb] p-4">
                  <div className="text-[14px] font-normal text-[#000000]">Profit factor</div>
                  <div className="mt-1 text-[18px] font-bold tabular-nums text-[#000000]">
                    {stats.pf.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowMetrics((v) => !v)}
                  className="flex h-[34px] items-center justify-center gap-1 rounded-[8px] pl-[11px] pr-[7px] text-[14px] font-normal text-[#000000] transition-colors hover:bg-[#f2f2f2] cursor-pointer"
                >
                  <span>All metrics</span>
                  <svg
                    viewBox="0 0 18 18"
                    width="14"
                    height="14"
                    className={cn('transition-transform', showMetrics && 'rotate-180')}
                  >
                    <path fill="currentColor" d="m4.67 7.38.66-.76L9 9.84l3.67-3.22.66.76L9 11.16 4.67 7.38Z" />
                  </svg>
                </button>
              </div>
              {showMetrics && (
                <div className="rounded-[12px] border border-[#ebebeb] bg-white p-6">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-[16px] font-bold text-[#000000]">Metrics</h3>
                    <button
                      type="button"
                      onClick={() => setAddOpen(true)}
                      className="flex h-[34px] items-center gap-1.5 rounded-[8px] border border-[#ebebeb] bg-white px-3.5 text-[13.5px] font-normal text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                    >
                      <span>+ Add metric</span>
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full table-fixed text-[14px] tabular-nums">
                      <thead>
                        <tr className="text-[13px] text-[#707070]">
                          <th className="py-2 text-left font-normal" />
                          <th className="w-[120px] py-2 pr-4 text-right font-normal">All</th>
                          <th className="w-[120px] py-2 pr-4 text-right font-normal">Long</th>
                          <th className="w-[120px] py-2 pr-2 text-right font-normal">Short</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          {
                            label: 'Net profit',
                            all: (
                              <span className={stats.netPnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}>
                                {stats.netPnl >= 0 ? '+' : '−'}{Math.abs(stats.netPnl).toFixed(2)} <span className="text-[11px]">USD</span>
                              </span>
                            ),
                            long: (
                              <span className={stats.long.netPnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}>
                                {stats.long.netPnl >= 0 ? '+' : '−'}{Math.abs(stats.long.netPnl).toFixed(2)} <span className="text-[11px]">USD</span>
                              </span>
                            ),
                            short: (
                              <span className={stats.short.netPnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}>
                                {stats.short.netPnl >= 0 ? '+' : '−'}{Math.abs(stats.short.netPnl).toFixed(2)} <span className="text-[11px]">USD</span>
                              </span>
                            ),
                          },
                          {
                            label: 'Max drawdown',
                            all: <span className="text-[#f23645]">−{stats.maxDd.toFixed(2)} <span className="text-[11px]">USD</span></span>,
                            long: null,
                            short: null,
                          },
                          {
                            label: 'Win rate',
                            all: `${stats.winRate.toFixed(2)}%`,
                            long: `${stats.long.winRate.toFixed(2)}%`,
                            short: `${stats.short.winRate.toFixed(2)}%`,
                          },
                          {
                            label: 'Profit factor',
                            all: stats.pf.toFixed(3),
                            long: stats.long.pf.toFixed(3),
                            short: stats.short.pf.toFixed(3),
                          },
                          {
                            label: 'Total trades',
                            all: stats.total,
                            long: stats.long.total,
                            short: stats.short.total,
                          },
                          {
                            label: 'Commission',
                            all: '0.0%',
                            long: '0.0%',
                            short: '0.0%',
                          },
                          {
                            label: 'Annualized return (CAGR)',
                            all: '—',
                            long: null,
                            short: null,
                          },
                          {
                            label: 'Average holding time',
                            all: stats.avgHoldText,
                            long: stats.long.avgHoldText,
                            short: stats.short.avgHoldText,
                          },
                          {
                            label: 'Average win',
                            all: <span className="text-[#089981]">+{stats.avgWin.toFixed(2)} <span className="text-[11px]">USD</span></span>,
                            long: <span className="text-[#089981]">+{stats.long.avgWin.toFixed(2)} <span className="text-[11px]">USD</span></span>,
                            short: <span className="text-[#089981]">+{stats.short.avgWin.toFixed(2)} <span className="text-[11px]">USD</span></span>,
                          },
                          {
                            label: 'Average loss',
                            all: <span className="text-[#f23645]">−{stats.avgLoss.toFixed(2)} <span className="text-[11px]">USD</span></span>,
                            long: <span className="text-[#f23645]">−{stats.long.avgLoss.toFixed(2)} <span className="text-[11px]">USD</span></span>,
                            short: <span className="text-[#f23645]">−{stats.short.avgLoss.toFixed(2)} <span className="text-[11px]">USD</span></span>,
                          },
                        ].map((row) => (
                          <tr key={row.label} className="border-t border-[#f0f3fa] hover:bg-[#f2f2f2] transition-colors">
                            <td className="py-3.5 pl-2 font-normal text-[#000000]">{row.label}</td>
                            <td className="py-3.5 pr-4 text-right font-normal text-[#000000]">{row.all}</td>
                            <td className="py-3.5 pr-4 text-right font-normal text-[#000000]">{row.long}</td>
                            <td className="py-3.5 pr-2 text-right font-normal text-[#000000]">{row.short}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Sticky Floating Glassmorphic Pill Bar (scrolls with page & tracks active section) */}
              <div className="sticky top-3 z-20 flex justify-center pointer-events-none">
                <div
                  className="pointer-events-auto inline-flex items-center gap-0.5 rounded-full border border-white/80 bg-white/30 p-1.5 ring-1 ring-black/[0.05] shadow-[0_8px_28px_rgba(0,0,0,0.10),inset_0_1px_1px_rgba(255,255,255,0.95),inset_0_-1px_1px_rgba(255,255,255,0.45)]"
                  style={{
                    backdropFilter: 'blur(28px) saturate(190%)',
                    WebkitBackdropFilter: 'blur(28px) saturate(190%)',
                  }}
                >
                  {([
                    ['overview', 'Overview'],
                    ['performance', 'Performance'],
                    ['trades', 'Trades'],
                    ['risk', 'Risk'],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setOverviewSection(id);
                        document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className={cn(
                        'rounded-full px-4 py-1.5 text-[13.5px] cursor-pointer transition-colors',
                        overviewSection === id
                          ? 'bg-[#1a1a1a] text-white font-semibold shadow-sm'
                          : 'text-[#000000] font-normal hover:bg-white/40',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div id="sec-overview" className="scroll-mt-16 pt-1">
                <h2 className="text-[20px] font-bold text-[#000000]">Overview</h2>
              </div>

              {/* Score Card */}
              {(() => {
                const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
                const pfScore = clamp((stats.pf / 2.5) * 100);
                const ddScore = stats.total === 0 ? 0 : clamp(100 - (stats.maxDd / Math.max(100, stats.grossProfit + stats.grossLoss)) * 140);
                const wlRatio = stats.avgLoss > 0 ? stats.avgWin / stats.avgLoss : stats.avgWin > 0 ? 2 : 0;
                const wlScore = clamp((wlRatio / 2.5) * 100);
                const recFactor = stats.maxDd > 0 ? stats.netPnl / stats.maxDd : stats.netPnl > 0 ? 3 : 0;
                const recScore = clamp((recFactor / 3) * 100);
                const consScore = stats.total === 0 ? 0 : clamp((stats.netPnl > 0 ? 55 : 0) + (stats.winRate - 50));
                const wrScore = clamp(stats.winRate);
                const overall = stats.total === 0 ? 0 : Math.round((pfScore + ddScore + wlScore + recScore + consScore + wrScore) / 6);
                const label = overall >= 70 ? 'Strong' : overall >= 40 ? 'Fair' : 'Weak';
                const labelColor = overall >= 70 ? '#089981' : overall >= 40 ? '#f59e0b' : '#f23645';
                const bars = [
                  { name: 'Profit factor', val: pfScore },
                  { name: 'Max drawdown', val: ddScore },
                  { name: 'Average win/loss ratio', val: wlScore },
                  { name: 'Recovery factor', val: recScore },
                  { name: 'Consistency score', val: consScore },
                  { name: 'Win rate', val: wrScore },
                ];
                return (
                  <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 space-y-5">
                    <div className="flex items-center gap-1.5 text-[16px] font-semibold text-[#000000]">
                      <span>Score</span>
                      <TvInfoIcon />
                    </div>
                    <div className="flex items-center gap-8">
                      <div className="shrink-0">
                        <div className="text-[36px] font-bold leading-none tabular-nums text-[#000000]">{overall}</div>
                        <div className="mt-1.5 text-[13.5px] font-semibold" style={{ color: labelColor }}>{label}</div>
                      </div>
                      <div className="h-[68px] flex-1 border-b border-dashed border-[#f0f3fa] flex items-end gap-1.5 pb-1">
                        {bars.map((b) => (
                          <div key={b.name} className="flex-1 h-full flex items-end"
                            onMouseEnter={(e) => showTip(e, (
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-white tabular-nums">{b.val}</span>
                                <span className="text-white/75">{b.name}</span>
                              </div>
                            ))}
                            onMouseLeave={hideTip}
                          >
                            <div
                              className="w-full rounded-t-[4px] transition-all"
                              style={{
                                height: `${Math.max(4, b.val)}%`,
                                backgroundColor: b.val >= 70 ? 'rgba(8,153,129,0.22)' : b.val >= 40 ? 'rgba(245,158,11,0.22)' : 'rgba(242,54,69,0.22)',
                                borderTop: `2px solid ${b.val >= 70 ? '#089981' : b.val >= 40 ? '#f59e0b' : '#f23645'}`,
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-3">
                      {bars.map((b) => {
                        const c = b.val >= 70 ? '#089981' : b.val >= 40 ? '#f59e0b' : '#f23645';
                        return (
                          <div key={b.name} className="grid grid-cols-[170px_42px_1fr] items-center gap-3 text-[14px]">
                            <span className="font-normal text-[#000000]">{b.name}</span>
                            <span className="text-right font-semibold tabular-nums" style={{ color: c }}>{b.val}</span>
                            <div className="grid grid-cols-3 gap-1">
                              {[0, 33.3, 66.6].map((start) => {
                                const segPct = Math.max(0, Math.min(100, ((b.val - start) / 33.4) * 100));
                                return (
                                  <div key={start} className="h-[7px] overflow-hidden rounded-full bg-[#ebebeb]">
                                    <div className="h-full rounded-full" style={{ width: `${segPct}%`, backgroundColor: c }} />
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Overview Calendar Card */}
              {(() => {
                const viewDate = new Date(calY, calM + calMonthOffset, 1);
                const vy = viewDate.getFullYear();
                const vm = viewDate.getMonth();
                const monthLabel = viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
                const daysCount = new Date(vy, vm + 1, 0).getDate();
                const prevMonthDays = new Date(vy, vm, 0).getDate();
                const firstDow = (new Date(vy, vm, 1).getDay() + 6) % 7; // Mon = 0
                const trailingCount = (7 - ((firstDow + daysCount) % 7)) % 7;
                const map = new Map<number, number>();
                let monthNet = 0;
                for (const t of filtered) {
                  const d = new Date(t.exitTime);
                  if (d.getFullYear() === vy && d.getMonth() === vm) {
                    map.set(d.getDate(), (map.get(d.getDate()) ?? 0) + t.pnl);
                    monthNet += t.pnl;
                  }
                }
                const greenDays = [...map.values()].filter((v) => v >= 0);
                const redDays = [...map.values()].filter((v) => v < 0);
                const avgGreen = greenDays.length ? greenDays.reduce((a, b) => a + b, 0) / greenDays.length : 0;
                const avgRed = redDays.length ? redDays.reduce((a, b) => a + b, 0) / redDays.length : 0;
                return (
                  <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 space-y-3.5">
                    <div className="flex items-center gap-2.5">
                      <button type="button" title="Previous month" onClick={() => setCalMonthOffset((o) => o - 1)} className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer">
                        <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4.5 6.5 9l4.5 4.5" /></svg>
                      </button>
                      <button type="button" title="Next month" onClick={() => setCalMonthOffset((o) => o + 1)} className={cn('flex h-8 w-8 items-center justify-center rounded-[8px] hover:bg-[#f2f2f2] cursor-pointer', calMonthOffset >= 0 ? 'text-[#b8b8b8]' : 'text-[#000000]')}>
                        <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7 4.5 11.5 9 7 13.5" /></svg>
                      </button>
                      <span className="text-[16px] font-bold text-[#000000]">{monthLabel}</span>
                      <span className={cn('text-[14px] font-normal tabular-nums', monthNet >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                        {monthNet >= 0 ? '+' : '−'}{Math.abs(monthNet).toFixed(2)} <span className="text-[11px]">USD</span>
                      </span>
                    </div>
                    <div className="grid grid-cols-7 gap-1.5 text-[12px] text-[#5d606b]">
                      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                        <div key={d} className="px-1">{d}</div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-1.5">
                      {Array.from({ length: firstDow }, (_, i) => (
                        <div key={`prev-${i}`} className="flex h-[54px] flex-col justify-start rounded-[8px] border border-[#f2f2f2] p-2 text-[12.5px] text-[#c0c0c0]">
                          {prevMonthDays - firstDow + i + 1}
                        </div>
                      ))}
                      {Array.from({ length: daysCount }, (_, i) => {
                        const day = i + 1;
                        const v = map.get(day);
                        const isToday = vy === today.getFullYear() && vm === today.getMonth() && day === today.getDate();
                        return (
                          <div
                            key={day}
                            onMouseEnter={(e) => {
                              const dayTrades = filtered.filter((t) => {
                                const dt = new Date(t.exitTime);
                                return dt.getFullYear() === vy && dt.getMonth() === vm && dt.getDate() === day;
                              });
                              if (!dayTrades.length) return;
                              const dLabel = new Date(vy, vm, day).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
                              showTip(e, (
                                <div className="min-w-[150px] space-y-1">
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="flex items-center gap-1.5"><span className={cn('h-2 w-2 rounded-full', (v ?? 0) >= 0 ? 'bg-[#089981]' : 'bg-[#f23645]')} /> Net PnL</span>
                                    <span className={cn('font-semibold tabular-nums', (v ?? 0) >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                      {(v ?? 0) >= 0 ? '+' : '−'}{Math.abs(v ?? 0).toFixed(2)} USD
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-white/80">Trades</span>
                                    <span className="font-semibold tabular-nums">{dayTrades.length}</span>
                                  </div>
                                  <div className="border-t border-white/10 pt-1 text-center text-[11px] text-white/75">{dLabel}</div>
                                </div>
                              ));
                            }}
                            onMouseLeave={hideTip}
                            className={cn(
                              'flex h-[54px] flex-col justify-between rounded-[8px] border p-2 text-[12.5px]',
                              v == null
                                ? 'border-[#f0f3fa] bg-white'
                                : v >= 0
                                  ? 'border-[#d3f0ea] bg-[#dcf3ef]'
                                  : 'border-[#fbdcdc] bg-[#fdecec]',
                            )}
                          >
                            <span className={cn('w-fit leading-none text-[#000000]', isToday ? 'font-bold border-b-2 border-[#000000] pb-0.5' : 'font-normal')}>{day}</span>
                            {v != null && (
                              <span className={cn('text-[11.5px] leading-none font-normal tabular-nums', v >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                {v >= 0 ? '+' : '−'}{Math.abs(v).toFixed(2)}
                              </span>
                            )}
                          </div>
                        );
                      })}
                      {Array.from({ length: trailingCount }, (_, i) => (
                        <div key={`next-${i}`} className="flex h-[54px] flex-col justify-start rounded-[8px] border border-[#f2f2f2] p-2 text-[12.5px] text-[#c0c0c0]">
                          {i + 1}
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 pt-1">
                      <div className="rounded-[10px] bg-[#dcf3ef] px-4 py-2.5">
                        <div className="text-[13px] font-bold text-[#000000]">{greenDays.length} green day{greenDays.length === 1 ? '' : 's'}</div>
                        <div className="mt-0.5 text-[12.5px] text-[#000000]">Average day <span className="font-semibold text-[#089981] tabular-nums">+{avgGreen.toFixed(2)} <span className="text-[10.5px] font-normal">USD</span></span></div>
                      </div>
                      <div className="rounded-[10px] bg-[#fdecec] px-4 py-2.5">
                        <div className="text-[13px] font-bold text-[#000000]">{redDays.length} red day{redDays.length === 1 ? '' : 's'}</div>
                        <div className="mt-0.5 text-[12.5px] text-[#000000]">Average day <span className="font-semibold text-[#f23645] tabular-nums">−{Math.abs(avgRed).toFixed(2)} <span className="text-[10.5px] font-normal">USD</span></span></div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Trading Activity 12-Month Heatmap */}
              {(() => {
                const dayBuckets = new Map<string, { pnl: number; wins: number; count: number }>();
                for (const t of filtered) {
                  const d = new Date(t.exitTime);
                  const k = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
                  const cur = dayBuckets.get(k) ?? { pnl: 0, wins: 0, count: 0 };
                  cur.pnl += t.pnl;
                  cur.wins += t.pnl >= 0 ? 1 : 0;
                  cur.count += 1;
                  dayBuckets.set(k, cur);
                }
                const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                return (
                  <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[16px] font-semibold text-[#000000]">
                        <span>Trading activity</span>
                        <TvInfoIcon />
                      </div>
                      <div className="inline-flex rounded-[8px] bg-[#f2f2f2] p-0.5 text-[12.5px]">
                        {([
                          ['pnl', 'Net PnL'],
                          ['winrate', 'Win rate'],
                          ['trades', 'Trades'],
                        ] as const).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setActivityMode(id)}
                            className={cn(
                              'rounded-[6px] px-3 py-1 font-normal cursor-pointer transition-colors',
                              activityMode === id ? 'bg-white text-[#000000] shadow-xs' : 'text-[#5d606b]',
                            )}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-6 gap-x-2 gap-y-3 xl:grid-cols-12">
                      {months.map((mName, mIdx) => {
                        const totalDays = new Date(calY, mIdx + 1, 0).getDate();
                        const offset = (new Date(calY, mIdx, 1).getDay() + 6) % 7; // Mon=0
                        return (
                          <div key={mName} className="space-y-1">
                            <div className="text-[11px] font-normal text-[#000000]">{mName}</div>
                            <div className="grid grid-rows-7 grid-flow-col gap-[3px]">
                              {Array.from({ length: offset }, (_, p) => (
                                <span key={`p-${p}`} className="h-[8px] w-[8px] rounded-[2px] bg-transparent" />
                              ))}
                              {Array.from({ length: totalDays }, (_, i) => {
                                const d = i + 1;
                                const b = dayBuckets.get(`${calY}-${mIdx}-${d}`);
                                let bg = '#f0f0f0';
                                if (b) {
                                  if (activityMode === 'pnl') bg = b.pnl >= 0 ? '#5ec4b6' : '#f77c85';
                                  else if (activityMode === 'winrate') bg = b.wins / b.count >= 0.5 ? '#5ec4b6' : '#f77c85';
                                  else bg = b.count >= 3 ? '#2962ff' : '#93c5fd';
                                }
                                return (
                                  <span
                                    key={d}
                                    onMouseEnter={(e) => showTip(e, (
                                      <div className="min-w-[154px] space-y-1">
                                        {b ? (
                                          <>
                                            <div className="flex items-center justify-between gap-3">
                                              <span className="flex items-center gap-1.5"><span className={cn('h-2 w-2 rounded-full', b.pnl >= 0 ? 'bg-[#089981]' : 'bg-[#f23645]')} /> Net PnL</span>
                                              <span className={cn('font-semibold tabular-nums', b.pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                                {b.pnl >= 0 ? '+' : '−'}{Math.abs(b.pnl).toFixed(2)} USD
                                              </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-3">
                                              <span className="text-white/80">Win rate</span>
                                              <span className="font-semibold tabular-nums">{Math.round((b.wins / b.count) * 100)}%</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-3">
                                              <span className="text-white/80">Trades</span>
                                              <span className="font-semibold tabular-nums">{b.count}</span>
                                            </div>
                                          </>
                                        ) : (
                                          <div className="text-center text-white/75">No trades</div>
                                        )}
                                        <div className="border-t border-white/10 pt-1 text-center text-[11px] text-white/75">
                                          {new Date(calY, mIdx, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                                        </div>
                                      </div>
                                    ))}
                                    onMouseLeave={hideTip}
                                    className="h-[8px] w-[8px] rounded-[2px] cursor-pointer hover:ring-1 hover:ring-[#000000]"
                                    style={{ backgroundColor: bg }}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-center gap-5 text-[12px] text-[#5d606b]">
                      {activityMode === 'pnl' && (
                        <>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#5ec4b6]" /> Profit</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f77c85]" /> Loss</span>
                        </>
                      )}
                      {activityMode === 'winrate' && (
                        <>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#5ec4b6]" /> Over 50%</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f77c85]" /> Under 50%</span>
                        </>
                      )}
                      {activityMode === 'trades' && (
                        <>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#93c5fd]" /> Fewer</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2962ff]" /> More</span>
                        </>
                      )}
                      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f0f0f0]" /> No trades</span>
                    </div>
                  </div>
                );
              })()}

              {/* Performance Section: Profit structure + Traded symbols + PnL by period */}
              <div id="sec-performance" className="scroll-mt-16 pt-4">
                <h2 className="text-[20px] font-bold text-[#000000]">Performance</h2>
              </div>

              {(() => {
                const maxAbs = Math.max(1, stats.grossProfit, stats.grossLoss, Math.abs(stats.netPnl));
                const bars = [
                  { label: 'Gross profit', val: stats.grossProfit, color: '#089981', textColor: '#089981', up: true },
                  { label: 'Gross loss', val: -stats.grossLoss, color: '#f23645', textColor: '#f23645', up: false },
                  { label: 'Commissions', val: 0, color: '#f59e0b', textColor: '#d97706', up: true },
                  { label: 'Net PnL', val: stats.netPnl, color: '#2962ff', textColor: '#2962ff', up: stats.netPnl >= 0 },
                ];
                const symMap = new Map<string, number>();
                for (const t of filtered) {
                  symMap.set(t.symbol, (symMap.get(t.symbol) ?? 0) + t.pnl);
                }
                const symEntries = [...symMap.entries()].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
                const symTotal = symEntries.reduce((s, [, v]) => s + Math.max(1, Math.abs(v)), 0);

                const periodBuckets = new Map<string, number>();
                for (const t of filtered) {
                  const d = new Date(t.exitTime);
                  const key =
                    pnlPeriod === 'yearly'
                      ? String(d.getFullYear())
                      : pnlPeriod === 'quarterly'
                        ? `${d.getFullYear()} Q${Math.floor(d.getMonth() / 3) + 1}`
                        : pnlPeriod === 'weekly'
                          ? `${d.toLocaleDateString(undefined, { month: 'short' })} W${Math.ceil(d.getDate() / 7)}`
                          : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
                  periodBuckets.set(key, (periodBuckets.get(key) ?? 0) + t.pnl);
                }
                const periodArr = [...periodBuckets.entries()].slice(-14);
                const pMax = Math.max(1, ...periodArr.map(([, v]) => Math.abs(v)));

                return (
                  <>
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      {/* Profit structure (waterfall layout matching TV) */}
                      <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5">
                        <h3 className="mb-4 text-[16px] font-bold text-[#000000]">Profit structure</h3>
                        {(() => {
                          const topVal = Math.max(1, stats.grossProfit);
                          const botVal = Math.min(-1, stats.grossProfit - stats.grossLoss, stats.netPnl);
                          const range = Math.max(1, topVal - botVal);
                          const yPct = (v: number) => ((topVal - v) / range) * 86 + 7;
                          const zeroLine = yPct(0);
                          const gpTop = yPct(stats.grossProfit);
                          const glTop = yPct(stats.grossProfit);
                          const glBot = yPct(stats.grossProfit - stats.grossLoss);
                          const commY = glBot;
                          const netTop = stats.netPnl >= 0 ? yPct(stats.netPnl) : zeroLine;
                          const netBot = stats.netPnl >= 0 ? zeroLine : yPct(stats.netPnl);
                          const hasData = stats.grossProfit > 0 || stats.grossLoss > 0 || stats.netPnl !== 0;
                          return (
                            <div className="relative flex h-[220px] flex-col justify-between">
                              <div className="relative flex-1">
                                {/* Zero baseline */}
                                <div className="absolute inset-x-0 h-px bg-[#d1d4dc]" style={{ top: `${zeroLine}%` }} />
                                {hasData && (
                                  <>
                                    <div className="absolute border-t border-dotted border-[#d1d4dc]" style={{ left: '12%', width: '25%', top: `${glTop}%` }} />
                                    <div className="absolute border-t border-dotted border-[#d1d4dc]" style={{ left: '37%', width: '50%', top: `${glBot}%` }} />
                                  </>
                                )}
                                <div className="grid h-full w-full grid-cols-4 gap-5 px-2">
                                  <div
                                    className="relative h-full cursor-pointer hover:bg-[#f2f2f2]/60 rounded-[4px]"
                                    onMouseEnter={(e) => showTip(e, (
                                      <div className="min-w-[154px] space-y-1">
                                        <div className="flex items-center justify-between gap-3">
                                          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#089981]" /> Gross profit</span>
                                          <span className="font-semibold text-[#089981] tabular-nums">+{stats.grossProfit.toFixed(2)} USD</span>
                                        </div>
                                      </div>
                                    ))}
                                    onMouseLeave={hideTip}
                                  >
                                    <div
                                      className="absolute inset-x-1 rounded-t-[4px] bg-[#089981]"
                                      style={{ top: `${Math.min(gpTop, zeroLine - 0.6)}%`, bottom: `${100 - zeroLine}%` }}
                                    />
                                  </div>
                                  <div
                                    className="relative h-full cursor-pointer hover:bg-[#f2f2f2]/60 rounded-[4px]"
                                    onMouseEnter={(e) => showTip(e, (
                                      <div className="min-w-[170px] space-y-1">
                                        <div className="flex items-center justify-between gap-3">
                                          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#f23645]" /> Gross loss</span>
                                          <span className="font-semibold text-[#f23645] tabular-nums">−{stats.grossLoss.toFixed(2)} USD</span>
                                        </div>
                                        {stats.grossProfit > 0 && (
                                          <div className="flex items-center justify-between gap-3 text-white/80">
                                            <span>Share of gross profit</span>
                                            <span className="tabular-nums font-medium text-white">{((stats.grossLoss / stats.grossProfit) * 100).toFixed(1)}%</span>
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                    onMouseLeave={hideTip}
                                  >
                                    <div
                                      className="absolute inset-x-1 rounded-b-[4px] bg-[#f23645]"
                                      style={{ top: `${glTop}%`, height: `${Math.max(0.8, glBot - glTop)}%` }}
                                    />
                                  </div>
                                  <div
                                    className="relative h-full cursor-pointer hover:bg-[#f2f2f2]/60 rounded-[4px]"
                                    onMouseEnter={(e) => showTip(e, (
                                      <div className="min-w-[144px] flex items-center justify-between gap-3">
                                        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#f59e0b]" /> Commissions</span>
                                        <span className="font-semibold text-[#f59e0b] tabular-nums">0.00 USD</span>
                                      </div>
                                    ))}
                                    onMouseLeave={hideTip}
                                  >
                                    <div
                                      className="absolute inset-x-1 h-[2px] bg-[#f59e0b]"
                                      style={{ top: `${hasData ? commY : zeroLine}%` }}
                                    />
                                  </div>
                                  <div
                                    className="relative h-full cursor-pointer hover:bg-[#f2f2f2]/60 rounded-[4px]"
                                    onMouseEnter={(e) => showTip(e, (
                                      <div className="min-w-[144px] flex items-center justify-between gap-3">
                                        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#2962ff]" /> Net PnL</span>
                                        <span className={cn('font-semibold tabular-nums', stats.netPnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                          {stats.netPnl >= 0 ? '+' : '−'}{Math.abs(stats.netPnl).toFixed(2)} USD
                                        </span>
                                      </div>
                                    ))}
                                    onMouseLeave={hideTip}
                                  >
                                    <div
                                      className={cn('absolute inset-x-1 bg-[#2962ff]', stats.netPnl >= 0 ? 'rounded-t-[4px]' : 'rounded-b-[4px]')}
                                      style={{ top: `${netTop}%`, height: `${Math.max(0.8, netBot - netTop)}%` }}
                                    />
                                  </div>
                                </div>
                              </div>
                              <div className="grid grid-cols-4 gap-2 pt-3 text-center">
                                {bars.map((b) => (
                                  <div key={b.label}>
                                    <div className="text-[13px] font-semibold tabular-nums" style={{ color: b.textColor }}>
                                      {b.val > 0 ? '+' : b.val < 0 ? '−' : ''}{Math.abs(b.val).toFixed(0)} <span className="text-[10.5px] font-normal">USD</span>
                                    </div>
                                    <div className="mt-0.5 text-[11.5px] text-[#5d606b]">{b.label}</div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      {/* Traded symbols treemap (recursive binary split matching TV) */}
                      <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5">
                        <h3 className="mb-4 text-[16px] font-bold text-[#000000]">Traded symbols</h3>
                        {symEntries.length === 0 ? (
                          <div className="flex h-[240px] items-center justify-center text-[13px] text-[#707070]">
                            No traded symbols yet.
                          </div>
                        ) : (
                          (() => {
                            const maxLoss = Math.max(1, ...symEntries.filter(([, v]) => v < 0).map(([, v]) => Math.abs(v)));
                            const tileColor = (v: number) =>
                              v === 0
                                ? '#c0c0c0'
                                : v > 0
                                  ? '#69c9bc'
                                  : Math.abs(v) > maxLoss * 0.45
                                    ? '#a92028'
                                    : '#f89a9e';
                            const fmtVal = (v: number) =>
                              v === 0
                                ? '0'
                                : `${v > 0 ? '+' : '−'}${Math.abs(v) >= 100 ? Math.abs(v).toFixed(0) : Math.abs(v).toFixed(2)}`;
                            const renderNode = (
                              items: Array<[string, number]>,
                              vertical: boolean,
                              depth: number,
                            ): React.ReactNode => {
                              if (items.length === 1) {
                                const [sym, val] = items[0];
                                return (
                                  <div
                                    key={`${sym}-${depth}`}
                                    onMouseEnter={(e) => {
                                      const symTrades = filtered.filter((t) => t.symbol === sym);
                                      const vol = symTrades.reduce((a, t) => a + Math.abs(t.entryPrice * t.qty), 0);
                                      const wins = symTrades.filter((t) => t.pnl >= 0).length;
                                      const wr = symTrades.length ? (wins / symTrades.length) * 100 : 0;
                                      showTip(e, (
                                        <div className="min-w-[162px] space-y-1">
                                          <div className="border-b border-white/10 pb-1 text-center font-semibold text-white">{sym}</div>
                                          <div className="flex items-center justify-between gap-3">
                                            <span className="text-white/80">Net PnL</span>
                                            <span className={cn('font-semibold tabular-nums', val >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                              {val >= 0 ? '+' : '−'}{Math.abs(val).toFixed(2)} USD
                                            </span>
                                          </div>
                                          {vol > 0 && (
                                            <div className="flex items-center justify-between gap-3">
                                              <span className="text-white/80">Volume</span>
                                              <span className="font-semibold tabular-nums">{vol.toFixed(0)} USD</span>
                                            </div>
                                          )}
                                          <div className="flex items-center justify-between gap-3">
                                            <span className="text-white/80">Trades</span>
                                            <span className="font-semibold tabular-nums">{symTrades.length}</span>
                                          </div>
                                          <div className="flex items-center justify-between gap-3">
                                            <span className="text-white/80">Win rate</span>
                                            <span className="font-semibold tabular-nums">{wr.toFixed(1)}%</span>
                                          </div>
                                        </div>
                                      ));
                                    }}
                                    onMouseLeave={hideTip}
                                    style={{ backgroundColor: tileColor(val) }}
                                    className="flex h-full w-full min-h-0 min-w-0 flex-col justify-start overflow-hidden rounded-[8px] p-2.5 text-white cursor-pointer hover:brightness-95 transition-all"
                                  >
                                    <span className="truncate text-[12px] font-bold leading-tight">{sym}</span>
                                    <span className="mt-0.5 truncate text-[11.5px] font-normal leading-tight tabular-nums opacity-95">
                                      {fmtVal(val)}
                                    </span>
                                  </div>
                                );
                              }
                              const total = items.reduce((s, [, v]) => s + Math.max(1, Math.abs(v)), 0);
                              let acc = 0;
                              let split = 1;
                              for (let i = 0; i < items.length - 1; i++) {
                                acc += Math.max(1, Math.abs(items[i][1]));
                                split = i + 1;
                                if (acc >= total * 0.38) break;
                              }
                              const first = items.slice(0, split);
                              const rest = items.slice(split);
                              const firstSum = first.reduce((s, [, v]) => s + Math.max(1, Math.abs(v)), 0);
                              const pct = Math.max(18, Math.min(82, (firstSum / total) * 100));
                              return (
                                <div className={cn('flex h-full w-full min-h-0 min-w-0 gap-[4px]', vertical ? 'flex-row' : 'flex-col')}>
                                  <div className="min-h-0 min-w-0" style={vertical ? { width: `${pct}%`, height: '100%' } : { height: `${pct}%`, width: '100%' }}>
                                    {renderNode(first, !vertical, depth + 1)}
                                  </div>
                                  <div className="min-h-0 min-w-0 flex-1">
                                    {renderNode(rest, !vertical, depth + 2)}
                                  </div>
                                </div>
                              );
                            };
                            return <div className="h-[240px] w-full overflow-hidden">{renderNode(symEntries, true, 0)}</div>;
                          })()
                        )}
                      </div>
                    </div>

                    {/* PnL by period */}
                    <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5">
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[16px] font-bold text-[#000000]">PnL by period</h3>
                        <div className="inline-flex rounded-[8px] bg-[#f2f2f2] p-0.5 text-[12.5px]">
                          {(['daily', 'weekly', 'quarterly', 'yearly'] as const).map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setPnlPeriod(p)}
                              className={cn(
                                'rounded-[6px] px-3 py-1 font-medium capitalize cursor-pointer transition-colors',
                                pnlPeriod === p ? 'bg-white text-[#000000] shadow-xs' : 'text-[#5d606b]',
                              )}
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                      </div>
                      {periodArr.length === 0 ? (
                        <div className="flex h-[180px] items-center justify-center text-[13px] text-[#707070]">
                          No closed trades in this period.
                        </div>
                      ) : (
                        <div className="flex h-[190px] items-end gap-2 pt-4">
                          {periodArr.map(([label, val]) => {
                            const pct = Math.max(6, Math.round((Math.abs(val) / pMax) * 100));
                            return (
                              <div key={label} className="flex flex-1 flex-col items-center justify-end gap-1.5 h-full cursor-pointer hover:bg-[#f2f2f2]/70 rounded-[4px]"
                                onMouseEnter={(e) => showTip(e, (
                                  <div className="min-w-[154px] space-y-1">
                                    <div className="border-b border-white/10 pb-1 text-center font-semibold text-white">{label}</div>
                                    <div className="flex items-center justify-between gap-3">
                                      <span className="flex items-center gap-1.5"><span className={cn('h-2 w-2 rounded-full', val >= 0 ? 'bg-[#089981]' : 'bg-[#f23645]')} /> Your PnL</span>
                                      <span className={cn('font-semibold tabular-nums', val >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                        {val >= 0 ? '+' : '−'}{Math.abs(val).toFixed(2)} USD
                                      </span>
                                    </div>
                                  </div>
                                ))}
                                onMouseLeave={hideTip}
                              >
                                <span className={cn('text-[10.5px] font-medium tabular-nums', val >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                  {val >= 0 ? '+' : '−'}{Math.abs(val).toFixed(0)}
                                </span>
                                <div
                                  className="w-full max-w-[44px] rounded-t-[4px]"
                                  style={{
                                    height: `${pct}%`,
                                    backgroundColor: val >= 0 ? '#089981' : '#f23645',
                                  }}
                                />
                                <span className="truncate text-[10.5px] text-[#5d606b]">{label}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                );
              })()}

              {/* Trades Section: Return by holding time + Streaks */}
              <div id="sec-trades" className="scroll-mt-16 pt-4 space-y-4">
                <h2 className="text-[20px] font-bold text-[#000000]">Trades</h2>

                {(() => {
                  const MIN_MIN = 1;
                  const MAX_MIN = 4320; // 3d
                  const logMin = Math.log(MIN_MIN);
                  const logSpan = Math.log(MAX_MIN) - logMin;
                  const ticks = [
                    { label: '1m', min: 1 },
                    { label: '2m', min: 2 },
                    { label: '5m', min: 5 },
                    { label: '15m', min: 15 },
                    { label: '30m', min: 30 },
                    { label: '1h', min: 60 },
                    { label: '2h', min: 120 },
                    { label: '4h', min: 240 },
                    { label: '1d', min: 1440 },
                    { label: '3d', min: 4320 },
                  ];
                  const pts = filtered.map((t) => {
                    const holdMin = Math.max(MIN_MIN, Math.min(MAX_MIN, (t.exitTime - t.entryTime) / 60000 || 15));
                    const retPct =
                      t.entryPrice > 0 && t.qty > 0
                        ? (t.pnl / (t.entryPrice * t.qty)) * 100
                        : t.pnl >= 0
                          ? Math.min(3, Math.abs(t.pnl) / 100)
                          : -Math.min(3, Math.abs(t.pnl) / 100);
                    return {
                      id: t.id,
                      symbol: t.symbol,
                      holdMin,
                      retPct,
                      pnl: t.pnl,
                      xPct: ((Math.log(holdMin) - logMin) / logSpan) * 100,
                    };
                  });
                  const maxAbsRet = Math.max(3, ...pts.map((p) => Math.abs(p.retPct)));
                  const yMax = Math.ceil(maxAbsRet);
                  const yOfRet = (r: number) => 50 - (r / yMax) * 44;
                  const sortedRets = pts.map((p) => p.retPct).sort((a, b) => a - b);
                  const medianRet =
                    sortedRets.length === 0
                      ? 0
                      : sortedRets.length % 2 === 1
                        ? sortedRets[Math.floor(sortedRets.length / 2)]
                        : (sortedRets[sortedRets.length / 2 - 1] + sortedRets[sortedRets.length / 2]) / 2;

                  // Streaks computation
                  const streaks: Array<{ win: boolean; count: number; pnl: number }> = [];
                  for (const t of filtered) {
                    const win = t.pnl >= 0;
                    const last = streaks[streaks.length - 1];
                    if (last && last.win === win) {
                      last.count += 1;
                      last.pnl += t.pnl;
                    } else {
                      streaks.push({ win, count: 1, pnl: t.pnl });
                    }
                  }
                  const maxWinCount = Math.max(0, ...streaks.filter((s) => s.win).map((s) => s.count));
                  const maxLossCount = Math.max(0, ...streaks.filter((s) => !s.win).map((s) => s.count));
                  const maxStreakVal = Math.max(
                    1,
                    ...streaks.map((s) => (streaksMode === 'trades' ? s.count : Math.abs(s.pnl))),
                  );

                  return (
                    <>
                      {/* Return by holding time scatter chart */}
                      <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 space-y-4">
                        <h3 className="text-[16px] font-bold text-[#000000]">Return by holding time</h3>
                        <div className="relative flex h-[220px] w-full">
                          <div className="relative flex-1">
                            {[-yMax, -yMax * 0.67, -yMax * 0.33, 0, yMax * 0.33, yMax * 0.67, yMax].map((gv) => (
                              <div
                                key={gv}
                                className="absolute inset-x-0 border-t border-dotted border-[#e0e3eb]"
                                style={{ top: `${yOfRet(gv)}%` }}
                              />
                            ))}
                            {/* Median return line */}
                            <div
                              className="absolute inset-x-0 h-[1.5px] bg-[#000000]"
                              style={{ top: `${yOfRet(medianRet)}%` }}
                            />
                            {/* Scatter dots */}
                            {pts.map((p) => (
                              <span
                                key={p.id}
                                onMouseEnter={(e) => showTip(e, (
                                  <div className="min-w-[158px] space-y-1">
                                    <div className="flex items-center justify-between gap-3">
                                      <span className="flex items-center gap-1.5"><span className={cn('h-2 w-2 rounded-full', p.pnl >= 0 ? 'bg-[#089981]' : 'bg-[#f23645]')} /> {p.symbol}</span>
                                      <span className={cn('font-semibold tabular-nums', p.pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                        {p.retPct >= 0 ? '+' : ''}{p.retPct.toFixed(2)}%
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-3">
                                      <span className="text-white/80">Net PnL</span>
                                      <span className={cn('font-semibold tabular-nums', p.pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                        {p.pnl >= 0 ? '+' : '−'}{Math.abs(p.pnl).toFixed(2)} USD
                                      </span>
                                    </div>
                                    <div className="border-t border-white/10 pt-1 text-center text-[11px] text-white/75">
                                      Held about {Math.round(p.holdMin)}m
                                    </div>
                                  </div>
                                ))}
                                onMouseLeave={hideTip}
                                style={{
                                  left: `${Math.max(1, Math.min(99, p.xPct))}%`,
                                  top: `${Math.max(3, Math.min(97, yOfRet(p.retPct)))}%`,
                                  backgroundColor: p.pnl >= 0 ? '#089981' : '#f23645',
                                }}
                                className="absolute h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-85 cursor-pointer hover:scale-150 transition-transform"
                              />
                            ))}
                            {pts.length === 0 && (
                              <div className="absolute inset-0 flex items-center justify-center text-[13px] text-[#707070]">
                                No closed trades yet.
                              </div>
                            )}
                          </div>
                          <div className="flex w-[56px] shrink-0 flex-col justify-between py-1 pl-2 text-[11px] text-[#5d606b] tabular-nums">
                            <span>+{yMax.toFixed(1)}%</span>
                            <span>+{(yMax * 0.67).toFixed(1)}%</span>
                            <span>+{(yMax * 0.33).toFixed(1)}%</span>
                            <span>0.00%</span>
                            <span>-{(yMax * 0.33).toFixed(1)}%</span>
                            <span>-{(yMax * 0.67).toFixed(1)}%</span>
                            <span>-{yMax.toFixed(1)}%</span>
                          </div>
                        </div>
                        <div className="relative h-5 mr-[56px] text-[11px] text-[#5d606b]">
                          {ticks.map((tk) => (
                            <span
                              key={tk.label}
                              className="absolute -translate-x-1/2"
                              style={{ left: `${((Math.log(tk.min) - logMin) / logSpan) * 100}%` }}
                            >
                              {tk.label}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center justify-center gap-5 text-[12px] text-[#5d606b]">
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#089981]" /> Winners</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f23645]" /> Losers</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#000000]" /> Median return</span>
                        </div>
                      </div>

                      {/* Streaks card (exact TV per-trade running streak histogram) */}
                      <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-[16px] font-bold text-[#000000]">Streaks</h3>
                          <div className="inline-flex rounded-[8px] bg-[#f2f2f2] p-0.5 text-[12.5px]">
                            {([
                              ['trades', 'Trades'],
                              ['pnl', 'Net PnL'],
                            ] as const).map(([id, label]) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => setStreaksMode(id)}
                                className={cn(
                                  'rounded-[6px] px-3 py-1 font-normal cursor-pointer transition-colors',
                                  streaksMode === id ? 'bg-white text-[#000000] shadow-xs' : 'text-[#5d606b]',
                                )}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>
                        {(() => {
                          const steps: Array<{ win: boolean; val: number; prev: number; count: number; pnl: number; sym: string }> = [];
                          let curWin = true;
                          let curCount = 0;
                          let curPnl = 0;
                          for (const t of filtered) {
                            const win = t.pnl >= 0;
                            if (steps.length > 0 && win === curWin) {
                              curCount += 1;
                              curPnl += t.pnl;
                            } else {
                              curWin = win;
                              curCount = 1;
                              curPnl = t.pnl;
                            }
                            const val = streaksMode === 'trades' ? curCount : Math.abs(curPnl);
                            const prev = streaksMode === 'trades' ? curCount - 1 : Math.max(0, Math.abs(curPnl) - Math.abs(t.pnl));
                            steps.push({ win, val, prev, count: curCount, pnl: curPnl, sym: t.symbol });
                          }
                          const maxPos = Math.max(streaksMode === 'trades' ? 4 : 20, ...steps.filter((s) => s.win).map((s) => s.val));
                          const maxNeg = Math.max(streaksMode === 'trades' ? 4 : 20, ...steps.filter((s) => !s.win).map((s) => s.val));
                          const topAxis = streaksMode === 'trades' ? Math.ceil(Math.max(maxPos, maxNeg) / 2) * 2 : maxPos * 1.15;
                          const botAxis = streaksMode === 'trades' ? topAxis : maxNeg * 1.1;
                          const totalSpan = Math.max(1, topAxis + botAxis);
                          const zeroPct = (topAxis / totalSpan) * 100;
                          const pxOf = (v: number) => (v / totalSpan) * 100;
                          const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => ({
                            topPct: r * 100,
                            val: topAxis - r * totalSpan,
                          }));
                          return (
                            <>
                              <div className="relative flex h-[210px] w-full">
                                <div className="relative flex-1">
                                  {yTicks.map((tk) => (
                                    <div
                                      key={tk.topPct}
                                      className="absolute inset-x-0 border-t border-dotted border-[#e0e3eb]"
                                      style={{ top: `${tk.topPct}%` }}
                                    />
                                  ))}
                                  <div
                                    className="absolute inset-x-0 border-t border-[#d1d4dc]"
                                    style={{ top: `${zeroPct}%` }}
                                  />
                                  {steps.length === 0 ? (
                                    <div className="absolute inset-0 flex items-center justify-center text-[13px] text-[#707070]">
                                      No streaks yet.
                                    </div>
                                  ) : (
                                    <div className="relative flex h-full w-full items-stretch gap-[2px] px-1">
                                      {steps.slice(-60).map((s, i) => {
                                        const totalH = pxOf(s.val);
                                        const prevH = Math.min(totalH, pxOf(s.prev));
                                        const capH = Math.max(1.8, totalH - prevH);
                                        return (
                                          <div
                                            key={i}
                                            onMouseEnter={(e) => showTip(e, (
                                              <div className="min-w-[162px] space-y-1">
                                                <div className="border-b border-white/10 pb-1 text-center text-[11px] text-white/80">
                                                  {s.sym} · {s.win ? 'Win' : 'Loss'} streak #{s.count}
                                                </div>
                                                <div className="flex items-center justify-between gap-3">
                                                  <span className="text-white/80">{s.win ? 'Net profit' : 'Net loss'}</span>
                                                  <span className={cn('font-semibold tabular-nums', s.win ? 'text-[#089981]' : 'text-[#f23645]')}>
                                                    {s.pnl >= 0 ? '+' : '−'}{Math.abs(s.pnl).toFixed(2)} USD
                                                  </span>
                                                </div>
                                              </div>
                                            ))}
                                            onMouseLeave={hideTip}
                                            className="relative flex-1 h-full hover:bg-[#f2f2f2]/80 cursor-pointer"
                                          >
                                            {s.win ? (
                                              <>
                                                {prevH > 0 && (
                                                  <div
                                                    className="absolute inset-x-0 bg-[#b2e5dc]"
                                                    style={{ bottom: `${100 - zeroPct}%`, height: `${prevH}%` }}
                                                  />
                                                )}
                                                <div
                                                  className="absolute inset-x-0 rounded-t-[3px] bg-[#089981]"
                                                  style={{ bottom: `${100 - zeroPct + prevH}%`, height: `${capH}%` }}
                                                />
                                              </>
                                            ) : (
                                              <>
                                                {prevH > 0 && (
                                                  <div
                                                    className="absolute inset-x-0 bg-[#fbcad0]"
                                                    style={{ top: `${zeroPct}%`, height: `${prevH}%` }}
                                                  />
                                                )}
                                                <div
                                                  className="absolute inset-x-0 rounded-b-[3px] bg-[#f23645]"
                                                  style={{ top: `${zeroPct + prevH}%`, height: `${capH}%` }}
                                                />
                                              </>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                                <div className="flex w-[64px] shrink-0 flex-col justify-between py-0.5 pl-2 text-[11px] text-[#5d606b] tabular-nums">
                                  {yTicks.map((tk) => (
                                    <span key={tk.topPct}>
                                      {streaksMode === 'trades'
                                        ? Math.abs(Math.round(tk.val))
                                        : tk.val === 0
                                          ? '0.00'
                                          : `${tk.val > 0 ? '' : '−'}${Math.abs(tk.val).toFixed(2)}`}
                                    </span>
                                  ))}
                                </div>
                              </div>
                              <div className="flex items-center justify-center gap-5 text-[12px] text-[#5d606b]">
                                <span className="flex items-center gap-1.5">
                                  <span className="inline-flex h-2.5 w-2.5 flex-col overflow-hidden rounded-full">
                                    <span className="h-1/2 w-full bg-[#089981]" />
                                    <span className="h-1/2 w-full bg-[#b2e5dc]" />
                                  </span>
                                  Winners
                                </span>
                                <span className="flex items-center gap-1.5">
                                  <span className="inline-flex h-2.5 w-2.5 flex-col overflow-hidden rounded-full">
                                    <span className="h-1/2 w-full bg-[#fbcad0]" />
                                    <span className="h-1/2 w-full bg-[#f23645]" />
                                  </span>
                                  Losers
                                </span>
                              </div>
                            </>
                          );
                        })()}
                      </div>

                      {/* Time patterns card (Days / Months grouped bars + TV dark hover tooltip) */}
                      <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-[16px] font-bold text-[#000000]">Time patterns</h3>
                          <div className="inline-flex rounded-[8px] bg-[#f2f2f2] p-0.5 text-[12.5px]">
                            {([
                              ['days', 'Days'],
                              ['months', 'Months'],
                            ] as const).map(([id, label]) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => {
                                  setTimePatternMode(id);
                                  setHoveredTpIdx(null);
                                }}
                                className={cn(
                                  'rounded-[6px] px-3 py-1 font-normal cursor-pointer transition-colors',
                                  timePatternMode === id ? 'bg-white text-[#000000] shadow-xs' : 'text-[#5d606b]',
                                )}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>
                        {(() => {
                          const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
                          const dayFull = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
                          const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                          const monthFull = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
                          const buckets = (timePatternMode === 'days' ? dayLabels : monthLabels).map((short, idx) => ({
                            short,
                            full: timePatternMode === 'days' ? dayFull[idx] : monthFull[idx],
                            wins: 0,
                            losses: 0,
                            even: 0,
                          }));
                          for (const t of filtered) {
                            const d = new Date(t.exitTime);
                            const bi = timePatternMode === 'days' ? d.getDay() : d.getMonth();
                            if (t.pnl > 0) buckets[bi].wins += 1;
                            else if (t.pnl < 0) buckets[bi].losses += 1;
                            else buckets[bi].even += 1;
                          }
                          const rawMax = Math.max(4, ...buckets.flatMap((b) => [b.wins, b.losses]));
                          const yTop = Math.ceil(rawMax / 4) * 4;
                          const hovered = hoveredTpIdx != null ? buckets[hoveredTpIdx] : null;
                          return (
                            <>
                              <div className="relative flex h-[210px] w-full pt-4">
                                <div className="relative flex-1">
                                  {[0, 25, 50, 75, 100].map((topPct) => (
                                    <div
                                      key={topPct}
                                      className={cn(
                                        'absolute inset-x-0',
                                        topPct === 100 ? 'border-t border-[#b2b5be]' : 'border-t border-dotted border-[#e0e3eb]',
                                      )}
                                      style={{ top: `${topPct}%` }}
                                    />
                                  ))}
                                  <div className="relative flex h-full w-full items-end gap-1.5 px-2">
                                    {buckets.map((b, i) => {
                                      const winPct = (b.wins / yTop) * 100;
                                      const lossPct = (b.losses / yTop) * 100;
                                      return (
                                        <div
                                          key={b.short}
                                          onMouseEnter={() => setHoveredTpIdx(i)}
                                          onMouseLeave={() => setHoveredTpIdx(null)}
                                          className={cn(
                                            'relative flex h-full flex-1 items-end justify-center gap-1 rounded-[4px] px-1 transition-colors',
                                            hoveredTpIdx === i && 'bg-[#f2f2f2]/80',
                                          )}
                                        >
                                          <div
                                            className="w-full max-w-[26px] rounded-t-[4px] bg-[#089981]"
                                            style={{ height: `${b.wins > 0 ? Math.max(3, winPct) : 0}%` }}
                                          />
                                          <div
                                            className="w-full max-w-[26px] rounded-t-[4px] bg-[#f7525f]"
                                            style={{ height: `${b.losses > 0 ? Math.max(3, lossPct) : 0}%` }}
                                          />
                                          {hovered && hoveredTpIdx === i && (
                                            <div className="pointer-events-none absolute -top-[92px] left-1/2 z-30 w-[164px] -translate-x-1/2 rounded-[8px] bg-[#262626] px-3 py-2 text-[12px] text-white shadow-lg">
                                              <div className="flex items-center justify-between gap-2">
                                                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#089981]" /> Winners</span>
                                                <span className="tabular-nums font-medium">{b.wins} trade{b.wins === 1 ? '' : 's'}</span>
                                              </div>
                                              <div className="mt-1 flex items-center justify-between gap-2">
                                                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#f7525f]" /> Losers</span>
                                                <span className="tabular-nums font-medium">{b.losses} trade{b.losses === 1 ? '' : 's'}</span>
                                              </div>
                                              <div className="mt-1 flex items-center justify-between gap-2">
                                                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#f59e0b]" /> Breakevens</span>
                                                <span className="tabular-nums font-medium">{b.even} trade{b.even === 1 ? '' : 's'}</span>
                                              </div>
                                              <div className="mt-1.5 border-t border-white/10 pt-1 text-center text-[11px] text-white/75">{b.full}</div>
                                              <span className="absolute left-1/2 -bottom-[5px] -translate-x-1/2 border-x-[6px] border-t-[6px] border-x-transparent border-t-[#262626]" />
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                                <div className="flex w-[40px] shrink-0 flex-col justify-between pl-2 text-[11px] text-[#5d606b] tabular-nums">
                                  <span>{yTop}</span>
                                  <span>{yTop * 0.75}</span>
                                  <span>{yTop * 0.5}</span>
                                  <span>{yTop * 0.25}</span>
                                  <span>0</span>
                                </div>
                              </div>
                              <div className="mr-[40px] flex gap-1.5 px-2 text-center text-[11.5px] text-[#000000]">
                                {buckets.map((b, i) => (
                                  <span key={b.short} className="flex-1 truncate">
                                    {timePatternMode === 'months' && i % 2 === 1 ? '' : b.short}
                                  </span>
                                ))}
                              </div>
                              <div className="flex items-center justify-center gap-5 text-[12px] text-[#5d606b]">
                                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#089981]" /> Winners</span>
                                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f7525f]" /> Losers</span>
                              </div>
                            </>
                          );
                        })()}
                      </div>

                      {/* Holding time distribution histogram */}
                      <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 space-y-4">
                        <h3 className="text-[16px] font-bold text-[#000000]">Holding time</h3>
                        {(() => {
                          const N_BUCKETS = 26; // 0..12.5h in 30m steps + >12.5h
                          const bins = Array.from({ length: N_BUCKETS }, (_, i) => ({
                            label: i === N_BUCKETS - 1 ? '>12.5h' : `${(i * 0.5).toFixed(i % 2 === 0 ? 0 : 1)}h–${((i + 1) * 0.5).toFixed((i + 1) % 2 === 0 ? 0 : 1)}h`,
                            count: 0,
                            pnl: 0,
                          }));
                          for (const t of filtered) {
                            const hrs = Math.max(0, (t.exitTime - t.entryTime) / 3600000);
                            const bi = Math.min(N_BUCKETS - 1, Math.floor(hrs / 0.5));
                            bins[bi].count += 1;
                            bins[bi].pnl += t.pnl;
                          }
                          const rawMax = Math.max(10, ...bins.map((b) => b.count));
                          const yTop = Math.ceil(rawMax / 10) * 10;
                          return (
                            <>
                              <div className="relative flex h-[210px] w-full pt-2">
                                <div className="relative flex-1">
                                  {[0, 25, 50, 75, 100].map((topPct) => (
                                    <div
                                      key={topPct}
                                      className={cn(
                                        'absolute inset-x-0',
                                        topPct === 100 ? 'border-t border-[#b2b5be]' : 'border-t border-dotted border-[#e0e3eb]',
                                      )}
                                      style={{ top: `${topPct}%` }}
                                    />
                                  ))}
                                  <div className="relative flex h-full w-full items-end gap-[3px] px-1">
                                    {bins.map((b, i) => (
                                      <div
                                        key={i}
                                        onMouseEnter={(e) => b.count > 0 && showTip(e, (
                                          <div className="min-w-[144px] space-y-1">
                                            <div className="flex items-center justify-between gap-3">
                                              <span className="text-white/80">Trades</span>
                                              <span className="font-semibold tabular-nums">{b.count}</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-3">
                                              <span className="flex items-center gap-1.5"><span className={cn('h-2 w-2 rounded-full', b.pnl >= 0 ? 'bg-[#089981]' : 'bg-[#f7525f]')} /> Net PnL</span>
                                              <span className={cn('font-semibold tabular-nums', b.pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                                {b.pnl >= 0 ? '+' : '−'}{Math.abs(b.pnl).toFixed(2)} USD
                                              </span>
                                            </div>
                                            <div className="border-t border-white/10 pt-1 text-center text-[11px] text-white/75">Held {b.label}</div>
                                          </div>
                                        ))}
                                        onMouseLeave={hideTip}
                                        className="flex h-full flex-1 items-end hover:bg-[#f2f2f2]/80 rounded-[3px] cursor-pointer"
                                      >
                                        {b.count > 0 && (
                                          <div
                                            className="w-full rounded-t-[3px]"
                                            style={{
                                              height: `${Math.max(3, (b.count / yTop) * 100)}%`,
                                              backgroundColor: b.pnl >= 0 ? '#089981' : '#f7525f',
                                            }}
                                          />
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                                <div className="flex w-[40px] shrink-0 flex-col justify-between pl-2 text-[11px] text-[#5d606b] tabular-nums">
                                  <span>{yTop}</span>
                                  <span>{yTop * 0.75}</span>
                                  <span>{yTop * 0.5}</span>
                                  <span>{yTop * 0.25}</span>
                                  <span>0</span>
                                </div>
                              </div>
                              <div className="mr-[40px] flex justify-between px-1 text-[11px] text-[#000000]">
                                <span>0</span>
                                <span>3h</span>
                                <span>6h</span>
                                <span>9h</span>
                                <span>12h</span>
                                <span>&gt;12.5h</span>
                              </div>
                              <div className="flex items-center justify-center gap-5 text-[12px] text-[#5d606b]">
                                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f7525f]" /> Loss</span>
                                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#089981]" /> Profit</span>
                              </div>
                            </>
                          );
                        })()}
                      </div>

                      {/* Returns distribution histogram */}
                      <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 space-y-4">
                        <h3 className="text-[16px] font-bold text-[#000000]">Returns</h3>
                        {(() => {
                          const N_BINS = 24; // -1.2% .. +1.2% in 0.1% steps
                          const MIN_R = -1.2;
                          const STEP = 0.1;
                          const bins = Array.from({ length: N_BINS }, (_, i) => {
                            const lo = MIN_R + i * STEP;
                            const hi = lo + STEP;
                            return { lo, hi, count: 0, isTail: i === 0 || i === N_BINS - 1, isPos: lo >= 0 };
                          });
                          const rets = filtered.map((t) =>
                            t.entryPrice > 0 && t.qty > 0
                              ? (t.pnl / (t.entryPrice * t.qty)) * 100
                              : t.pnl / 100,
                          );
                          for (const r of rets) {
                            const bi = Math.max(0, Math.min(N_BINS - 1, Math.floor((r - MIN_R) / STEP)));
                            bins[bi].count += 1;
                          }
                          const winRets = rets.filter((r) => r >= 0);
                          const lossRets = rets.filter((r) => r < 0);
                          const avgWinPct = winRets.length ? winRets.reduce((a, b) => a + b, 0) / winRets.length : null;
                          const avgLossPct = lossRets.length ? lossRets.reduce((a, b) => a + b, 0) / lossRets.length : null;
                          const pctX = (r: number) => Math.max(2, Math.min(98, ((r - MIN_R) / (N_BINS * STEP)) * 100));
                          const rawMax = Math.max(10, ...bins.map((b) => b.count));
                          const yTop = Math.ceil(rawMax / 10) * 10;
                          return (
                            <>
                              <div className="relative flex h-[210px] w-full pt-2">
                                <div className="relative flex-1">
                                  {[0, 33.3, 66.6, 100].map((topPct) => (
                                    <div
                                      key={topPct}
                                      className={cn(
                                        'absolute inset-x-0',
                                        topPct === 100 ? 'border-t border-[#b2b5be]' : 'border-t border-dotted border-[#e0e3eb]',
                                      )}
                                      style={{ top: `${topPct}%` }}
                                    />
                                  ))}
                                  {/* Vertical zero line */}
                                  <div className="absolute inset-y-0 border-l border-dotted border-[#d1d4dc]" style={{ left: '50%' }} />
                                  {/* Avg loss & avg win dashed markers */}
                                  {avgLossPct != null && (
                                    <div
                                      title={`Avg loss: ${avgLossPct.toFixed(2)}%`}
                                      className="absolute inset-y-0 border-l border-dashed border-[#c23643]"
                                      style={{ left: `${pctX(avgLossPct)}%` }}
                                    />
                                  )}
                                  {avgWinPct != null && (
                                    <div
                                      title={`Avg win: +${avgWinPct.toFixed(2)}%`}
                                      className="absolute inset-y-0 border-l border-dashed border-[#067a67]"
                                      style={{ left: `${pctX(avgWinPct)}%` }}
                                    />
                                  )}
                                  <div className="relative flex h-full w-full items-end gap-[3px] px-1">
                                    {bins.map((b, i) => (
                                      <div
                                        key={i}
                                        onMouseEnter={(e) => b.count > 0 && showTip(e, (
                                          <div className="min-w-[142px] space-y-1">
                                            <div className="flex items-center justify-between gap-3">
                                              <span className="text-white/80">Range</span>
                                              <span className="font-semibold tabular-nums">{b.lo.toFixed(2)}% — {b.hi.toFixed(2)}%</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-3">
                                              <span className="text-white/80">Trades</span>
                                              <span className="font-semibold tabular-nums">{b.count}</span>
                                            </div>
                                          </div>
                                        ))}
                                        onMouseLeave={hideTip}
                                        className="flex h-full flex-1 items-end hover:bg-[#f2f2f2]/80 rounded-[3px] cursor-pointer"
                                      >
                                        {b.count > 0 && (
                                          <div
                                            className="w-full rounded-t-[3px]"
                                            style={{
                                              height: `${Math.max(3, (b.count / yTop) * 100)}%`,
                                              backgroundColor: b.isPos
                                                ? b.isTail ? '#067a67' : '#089981'
                                                : b.isTail ? '#b82936' : '#f7525f',
                                            }}
                                          />
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                                <div className="flex w-[40px] shrink-0 flex-col justify-between pl-2 text-[11px] text-[#5d606b] tabular-nums">
                                  <span>{yTop}</span>
                                  <span>{Math.round(yTop * (2 / 3))}</span>
                                  <span>{Math.round(yTop * (1 / 3))}</span>
                                  <span>0</span>
                                </div>
                              </div>
                              <div className="mr-[40px] flex justify-around px-1 text-[11px] text-[#000000] tabular-nums">
                                <span>−1.00%</span>
                                <span>−0.50%</span>
                                <span>0.00%</span>
                                <span>0.50%</span>
                                <span>1.00%</span>
                              </div>
                              <div className="flex items-center justify-center gap-5 text-[12px] text-[#5d606b]">
                                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f7525f]" /> Loss</span>
                                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#089981]" /> Profit</span>
                              </div>
                            </>
                          );
                        })()}
                      </div>

                      {/* Distribution & Exits donut summary cards */}
                      {(() => {
                        const total = filtered.length;
                        const winCnt = filtered.filter((t) => t.pnl > 0).length;
                        const lossCnt = filtered.filter((t) => t.pnl < 0).length;
                        const evenCnt = Math.max(0, total - winCnt - lossCnt);
                        const wPct = total ? (winCnt / total) * 100 : 0;
                        const lPct = total ? (lossCnt / total) * 100 : 0;
                        const ePct = total ? (evenCnt / total) * 100 : 0;
                        const R = 11;
                        const C = 2 * Math.PI * R;
                        const wLen = (wPct / 100) * C;
                        const lLen = (lPct / 100) * C;
                        const eLen = (ePct / 100) * C;
                        return (
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 space-y-4">
                              <div className="flex items-center justify-between">
                                <h3 className="text-[16px] font-bold text-[#000000]">Distribution</h3>
                                <svg width="28" height="28" viewBox="0 0 28 28" className="-rotate-90">
                                  <circle cx="14" cy="14" r={R} fill="none" stroke="#e5e7eb" strokeWidth="6" />
                                  {total > 0 && (
                                    <>
                                      <circle cx="14" cy="14" r={R} fill="none" stroke="#089981" strokeWidth="6" strokeDasharray={`${wLen} ${C}`} strokeDashoffset={0} />
                                      <circle cx="14" cy="14" r={R} fill="none" stroke="#f23645" strokeWidth="6" strokeDasharray={`${lLen} ${C}`} strokeDashoffset={-wLen} />
                                      <circle cx="14" cy="14" r={R} fill="none" stroke="#f59e0b" strokeWidth="6" strokeDasharray={`${eLen} ${C}`} strokeDashoffset={-(wLen + lLen)} />
                                    </>
                                  )}
                                </svg>
                              </div>
                              <div className="space-y-2.5 text-[14px]">
                                <div className="flex items-center justify-between">
                                  <span className="text-[#000000]">Winners</span>
                                  <span className="font-semibold text-[#089981] tabular-nums">{total ? `${wPct.toFixed(1)}%` : '—'}</span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-[#000000]">Losers</span>
                                  <span className="font-semibold text-[#f23645] tabular-nums">{total ? `${lPct.toFixed(1)}%` : '—'}</span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-[#000000]">Breakevens</span>
                                  <span className="font-semibold text-[#f59e0b] tabular-nums">{total ? `${ePct.toFixed(1)}%` : '—'}</span>
                                </div>
                              </div>
                            </div>

                            <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 space-y-4">
                              <div className="flex items-center justify-between">
                                <h3 className="text-[16px] font-bold text-[#000000]">Exits</h3>
                                <svg width="28" height="28" viewBox="0 0 28 28">
                                  <circle cx="14" cy="14" r={R} fill="none" stroke="#e5e7eb" strokeWidth="6" />
                                </svg>
                              </div>
                              <div className="space-y-2.5 text-[14px]">
                                <div className="flex items-center justify-between">
                                  <span className="text-[#000000]">Take-profit</span>
                                  <span className="font-semibold text-[#089981]">—</span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-[#000000]">Stop-loss</span>
                                  <span className="font-semibold text-[#f23645]">—</span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-[#000000]">In between</span>
                                  <span className="font-semibold text-[#000000]">—</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </>
                  );
                })()}
              </div>

              <div id="sec-risk" className="scroll-mt-16 pt-4 pb-8 space-y-4">
                <h2 className="text-[20px] font-bold text-[#000000]">Risk</h2>
                {/* Monte Carlo simulation card */}
                <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 space-y-4">
                  <div className="flex items-center gap-1.5 text-[16px] font-semibold text-[#000000]">
                    <span>Monte Carlo</span>
                    <TvInfoIcon />
                  </div>
                  {!monteCarlo ? (
                    <div className="flex h-[240px] items-center justify-center text-[13px] text-[#707070]">
                      No closed trades yet. Log or close trades to run the Monte Carlo drawdown simulation.
                    </div>
                  ) : (
                    (() => {
                      const { actual, typical, unlucky, sims, minV, maxV, n } = monteCarlo;
                      const span = Math.max(10, maxV - minV);
                      const yOfMc = (v: number) => 94 - ((v - minV) / span) * 86;
                      const xOfMc = (i: number) => (i / Math.max(1, n)) * 1000;
                      const ptsStr = (arr: number[]) => arr.map((v, i) => `${xOfMc(i)},${yOfMc(v)}`).join(' ');
                      const hi = mcHoverIdx != null ? Math.max(0, Math.min(n, mcHoverIdx)) : null;
                      return (
                        <>
                          <div
                            className="relative h-[240px] w-full cursor-crosshair select-none"
                            onMouseMove={(e) => {
                              const r = e.currentTarget.getBoundingClientRect();
                              const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width - 64)));
                              setMcHoverIdx(Math.round(ratio * n));
                            }}
                            onMouseLeave={() => setMcHoverIdx(null)}
                          >
                            <svg
                              viewBox="0 0 1000 100"
                              preserveAspectRatio="none"
                              className="h-full w-[calc(100%-64px)] overflow-visible"
                            >
                              {[0, 25, 50, 75, 100].map((gy) => (
                                <line key={gy} x1="0" y1={gy} x2="1000" y2={gy} stroke="#e0e3eb" strokeDasharray="2 2" strokeWidth="0.8" vectorEffect="non-scaling-stroke" />
                              ))}
                              <line x1="0" y1={yOfMc(0)} x2="1000" y2={yOfMc(0)} stroke="#b2b5be" strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
                              {sims.map((s, idx) => (
                                <polyline
                                  key={idx}
                                  points={ptsStr(s.pts)}
                                  fill="none"
                                  stroke={idx % 2 === 0 ? 'rgba(56,189,248,0.18)' : 'rgba(129,140,248,0.14)'}
                                  strokeWidth="1"
                                  vectorEffect="non-scaling-stroke"
                                />
                              ))}
                              <polyline points={ptsStr(unlucky.pts)} fill="none" stroke="#e91e63" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
                              <polyline points={ptsStr(typical.pts)} fill="none" stroke="#2962ff" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
                              <polyline points={ptsStr(actual.pts)} fill="none" stroke="#000000" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
                              {hi != null && (
                                <line x1={xOfMc(hi)} y1="0" x2={xOfMc(hi)} y2="100" stroke="#9598a1" strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
                              )}
                            </svg>
                            <div className="pointer-events-none absolute inset-y-0 right-0 flex w-[60px] flex-col justify-between pl-2 text-[11px] text-[#5d606b] tabular-nums">
                              <span>{maxV.toFixed(0)}</span>
                              <span>{(maxV - span * 0.25).toFixed(0)}</span>
                              <span>{(maxV - span * 0.5).toFixed(0)}</span>
                              <span>{(maxV - span * 0.75).toFixed(0)}</span>
                              <span>{minV.toFixed(0)}</span>
                            </div>
                            {hi != null && (
                              <div
                                className="pointer-events-none absolute -top-2 z-30 w-[210px] -translate-x-1/2 -translate-y-full rounded-[8px] bg-[#262626] px-3 py-2 text-[12px] text-white shadow-lg"
                                style={{ left: `${Math.max(14, Math.min(78, (hi / Math.max(1, n)) * 100))}%` }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-white" /> As it happened</span>
                                  <span className={cn('tabular-nums font-medium', actual.pts[hi] >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                    {actual.pts[hi] >= 0 ? '+' : '−'}{Math.abs(actual.pts[hi]).toFixed(2)} USD
                                  </span>
                                </div>
                                <div className="mt-1 flex items-center justify-between gap-2">
                                  <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#e91e63]" /> Unlucky order</span>
                                  <span className={cn('tabular-nums font-medium', unlucky.pts[hi] >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                    {unlucky.pts[hi] >= 0 ? '+' : '−'}{Math.abs(unlucky.pts[hi]).toFixed(2)} USD
                                  </span>
                                </div>
                                <div className="mt-1 flex items-center justify-between gap-2">
                                  <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#2962ff]" /> Typical order</span>
                                  <span className={cn('tabular-nums font-medium', typical.pts[hi] >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                    {typical.pts[hi] >= 0 ? '+' : '−'}{Math.abs(typical.pts[hi]).toFixed(2)} USD
                                  </span>
                                </div>
                                <div className="mt-1.5 border-t border-white/10 pt-1 text-center text-[11px] text-white/75">
                                  After {hi} trade{hi === 1 ? '' : 's'}
                                </div>
                                <span className="absolute left-1/2 -bottom-[5px] -translate-x-1/2 border-x-[6px] border-t-[6px] border-x-transparent border-t-[#262626]" />
                              </div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[12px] text-[#5d606b] tabular-nums">
                            <span className="flex items-center gap-1.5">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#000000]" />
                              Max drawdown as it happened: −{actual.maxDd.toFixed(2)} USD
                            </span>
                            <span className="flex items-center gap-1.5">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#e91e63]" />
                              Max drawdown in an unlucky order, 1 in 20: −{unlucky.maxDd.toFixed(2)} USD
                            </span>
                            <span className="flex items-center gap-1.5">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#2962ff]" />
                              Max drawdown in a typical order: −{typical.maxDd.toFixed(2)} USD
                            </span>
                          </div>
                        </>
                      );
                    })()
                  )}
                </div>

                {/* Risk-adjusted ratios card */}
                {(() => {
                  const pnls = filtered.map((t) => t.pnl);
                  const n = pnls.length;
                  const mean = n ? pnls.reduce((a, b) => a + b, 0) / n : 0;
                  const variance = n > 1 ? pnls.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0;
                  const std = Math.sqrt(variance);
                  const downside = pnls.filter((p) => p < 0);
                  const downStd = downside.length > 0 ? Math.sqrt(downside.reduce((a, b) => a + b * b, 0) / downside.length) : 0;
                  const sharpe = std > 0 ? (mean / std) * Math.sqrt(Math.min(n, 252)) : 0;
                  const sortino = downStd > 0 ? (mean / downStd) * Math.sqrt(Math.min(n, 252)) : 0;
                  const calmar = stats.maxDd > 0 ? stats.netPnl / stats.maxDd : 0;
                  const ratios = [
                    { name: 'Sharpe', val: sharpe, max: 2, mid: '1' },
                    { name: 'Sortino', val: sortino, max: 4, mid: '2' },
                    { name: 'Calmar', val: calmar, max: 2, mid: '1' },
                  ];
                  return (
                    <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 space-y-5">
                      <h3 className="text-[16px] font-bold text-[#000000]">Risk-adjusted ratios</h3>
                      <div className="space-y-5">
                        {ratios.map((r) => {
                          const posPct = Math.max(0, Math.min(92, (r.val / r.max) * 92));
                          return (
                            <div key={r.name} className="grid grid-cols-[72px_1fr] items-center gap-3">
                              <span className="w-fit border-b border-dotted border-[#9598a1] text-[13.5px] font-normal text-[#000000]">
                                {r.name}
                              </span>
                              <div>
                                <div className="relative h-[6px] w-full rounded-full bg-gradient-to-r from-[#eab308] via-[#86b974] to-[#089981]">
                                  <div className="absolute top-0 h-full w-[2px] bg-white left-1/2 -translate-x-1/2" />
                                  <span
                                    style={{ left: `${posPct}%` }}
                                    className="absolute top-1/2 -translate-y-1/2 rounded-full bg-[#000000] px-2.5 py-0.5 text-[12px] font-semibold text-white tabular-nums whitespace-nowrap"
                                  >
                                    {r.val.toFixed(2)}
                                  </span>
                                </div>
                                <div className="mt-2.5 flex justify-between text-[11.5px] text-[#5d606b] tabular-nums">
                                  <span>0</span>
                                  <span>{r.mid}</span>
                                  <span>{r.max}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Stop-loss and take-profit donut card */}
                <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[16px] font-bold text-[#000000]">Stop-loss and take-profit</h3>
                    <svg width="28" height="28" viewBox="0 0 28 28">
                      <circle cx="14" cy="14" r="11" fill="none" stroke={stats.total > 0 ? '#f23645' : '#e5e7eb'} strokeWidth="6" />
                    </svg>
                  </div>
                  <div className="space-y-2.5 text-[14px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[#000000]">Both</span>
                      <span className="flex items-center gap-4 tabular-nums">
                        <span className="text-[#000000]">0</span>
                        <span className="w-[46px] text-right font-semibold text-[#089981]">0.0%</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#000000]">Stop-loss only</span>
                      <span className="flex items-center gap-4 tabular-nums">
                        <span className="text-[#000000]">0</span>
                        <span className="w-[46px] text-right font-semibold text-[#089981]">0.0%</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#000000]">Take-profit only</span>
                      <span className="flex items-center gap-4 tabular-nums">
                        <span className="text-[#000000]">0</span>
                        <span className="w-[46px] text-right font-semibold text-[#f59e0b]">0.0%</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#000000]">Neither</span>
                      <span className="flex items-center gap-4 tabular-nums">
                        <span className="text-[#000000]">{stats.total}</span>
                        <span className="w-[46px] text-right font-semibold text-[#f23645]">
                          {stats.total > 0 ? '100.0%' : '0.0%'}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'journal' && (() => {
            const jDate = new Date();
            jDate.setDate(jDate.getDate() + journalDayOffset);
            const jLabel = jDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
            const moods = ['Calm', 'Focused', 'Anxious', 'Impatient', 'FOMO', 'Greedy', 'Overconfident', 'Distracted'];
            const toggleMood = (m: string) =>
              setDailyMoods((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
            const addPlanned = () => {
              const s = plannedSymInput.trim().toUpperCase();
              if (!s) return;
              setPlannedSyms((prev) => (prev.includes(s) ? prev : [...prev, s]));
              setPlannedSymInput('');
            };
            return (
              <div className="space-y-4 pb-6">
                {/* Date + PLANNING badge + Start day */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button type="button" title="Previous day" onClick={() => setJournalDayOffset((o) => o - 1)} className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer">
                      <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4.5 6.5 9l4.5 4.5" /></svg>
                    </button>
                    <button type="button" title="Next day" onClick={() => setJournalDayOffset((o) => o + 1)} className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer">
                      <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7 4.5 11.5 9 7 13.5" /></svg>
                    </button>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setJournalCalOffset(0);
                          setJournalCalOpen((o) => !o);
                        }}
                        className="flex items-center gap-1 rounded-[8px] px-2 py-1 text-[17px] font-bold text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                      >
                        {jLabel}
                        <ChevronDown />
                      </button>
                      {journalCalOpen && (() => {
                        const base = new Date();
                        base.setDate(1);
                        base.setMonth(base.getMonth() + journalCalOffset);
                        const py = base.getFullYear();
                        const pm = base.getMonth();
                        const mName = base.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
                        const dCount = new Date(py, pm + 1, 0).getDate();
                        const firstD = (new Date(py, pm, 1).getDay() + 6) % 7;
                        const todayMs = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
                        return (
                          <div className="absolute left-0 top-full z-40 mt-1.5 w-[288px] rounded-[12px] border border-[#ebebeb] bg-white p-3.5 shadow-[0_8px_28px_rgba(0,0,0,0.12)]">
                            <div className="mb-3 flex items-center justify-between">
                              <button type="button" onClick={() => setJournalCalOffset((o) => o - 1)} className="flex h-7 w-7 items-center justify-center rounded-[6px] hover:bg-[#f2f2f2] cursor-pointer">
                                <svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4.5 6.5 9l4.5 4.5" /></svg>
                              </button>
                              <span className="text-[14.5px] font-semibold text-[#000000]">{mName}</span>
                              <button type="button" onClick={() => setJournalCalOffset((o) => o + 1)} className="flex h-7 w-7 items-center justify-center rounded-[6px] hover:bg-[#f2f2f2] cursor-pointer">
                                <svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7 4.5 11.5 9 7 13.5" /></svg>
                              </button>
                            </div>
                            <div className="mb-1.5 grid grid-cols-7 text-center text-[11.5px] text-[#707070]">
                              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d}>{d}</span>)}
                            </div>
                            <div className="grid grid-cols-7 gap-1">
                              {Array.from({ length: firstD }, (_, i) => <span key={`ep-${i}`} />)}
                              {Array.from({ length: dCount }, (_, i) => {
                                const day = i + 1;
                                const cellDate = new Date(py, pm, day);
                                const isSel = cellDate.getFullYear() === jDate.getFullYear() && cellDate.getMonth() === jDate.getMonth() && cellDate.getDate() === jDate.getDate();
                                const isFuture = cellDate.getTime() > todayMs;
                                return (
                                  <button
                                    key={day}
                                    type="button"
                                    onClick={() => {
                                      const diff = Math.round((cellDate.getTime() - todayMs) / 86400000);
                                      setJournalDayOffset(diff);
                                      setJournalCalOpen(false);
                                    }}
                                    className={cn(
                                      'flex h-[32px] w-full items-center justify-center rounded-[7px] text-[13px] cursor-pointer transition-colors',
                                      isSel
                                        ? 'bg-[#1a1a1a] font-bold text-white underline underline-offset-4'
                                        : isFuture
                                          ? 'text-[#b2b5be] hover:bg-[#f2f2f2]'
                                          : 'text-[#000000] hover:bg-[#f2f2f2]',
                                    )}
                                  >
                                    {day}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                    <span className={cn('inline-flex h-[20px] items-center rounded-[4px] px-[6px] text-[11px] font-semibold tracking-wide uppercase', dayStarted ? 'bg-[#dcf3ef] text-[#089981]' : 'bg-[rgba(99,99,99,0.15)] text-[#000000]')}>
                      {dayStarted ? 'LIVE' : 'PLANNING'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="flex items-center gap-1.5 text-[13.5px] font-normal text-[#000000]">
                      <span aria-hidden="true">🔥</span>
                      <span>1 day in a row</span>
                    </span>
                    {dayStarted ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setDayStarted(false)}
                          className="h-[34px] rounded-[8px] border border-[#ebebeb] bg-white px-[11px] text-[14px] font-normal text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                        >
                          Edit plan
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            document.getElementById('journal-day-log')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          }}
                          className="h-[34px] rounded-[8px] border border-[#222222] bg-[#222222] px-[11px] text-[14px] font-normal text-white hover:bg-[#333333] cursor-pointer"
                        >
                          Go to review
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setDayStarted(true);
                          const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
                          setDayLogs((prev) =>
                            prev.some((l) => l.kind === 'start')
                              ? prev
                              : [{ time: nowStr, text: 'Day started', kind: 'start' }, ...prev],
                          );
                        }}
                        className="h-[34px] rounded-[8px] border border-[#222222] bg-[#222222] px-[11px] text-[14px] font-normal text-white hover:bg-[#333333] cursor-pointer"
                      >
                        Start day
                      </button>
                    )}
                  </div>
                </div>

                {/* LIVE mode: side-by-side Net PnL & Closed trades + horizontal Daily limits tracker */}
                {dayStarted && (() => {
                  const dayTrades = filtered.filter((t) => {
                    const dt = new Date(t.exitTime);
                    return dt.getFullYear() === jDate.getFullYear() && dt.getMonth() === jDate.getMonth() && dt.getDate() === jDate.getDate();
                  });
                  const dStats = calcSideStats(dayTrades);
                  const dLong = dayTrades.filter((t) => t.side === 'buy').length;
                  const dShort = dayTrades.filter((t) => t.side === 'sell').length;
                  const dVol = dayTrades.reduce((a, t) => a + Math.abs(t.entryPrice * t.qty), 0);
                  const targetNum = Math.max(1, Number(dailyLimits.target) || 1);
                  const lossNum = Math.max(1, Number(dailyLimits.loss) || 1);
                  const ddNum = Math.max(1, Number(dailyLimits.maxDd) || 1);
                  const maxTNum = Math.max(1, Number(dailyLimits.maxTrades) || 1);
                  const limitRows = [
                    { label: 'Profit target', cur: `${dStats.netPnl > 0 ? dStats.netPnl.toFixed(0) : 0} USD`, max: `${dailyLimits.target || 0} USD`, pct: Math.min(100, (Math.max(0, dStats.netPnl) / targetNum) * 100), color: '#089981' },
                    { label: 'Daily loss limit', cur: `${dStats.netPnl < 0 ? Math.abs(dStats.netPnl).toFixed(0) : 0} USD`, max: `${dailyLimits.loss || 0} USD`, pct: Math.min(100, (Math.max(0, -dStats.netPnl) / lossNum) * 100), color: '#f23645' },
                    { label: 'Max drawdown', cur: `${dStats.maxDd.toFixed(0)} USD`, max: `${dailyLimits.maxDd || 0} USD`, pct: Math.min(100, (dStats.maxDd / ddNum) * 100), color: '#f23645' },
                    { label: 'Max trades', cur: `${dStats.total}`, max: `${dailyLimits.maxTrades || 0}`, pct: Math.min(100, (dStats.total / maxTNum) * 100), color: '#2962ff' },
                    { label: 'Max consecutive losses', cur: '0', max: `${dailyLimits.maxConsecLoss || 0}`, pct: 0, color: '#f23645' },
                  ];
                  return (
                    <>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="rounded-[12px] border border-[#f2f2f2] bg-white px-4 py-3.5 space-y-3">
                          <div>
                            <div className="text-[14px] font-semibold text-[#000000]">Net PnL</div>
                            <div className={cn('mt-1 text-[28px] font-bold leading-none tabular-nums', dStats.total === 0 ? 'text-[#000000]' : dStats.netPnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                              {dStats.total === 0 ? '—' : `${dStats.netPnl >= 0 ? '+' : '−'}${Math.abs(dStats.netPnl).toFixed(2)}`}
                            </div>
                            <div className="mt-1 text-[12px] text-[#707070]">Open PnL 0 USD</div>
                          </div>
                          <div className="space-y-1.5 text-[13.5px] border-t border-[#f0f3fa] pt-2.5">
                            <div className="flex justify-between"><span className="text-[#000000]">Gross profit</span><span className="tabular-nums">{dStats.grossProfit > 0 ? `+${dStats.grossProfit.toFixed(2)} USD` : '—'}</span></div>
                            <div className="flex justify-between"><span className="text-[#000000]">Gross loss</span><span className="tabular-nums">{dStats.grossLoss > 0 ? `−${dStats.grossLoss.toFixed(2)} USD` : '—'}</span></div>
                            <div className="flex justify-between"><span className="text-[#000000]">Fees</span><span>—</span></div>
                            <div className="flex justify-between border-t border-[#f0f3fa] pt-1.5"><span className="text-[#000000]">Profit factor</span><span className="tabular-nums">{dStats.total > 0 ? dStats.pf.toFixed(2) : '—'}</span></div>
                          </div>
                        </div>

                        <div className="rounded-[12px] border border-[#f2f2f2] bg-white px-4 py-3.5 space-y-3">
                          <div>
                            <div className="text-[14px] font-semibold text-[#000000]">Closed trades</div>
                            <div className="mt-1 text-[28px] font-bold leading-none text-[#000000] tabular-nums">{dStats.total}</div>
                            <div className="mt-1 text-[12px] text-[#707070]">0 open trades</div>
                          </div>
                          <div className="space-y-1.5 text-[13.5px] border-t border-[#f0f3fa] pt-2.5">
                            <div className="flex justify-between"><span className="text-[#000000]">Win rate</span><span className="tabular-nums">{dStats.total > 0 ? `${dStats.winRate.toFixed(1)}%` : '—'}</span></div>
                            <div className="flex justify-between"><span className="text-[#000000]">Longs / Shorts</span><span className="tabular-nums">{dLong} / {dShort}</span></div>
                            <div className="flex justify-between"><span className="text-[#000000]">Average trade volume</span><span className="tabular-nums">{dVol > 0 ? `${(dVol / dStats.total).toFixed(0)} USD` : '—'}</span></div>
                            <div className="flex justify-between border-t border-[#f0f3fa] pt-1.5"><span className="text-[#000000]">Traded volume</span><span className="tabular-nums">{dVol > 0 ? `${dVol.toFixed(0)} USD` : '—'}</span></div>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-[12px] border border-[#f2f2f2] bg-white px-4 py-3.5 space-y-3">
                        <h3 className="text-[16px] font-semibold text-[#000000]">Daily limits</h3>
                        <div className="space-y-3">
                          {limitRows.map((lr) => (
                            <div key={lr.label} className="grid grid-cols-[158px_1fr_92px] items-center gap-3 text-[13.5px]">
                              <span className="text-[#000000]">{lr.label}</span>
                              <div className="relative h-[5px] w-full rounded-full bg-[#ebebeb]">
                                <div className="h-full rounded-full" style={{ width: `${lr.pct}%`, backgroundColor: lr.color }} />
                                <span className="absolute left-1/2 -top-[4px] h-[13px] w-[1.5px] -translate-x-1/2 bg-[#1a1a1a]" />
                              </div>
                              <span className="text-right tabular-nums text-[12.5px] text-[#000000]">
                                <b>{lr.cur}</b> <span className="text-[#707070]">/ {lr.max}</span>
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  );
                })()}

                {/* Day timeline card (exact tv-journal-daily-spec.json: 12px 16px pad, #f2f2f2 border) */}
                <div className="rounded-[12px] border border-[#f2f2f2] bg-white px-4 py-3 space-y-4">
                  <h3 className="text-[16px] font-semibold text-[#000000]">Day timeline</h3>
                  {plannedSyms.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-1 pt-5 pb-3 text-center">
                      <div className="text-[14px] font-bold text-[#000000]">No symbols yet</div>
                      <div className="text-[14px] leading-[18px] font-normal text-[#555555]">Add the symbols you plan to trade to see their sessions, market events, and trades.</div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {plannedSyms.map((s) => (
                        <span key={s} className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#ebebeb] bg-[#fafafa] px-3 py-1.5 text-[13px] font-semibold text-[#000000]">
                          {s}
                          <button type="button" onClick={() => setPlannedSyms((p) => p.filter((x) => x !== s))} className="text-[#787b86] hover:text-[#f23645] cursor-pointer">×</button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center justify-center gap-2">
                    <div className="relative inline-flex">
                        <div className="inline-flex h-[34px] items-center overflow-hidden rounded-[8px] border border-[#222222] bg-[#222222] text-[14px] font-normal text-white">
                          <button
                            type="button"
                            onClick={() => {
                              setAddSymMenuOpen(false);
                              setFromYesterdayOpen(false);
                              setSymDraft([]);
                              setSymQuery('');
                              setSymCat('All');
                              setShowAddSymInput(true);
                            }}
                            className="flex h-full items-center gap-1.5 px-[11px] hover:bg-[#333333] cursor-pointer"
                          >
                            <svg viewBox="0 0 18 18" width="18" height="18" className="text-white">
                              <path fill="currentColor" d="M9.5 4.5h-1v4h-4v1h4v4h1v-4h4v-1h-4v-4Z" />
                            </svg>
                            <span>Add symbol</span>
                          </button>
                          <span className="h-5 w-px bg-white/25" />
                          <button
                            type="button"
                            onClick={() => {
                              setAddSymMenuOpen((o) => !o);
                              setFromYesterdayOpen(false);
                            }}
                            title="More options"
                            className="flex h-full items-center px-2 hover:bg-[#333333] cursor-pointer"
                          >
                            <svg viewBox="0 0 18 18" width="18" height="18" fill="none" className={cn('text-white transition-transform', addSymMenuOpen && 'rotate-180')}>
                              <path fill="currentColor" d="m14.078 7.827-.99-1.128L9 10.29 4.911 6.7l-.99 1.128L9 12.285z" />
                            </svg>
                          </button>
                        </div>
                        {addSymMenuOpen && (() => {
                          const recentSyms = [...new Set([...plannedSyms, ...trades.map((t) => t.symbol)])].slice(0, 6);
                          return (
                            <div className="absolute right-0 top-full z-40 mt-1.5 rounded-[10px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.12)] text-[14px]">
                              <button
                                type="button"
                                onMouseEnter={() => setFromYesterdayOpen(true)}
                                onClick={() => setFromYesterdayOpen((o) => !o)}
                                className="flex w-[166px] items-center justify-between rounded-[7px] px-3 py-1.5 text-left text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                              >
                                <span>From yesterday</span>
                                <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 2.5 8 6l-3.5 3.5" /></svg>
                              </button>
                              {fromYesterdayOpen && (
                                <div className="absolute left-full top-0 -ml-px w-[212px] rounded-[10px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.12)] text-[14px]">
                                  {recentSyms.length > 0 && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPlannedSyms((prev) => [...new Set([...prev, ...recentSyms])]);
                                          setAddSymMenuOpen(false);
                                          setFromYesterdayOpen(false);
                                        }}
                                        className="flex w-full items-center rounded-[7px] px-2.5 py-1.5 text-left font-normal text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                                      >
                                        Add all
                                      </button>
                                      <div className="my-1 h-px bg-[#f0f3fa]" />
                                    </>
                                  )}
                                  {recentSyms.length === 0 ? (
                                    <div className="px-2.5 py-1.5 text-[13px] text-[#707070]">No recent symbols</div>
                                  ) : (
                                    recentSyms.map((sym) => {
                                      const added = plannedSyms.includes(sym);
                                      return (
                                        <button
                                          key={sym}
                                          type="button"
                                          onClick={() => {
                                            setPlannedSyms((prev) => (added ? prev.filter((x) => x !== sym) : [...prev, sym]));
                                          }}
                                          className="flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                                        >
                                          <span className="flex items-center gap-2.5 min-w-0">
                                            <span
                                              className={cn(
                                                'flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border text-[11px]',
                                                added ? 'border-[#1a1a1a] bg-[#1a1a1a] text-white' : 'border-[#b2b5be] bg-white',
                                              )}
                                            >
                                              {added ? '✓' : ''}
                                            </span>
                                            <span className="truncate font-normal">{sym}</span>
                                          </span>
                                          <span className="text-[11px] text-[#787b86]">SPOT</span>
                                        </button>
                                      );
                                    })
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                  </div>
                </div>

                {/* Daily limits & Daily check-in cards (shown in PLANNING mode; click Edit plan to reopen) */}
                {!dayStarted && (
                  <>
                {/* Daily limits card */}
                <div className="rounded-[12px] border border-[#f2f2f2] bg-white px-4 py-3 space-y-4">
                  <h3 className="text-[16px] font-semibold text-[#000000]">Daily limits</h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {([
                      ['target', 'Profit target', 'USD'],
                      ['loss', 'Daily loss limit', 'USD'],
                      ['maxDd', 'Max drawdown', 'USD'],
                      ['maxTrades', 'Max trades', ''],
                      ['maxConsecLoss', 'Max consecutive losses', ''],
                    ] as const).map(([key, label, unit]) => (
                      <label key={key} className="block space-y-1.5">
                        <span className="flex items-center gap-1.5 text-[14px] leading-[18px] font-normal text-[#707070]">
                          {label}
                          {key === 'maxDd' && <TvInfoIcon />}
                        </span>
                        <div className="flex h-[40px] items-center rounded-[8px] border border-[#e0e3eb] bg-white pl-3 pr-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={dailyLimits[key]}
                            onChange={(e) => setDailyLimits((prev) => ({ ...prev, [key]: e.target.value }))}
                            className="w-full bg-transparent text-[14.5px] text-[#000000] outline-none tabular-nums"
                          />
                          {unit && <span className="mr-2 text-[13.5px] font-normal text-[#5d606b]">{unit}</span>}
                          <span className="flex flex-col justify-center gap-[1px] text-[#5d606b]">
                            <button
                              type="button"
                              onClick={() => setDailyLimits((prev) => ({ ...prev, [key]: String((Number(prev[key]) || 0) + 1) }))}
                              className="flex h-[15px] w-[20px] items-center justify-center hover:text-[#000000] cursor-pointer"
                            >
                              <svg viewBox="0 0 12 8" width="11" height="7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M2 6 6 2l4 4" /></svg>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDailyLimits((prev) => ({ ...prev, [key]: String(Math.max(0, (Number(prev[key]) || 0) - 1)) }))}
                              className="flex h-[15px] w-[20px] items-center justify-center hover:text-[#000000] cursor-pointer"
                            >
                              <svg viewBox="0 0 12 8" width="11" height="7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M2 2 6 6l4-4" /></svg>
                            </button>
                          </span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Daily check-in card (exact tv-journal-daily-spec.json: moods + Sleep last night 5h-10h) */}
                <div className="rounded-[12px] border border-[#f2f2f2] bg-white px-4 py-3 space-y-3">
                  <h3 className="text-[16px] font-semibold text-[#000000]">Daily check-in</h3>
                  <div className="text-[14px] leading-[18px] font-normal text-[#707070]">How are you feeling?</div>
                  <div className="flex flex-wrap gap-2">
                    {moods.map((m) => {
                      const active = dailyMoods.includes(m);
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => toggleMood(m)}
                          className={cn(
                            'h-[28px] rounded-[8px] border px-3 text-[14px] font-normal cursor-pointer transition-colors',
                            active
                              ? 'border-[#1a1a1a] bg-[#1a1a1a] text-white'
                              : 'border-[#ebebeb] bg-white text-[#000000] hover:bg-[#f2f2f2]',
                          )}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                  <div className="pt-1 text-[14px] leading-[18px] font-normal text-[#707070]">Sleep last night</div>
                  <div className="flex flex-wrap gap-2">
                    {['5h', '6h', '7h', '8h', '9h', '10h'].map((hr) => {
                      const active = dailySleep === hr;
                      return (
                        <button
                          key={hr}
                          type="button"
                          onClick={() => setDailySleep(hr)}
                          className={cn(
                            'h-[28px] rounded-[8px] border px-3 text-[14px] font-normal cursor-pointer transition-colors',
                            active
                              ? 'border-[#1a1a1a] bg-[#1a1a1a] text-white'
                              : 'border-[#ebebeb] bg-white text-[#000000] hover:bg-[#f2f2f2]',
                          )}
                        >
                          {hr}
                        </button>
                      );
                    })}
                  </div>
                </div>
                  </>
                )}

                {/* Your daily plan rich-text editor card (matching TV screenshots) */}
                <div className="journal-plan-card relative rounded-[12px] border border-[#f2f2f2] bg-white transition-colors">
                  {/* Verbatim TV toolbar pill strip from tv-editor-bar.json */}
                  <div className="mx-3 mt-3 flex h-[46px] flex-wrap items-center justify-between gap-2 rounded-[8px] bg-[#f9f9f9] px-2 py-[6px] text-[#000000]">
                    <div className="flex flex-wrap items-center gap-2">
                    {/* + Insert menu */}
                    <div className="relative">
                      <button
                        type="button"
                        title="Insert"
                        onClick={() => {
                          setInsertMenuOpen((o) => !o);
                          setTradeMenuOpen(false);
                          setLinkMenuOpen(false);
                        }}
                        className={cn('flex h-8 w-8 items-center justify-center rounded-[6px] hover:bg-[#ebebeb] cursor-pointer', insertMenuOpen && 'bg-[#ebebeb]')}
                      >
                        <svg viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" d="M14.5 13.5H23v1h-8.5V23h-1v-8.5H5v-1h8.5V5h1z" /></svg>
                      </button>
                      {insertMenuOpen && (
                        <div className="absolute left-0 top-full z-40 mt-1 w-[154px] rounded-[10px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.12)] text-[13.5px]">
                          <button
                            type="button"
                            onClick={() => {
                              planEditorRef.current?.focus();
                              document.execCommand('insertHTML', false, '<hr class="my-2 border-[#e0e3eb]" />');
                              setInsertMenuOpen(false);
                            }}
                            className="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-1.5 text-left hover:bg-[#f2f2f2] cursor-pointer"
                          >
                            <span>—</span><span>Divider</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              planEditorRef.current?.focus();
                              document.execCommand('insertHTML', false, '<table class="my-2 w-full border-collapse text-[13px]"><tr><td class="border border-[#e0e3eb] px-2 py-1">Setup</td><td class="border border-[#e0e3eb] px-2 py-1">Trigger</td></tr><tr><td class="border border-[#e0e3eb] px-2 py-1">—</td><td class="border border-[#e0e3eb] px-2 py-1">—</td></tr></table>');
                              setInsertMenuOpen(false);
                            }}
                            className="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-1.5 text-left hover:bg-[#f2f2f2] cursor-pointer"
                          >
                            <span>⊞</span><span>Table</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setInsertMenuOpen(false);
                              setShowAddSymInput(true);
                            }}
                            className="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-1.5 text-left hover:bg-[#f2f2f2] cursor-pointer"
                          >
                            <span>$</span><span>Symbol</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Insert trade */}
                    <div className="relative">
                      <button
                        type="button"
                        title="Insert trade"
                        onClick={() => {
                          setTradeMenuOpen((o) => !o);
                          setInsertMenuOpen(false);
                          setLinkMenuOpen(false);
                        }}
                        className={cn('flex h-8 w-8 items-center justify-center rounded-[6px] hover:bg-[#ebebeb] cursor-pointer', tradeMenuOpen && 'bg-[#ebebeb]')}
                      >
                        <svg viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" d="m15.998 18.249-.658.753-5.341-4.674-5.34 4.674L4 18.249 9.999 13zm8-8.496-6 5.25-5.999-5.25.658-.753 5.341 4.675L23.338 9z" /></svg>
                      </button>
                      {tradeMenuOpen && (() => {
                        const q = tradeSearch.trim().toLowerCase();
                        const list = trades.filter((t) => !q || t.symbol.toLowerCase().includes(q)).slice(-12).reverse();
                        return (
                          <div className="absolute left-0 top-full z-40 mt-1 w-[268px] rounded-[12px] border border-[#ebebeb] bg-white p-2 shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
                            <input
                              autoFocus
                              value={tradeSearch}
                              onChange={(e) => setTradeSearch(e.target.value)}
                              placeholder="Search trades"
                              className="mb-1.5 h-[34px] w-full rounded-[8px] border border-[#2962ff] px-3 text-[13.5px] outline-none"
                            />
                            <div className="max-h-[240px] overflow-y-auto space-y-0.5">
                              {list.length === 0 ? (
                                <div className="px-2 py-3 text-center text-[12.5px] text-[#787b86]">No trades found</div>
                              ) : list.map((t) => (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => {
                                    planEditorRef.current?.focus();
                                    const badge = t.pnl >= 0 ? 'WIN' : 'LOSS';
                                    const col = t.pnl >= 0 ? '#089981' : '#f23645';
                                    document.execCommand('insertHTML', false, `<span style="display:inline-flex;align-items:center;gap:4px;padding:1px 6px;border-radius:5px;background:#f2f2f2;font-size:12.5px;margin:0 2px;"><b>${t.symbol}</b> ${badge} <span style="color:${col}">${t.pnl >= 0 ? '+' : '−'}${Math.abs(t.pnl).toFixed(2)} USD</span></span> `);
                                    setTradeMenuOpen(false);
                                  }}
                                  className="flex w-full items-center justify-between rounded-[7px] px-2.5 py-2 text-left hover:bg-[#f2f2f2] cursor-pointer"
                                >
                                  <div>
                                    <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#000000]">
                                      <span>{t.symbol}</span>
                                      <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-bold', t.pnl >= 0 ? 'bg-[#dcf3ef] text-[#089981]' : 'bg-[#fdecec] text-[#f23645]')}>
                                        {t.pnl >= 0 ? 'WIN' : 'LOSS'}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-[#787b86]">{new Date(t.exitTime).toLocaleString()}</div>
                                  </div>
                                  <span className={cn('text-[12.5px] font-semibold tabular-nums', t.pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                    {t.pnl >= 0 ? '+' : '−'}{Math.abs(t.pnl).toFixed(2)} <span className="text-[10px] font-normal">USD</span>
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    <span className="mx-1 h-4 w-px bg-[#e0e3eb]" />

                    {/* Image upload */}
                    <button
                      type="button"
                      title="Insert image"
                      onClick={() => planImgInputRef.current?.click()}
                      className="flex h-8 w-8 items-center justify-center rounded-[6px] hover:bg-[#ebebeb] cursor-pointer"
                    >
                      <svg viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" d="M21 4a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4zM4.887 22.128A3 3 0 0 0 7 23h8.875l-5.874-7.384zm8.761-3.533L17.151 23H21a3 3 0 0 0 2.952-2.47l-.025.02-5.923-7.878zM7 5a3 3 0 0 0-3 3v12c0 .456.104.887.286 1.273l5.32-6.772.39-.498.395.495 2.613 3.286 4.594-6.245.397-.542.404.537L24 18.982V8a3 3 0 0 0-3-3zm3 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4m0 1a1 1 0 1 0 0 2 1 1 0 0 0 0-2" /></svg>
                    </button>
                    <input
                      ref={planImgInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          planEditorRef.current?.focus();
                          document.execCommand('insertHTML', false, `<img src="${String(reader.result)}" alt="${file.name}" style="max-width:100%;border-radius:8px;margin:6px 0;" />`);
                        };
                        reader.readAsDataURL(file);
                        e.target.value = '';
                      }}
                    />

                    {/* Heading / Bold / Italic / Lists (verbatim tv-editor-bar.json) */}
                    <button type="button" title="Heading" onClick={() => { planEditorRef.current?.focus(); document.execCommand('formatBlock', false, 'h3'); }} className="flex h-8 w-8 items-center justify-center rounded-[6px] hover:bg-[#ebebeb] cursor-pointer">
                      <svg viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" d="M10.2998 5C10.4103 5 10.5 5.08974 10.5 5.2002V5.7998C10.5 5.91026 10.4103 6 10.2998 6H9.2002C9.08974 6 9 6.08974 9 6.2002V12.7998C9 12.9103 9.08974 13 9.2002 13H19.7998C19.9103 13 20 12.9103 20 12.7998V6.2002C20 6.08974 19.9103 6 19.7998 6H18.7002C18.5897 6 18.5 5.91026 18.5 5.7998V5.2002C18.5 5.08974 18.5897 5 18.7002 5H22.2998C22.4103 5 22.5 5.08974 22.5 5.2002V5.7998C22.5 5.91026 22.4103 6 22.2998 6H21.2002C21.0897 6 21 6.08974 21 6.2002V21.7998C21 21.9103 21.0897 22 21.2002 22H22.2998C22.4103 22 22.5 22.0897 22.5 22.2002V22.7998C22.5 22.9103 22.4103 23 22.2998 23H18.7002C18.5897 23 18.5 22.9103 18.5 22.7998V22.2002C18.5 22.0897 18.5897 22 18.7002 22H19.7998C19.9103 22 20 21.9103 20 21.7998V14.2002C20 14.0897 19.9103 14 19.7998 14H9.2002C9.08974 14 9 14.0897 9 14.2002V21.7998C9 21.9103 9.08974 22 9.2002 22H10.2998C10.4103 22 10.5 22.0897 10.5 22.2002V22.7998C10.5 22.9103 10.4103 23 10.2998 23H6.7002C6.58974 23 6.5 22.9103 6.5 22.7998V22.2002C6.5 22.0897 6.58974 22 6.7002 22H7.7998C7.91026 22 8 21.9103 8 21.7998V6.2002C8 6.08974 7.91026 6 7.7998 6H6.7002C6.58974 6 6.5 5.91026 6.5 5.7998V5.2002C6.5 5.08974 6.58974 5 6.7002 5H10.2998Z" /></svg>
                    </button>
                    <button type="button" title="Bold" onClick={() => { planEditorRef.current?.focus(); document.execCommand('bold'); }} className="flex h-8 w-8 items-center justify-center rounded-[6px] hover:bg-[#ebebeb] cursor-pointer">
                      <svg viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" d="M14.719 5A4.28 4.28 0 0 1 19 9.281a4.7 4.7 0 0 1-1.298 3.248A5.7 5.7 0 0 1 21 17.697 5.303 5.303 0 0 1 15.697 23H8V5zM10 21h5.697A3.303 3.303 0 0 0 19 17.697 3.7 3.7 0 0 0 15.303 14H10zm0-9h4.281A2.72 2.72 0 0 0 17 9.281 2.28 2.28 0 0 0 14.719 7H10z" /></svg>
                    </button>
                    <button type="button" title="Italic" onClick={() => { planEditorRef.current?.focus(); document.execCommand('italic'); }} className="flex h-8 w-8 items-center justify-center rounded-[6px] hover:bg-[#ebebeb] cursor-pointer">
                      <svg viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" d="M23 6h-6.094L12.91 22H19v1H6v-1h5.879l3.996-16H10V5h13z" /></svg>
                    </button>
                    <button type="button" title="Bullet list" onClick={() => { planEditorRef.current?.focus(); document.execCommand('insertUnorderedList'); }} className="flex h-8 w-8 items-center justify-center rounded-[6px] hover:bg-[#ebebeb] cursor-pointer">
                      <svg viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" d="M6 19.501a1 1 0 1 1 0 2 1 1 0 0 1 0-2m17 1.5H11v-1h12zm-17-8.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2m17 1.5H11v-1h12zM5.995 5.5a1 1 0 1 1-.002 2.002A1 1 0 0 1 5.995 5.5M23 7.001H11v-1h12z" /></svg>
                    </button>
                    <button type="button" title="Numbered list" onClick={() => { planEditorRef.current?.focus(); document.execCommand('insertOrderedList'); }} className="flex h-8 w-8 items-center justify-center rounded-[6px] hover:bg-[#ebebeb] cursor-pointer">
                      <svg viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" d="M6.788 17a1.87 1.87 0 0 1 1.33.607c.298.335.47.692.53 1.056.058.362-.001.7-.11.99-.214.566-.638 1.007-.882 1.245l-.005.003-1.157 1.1H9v1H5.241a.501.501 0 0 1-.344-.862l2.066-1.962c.229-.223.509-.534.639-.877a.9.9 0 0 0 .058-.479c-.024-.15-.1-.333-.282-.54-.27-.273-.608-.324-.933-.225-.346.106-.63.37-.733.659l-.168.472-.941-.337.168-.471c.221-.62.77-1.093 1.382-1.28.203-.062.418-.104.635-.099M23 21H11v-1h12zm0-7H11v-1h12zM7.006 4.001a.5.5 0 0 1 .495.5v4.5h1.5v1h-4V9h1.5V5.222l-.868.328-.469.177-.352-.937.467-.176 1.545-.582A.5.5 0 0 1 7.006 4M23 7H11V6h12z" /></svg>
                    </button>

                    {/* Link popover */}
                    <div className="relative">
                      <button
                        type="button"
                        title="Insert link"
                        onClick={() => {
                          setLinkMenuOpen((o) => !o);
                          setInsertMenuOpen(false);
                          setTradeMenuOpen(false);
                        }}
                        className={cn('flex h-8 w-8 items-center justify-center rounded-[6px] hover:bg-[#ebebeb] cursor-pointer', linkMenuOpen && 'bg-[#ebebeb]')}
                      >
                        <svg viewBox="0 0 28 28" width="22" height="22" fill="none"><path fill="currentColor" d="M9.554 12.508 6.23 15.83a4.2 4.2 0 0 0 5.939 5.94l3.323-3.324.707.707-3.323 3.324a5.2 5.2 0 1 1-7.353-7.354l3.323-3.322zm7.754-1.108L11.4 17.308l-.707-.707 5.908-5.908zm-2.184-5.876a5.2 5.2 0 0 1 7.353 7.353L19.155 16.2l-.707-.707 3.323-3.322a4.2 4.2 0 0 0-5.939-5.94l-3.323 3.324-.707-.707z" /></svg>
                      </button>
                      {linkMenuOpen && (
                        <div className="absolute left-0 top-full z-40 mt-1 flex items-center gap-1.5 rounded-[10px] border border-[#ebebeb] bg-white p-2 shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
                          <input
                            autoFocus
                            value={linkUrl}
                            onChange={(e) => setLinkUrl(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && linkUrl.trim()) {
                                const url = /^https?:\/\//i.test(linkUrl.trim()) ? linkUrl.trim() : `https://${linkUrl.trim()}`;
                                planEditorRef.current?.focus();
                                document.execCommand('insertHTML', false, `<a href="${url}" target="_blank" rel="noreferrer" style="color:#2962ff;text-decoration:underline;">${url}</a> `);
                                setLinkUrl('');
                                setLinkMenuOpen(false);
                              }
                            }}
                            placeholder="https://"
                            className="h-[32px] w-[190px] rounded-[7px] border border-[#2962ff] px-2.5 text-[13px] outline-none"
                          />
                          <button
                            type="button"
                            disabled={!linkUrl.trim()}
                            onClick={() => {
                              const url = /^https?:\/\//i.test(linkUrl.trim()) ? linkUrl.trim() : `https://${linkUrl.trim()}`;
                              planEditorRef.current?.focus();
                              document.execCommand('insertHTML', false, `<a href="${url}" target="_blank" rel="noreferrer" style="color:#2962ff;text-decoration:underline;">${url}</a> `);
                              setLinkUrl('');
                              setLinkMenuOpen(false);
                            }}
                            className="h-[32px] rounded-[7px] bg-[#1a1a1a] px-3 text-[12.5px] font-medium text-white disabled:bg-[#ebebeb] disabled:text-[#9ca3af] cursor-pointer"
                          >
                            Add
                          </button>
                        </div>
                      )}
                    </div>
                    </div>
                    <button
                      type="button"
                      title="Expand"
                      onClick={() => planEditorRef.current?.focus()}
                      className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#5d606b] hover:bg-[#ebebeb] cursor-pointer"
                    >
                      <svg viewBox="0 0 18 18" width="15" height="15" fill="none"><path fill="currentColor" d="M3 15h5v1H2v-6h1zm13-7h-1V3h-5V2h6z" /></svg>
                    </button>
                  </div>

                  {/* Editable Your daily plan template with draggable 6-dot hand grip */}
                  <div
                    className="relative"
                    onMouseMove={(e) => {
                      const ed = planEditorRef.current;
                      if (!ed) return;
                      const target = (e.target as HTMLElement).closest('h1,h2,h3,p,li,div') as HTMLElement | null;
                      if (!target || target === ed || !ed.contains(target)) return;
                      const er = ed.getBoundingClientRect();
                      const tr = target.getBoundingClientRect();
                      setGripTop(tr.top - er.top + Math.min(12, tr.height / 2));
                      setGripBlock(target);
                    }}
                    onMouseLeave={() => {
                      if (!dragBlockRef.current) setGripTop(null);
                    }}
                  >
                    {gripTop != null && gripBlock && (
                      <button
                        type="button"
                        draggable
                        title="Drag to reorder"
                        onDragStart={(e) => {
                          dragBlockRef.current = gripBlock;
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', 'block');
                        }}
                        onDragEnd={() => {
                          planEditorRef.current?.querySelectorAll('[data-drop-target]').forEach((el) => el.removeAttribute('data-drop-target'));
                          dragBlockRef.current = null;
                        }}
                        style={{ top: `${gripTop}px` }}
                        className="absolute left-2 z-20 flex h-5 w-4 -translate-y-1/2 items-center justify-center rounded-[4px] text-[#5d606b] hover:bg-[#ebebeb] cursor-grab active:cursor-grabbing"
                      >
                        <svg viewBox="0 0 12 16" width="11" height="15" fill="currentColor">
                          <circle cx="3.5" cy="3.5" r="1.2" />
                          <circle cx="8.5" cy="3.5" r="1.2" />
                          <circle cx="3.5" cy="8" r="1.2" />
                          <circle cx="8.5" cy="8" r="1.2" />
                          <circle cx="3.5" cy="12.5" r="1.2" />
                          <circle cx="8.5" cy="12.5" r="1.2" />
                        </svg>
                      </button>
                    )}
                    <div
                      ref={planEditorRef}
                      contentEditable
                      suppressContentEditableWarning
                      onDragOver={(e) => {
                        if (!dragBlockRef.current) return;
                        e.preventDefault();
                        const ed = planEditorRef.current;
                        const target = (e.target as HTMLElement).closest('h1,h2,h3,p,li,div') as HTMLElement | null;
                        ed?.querySelectorAll('[data-drop-target]').forEach((el) => el.removeAttribute('data-drop-target'));
                        if (target && ed?.contains(target) && target !== ed && target !== dragBlockRef.current) {
                          target.setAttribute('data-drop-target', 'true');
                        }
                      }}
                      onDrop={(e) => {
                        const src = dragBlockRef.current;
                        const ed = planEditorRef.current;
                        if (!src || !ed) return;
                        e.preventDefault();
                        ed.querySelectorAll('[data-drop-target]').forEach((el) => el.removeAttribute('data-drop-target'));
                        const target = (e.target as HTMLElement).closest('h1,h2,h3,p,li,div') as HTMLElement | null;
                        if (target && ed.contains(target) && target !== ed && target !== src && !src.contains(target)) {
                          target.parentNode?.insertBefore(src, target);
                          const html = ed.innerHTML;
                          setDailyNote(html);
                          try { window.localStorage.setItem('tv_journal_plan_html_v1', html); } catch { /* ignore */ }
                        }
                        dragBlockRef.current = null;
                      }}
                      onInput={(e) => {
                        const html = e.currentTarget.innerHTML;
                        setDailyNote(html);
                        try { window.localStorage.setItem('tv_journal_plan_html_v1', html); } catch { /* ignore */ }
                      }}
                      dangerouslySetInnerHTML={{
                        __html:
                          dailyNote ||
                          `<h1 style="font-size:24px;font-weight:600;line-height:28px;color:#000000;margin:0 0 12px;">Your daily plan</h1>
<h3 style="font-size:16px;font-weight:600;line-height:22px;color:#000000;margin:0 0 6px;">Plan</h3>
<ul>
<li><strong>Bias and key levels:</strong> long above 64,000, flat below 62,500</li>
<li><strong>Setups to take:</strong> opening range breakout, A+ only</li>
<li><strong>Reasons to stay out:</strong> chop inside the range before 10:00</li>
</ul>
<h3 style="font-size:16px;font-weight:600;line-height:22px;color:#000000;margin:12px 0 6px;">Review</h3>
<ul>
<li><strong>What worked:</strong> waited for the retest before entering</li>
<li><strong>What to fix:</strong> moved my stop on the second trade</li>
<li><strong>What to do tomorrow:</strong> no trades in the first 15 minutes</li>
</ul>`,
                      }}
                      className="journal-plan-editor min-h-[210px] pl-8 pr-5 py-4 text-[14px] text-[#000000] outline-none"
                    />
                  </div>
                </div>

                {/* Day log card (shown in LIVE mode) */}
                {dayStarted && (
                  <div id="journal-day-log" className="rounded-[12px] border border-[#f2f2f2] bg-white px-4 py-3.5 space-y-3">
                    <h3 className="text-[16px] font-semibold text-[#000000]">Day log</h3>
                    <input
                      value={dayLogInput}
                      onChange={(e) => setDayLogInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && dayLogInput.trim()) {
                          const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
                          setDayLogs((prev) => [{ time: nowStr, text: dayLogInput.trim(), kind: 'note' }, ...prev]);
                          setDayLogInput('');
                        }
                      }}
                      placeholder="What are you seeing? How do you feel?"
                      className="h-[46px] w-full rounded-[8px] border border-[#e0e3eb] px-3.5 text-[14px] text-[#000000] outline-none placeholder:text-[#9ca3af]"
                    />
                    <div className="space-y-2 pt-1 text-[13.5px]">
                      {dayLogs.map((l, idx) => (
                        <div key={idx} className="flex items-center gap-2.5 text-[#000000]">
                          <span className="tabular-nums text-[12.5px] text-[#707070]">{l.time}</span>
                          {l.kind === 'start' ? (
                            <span className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full border border-[#5d606b] text-[8px] text-[#5d606b]">▷</span>
                          ) : (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#2962ff]" />
                          )}
                          <span>{l.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Trade notes for journal */}
                {filtered.length > 0 && (
                  <div className="space-y-2.5">
                    {filtered.map((t) => (
                      <div key={t.id} className="rounded-[12px] border border-[#f2f2f2] bg-white p-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 font-semibold text-[#000000]">
                            <span>{t.symbol}</span>
                            <span className={cn('rounded px-1.5 py-0.5 text-[11px] uppercase', t.side === 'buy' ? 'bg-[#dcf3ef] text-[#089981]' : 'bg-[#fdecec] text-[#f23645]')}>
                              {t.side}
                            </span>
                          </div>
                          <span className={cn('font-semibold tabular-nums', t.pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                            {t.pnl >= 0 ? '+' : '−'}{Math.abs(t.pnl).toFixed(2)} USD
                          </span>
                        </div>
                        {t.note && <p className="mt-1.5 text-[13px] text-[#5d606b]">{t.note}</p>}
                        <div className="mt-1.5 text-[11.5px] text-[#787b86]">{new Date(t.exitTime).toLocaleString()}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {tab === 'calendar' && (() => {
            const viewDate = new Date(calY, calM + calMonthOffset, 1);
            const vy = viewDate.getFullYear();
            const vm = viewDate.getMonth();
            const monthLabel = viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
            const dCount = new Date(vy, vm + 1, 0).getDate();
            const firstDow = (new Date(vy, vm, 1).getDay() + 6) % 7;
            const monthTrades = filtered.filter((t) => {
              const dt = new Date(t.exitTime);
              return dt.getFullYear() === vy && dt.getMonth() === vm;
            });
            const mPnl = monthTrades.reduce((a, t) => a + t.pnl, 0);
            const mLong = monthTrades.filter((t) => t.side === 'buy').length;
            const mShort = monthTrades.filter((t) => t.side === 'sell').length;
            const mWins = monthTrades.filter((t) => t.pnl >= 0).length;
            const mWr = monthTrades.length ? Math.round((mWins / monthTrades.length) * 100) : 0;
            const byDay = new Map<number, { pnl: number; count: number; vol: number; trades: JournalTrade[] }>();
            for (const t of monthTrades) {
              const d = new Date(t.exitTime).getDate();
              const cur = byDay.get(d) ?? { pnl: 0, count: 0, vol: 0, trades: [] };
              cur.pnl += t.pnl;
              cur.count += 1;
              cur.vol += Math.abs(t.entryPrice * t.qty);
              cur.trades.push(t);
              byDay.set(d, cur);
            }
            const fmtVol = (v: number) => v >= 1000 ? `${(v / 1000).toFixed(2)}K` : v.toFixed(2);
            const fmtTvDate = (ts: number) => {
              const dt = new Date(ts);
              const now = new Date();
              const time = dt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
              const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
              const startOfDay = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
              const diffDays = Math.round((startOfToday - startOfDay) / 86400000);
              if (diffDays === 0) return `Today, ${time}`;
              if (diffDays === 1) return `Yesterday, ${time}`;
              const dStr = dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
              return `${dStr}, ${time}`;
            };
            const fmtHold = (entry: number, exit: number) => {
              const mins = Math.max(0, Math.round((exit - entry) / 60000));
              if (mins < 60) return `${mins}m`;
              const hrs = Math.floor(mins / 60);
              if (hrs < 24) return `${hrs}h ${mins % 60}m`;
              const days = Math.floor(hrs / 24);
              return `${days}d ${hrs % 24}h`;
            };
            const symBg = (sym: string) => {
              const s = sym.toUpperCase();
              if (s.includes('BTC')) return { bg: '#f7931a', label: '₿' };
              if (s.includes('ETH')) return { bg: '#627eea', label: 'Ξ' };
              if (s.includes('EUR')) return { bg: '#1d4ed8', label: '€' };
              if (s.includes('GBP')) return { bg: '#0369a1', label: '£' };
              if (s.includes('XAU') || s.includes('GOLD')) return { bg: '#d4a017', label: 'Au' };
              return { bg: '#131722', label: s.slice(0, 2) };
            };
            const selectedInfo = calSelectedDay !== null ? byDay.get(calSelectedDay) : undefined;
            const selectedTrades = (selectedInfo?.trades ?? [])
              .slice()
              .sort((a, b) => (calExitSortDesc ? b.exitTime - a.exitTime : a.exitTime - b.exitTime));
            const colDefs: Array<{ key: keyof typeof calCols; label: string }> = [
              { key: 'status', label: 'Status' },
              { key: 'entryDate', label: 'Entry date' },
              { key: 'exitDate', label: 'Exit date' },
              { key: 'hold', label: 'Hold' },
              { key: 'filledOrders', label: 'Filled orders' },
              { key: 'qty', label: 'Quantity' },
              { key: 'volume', label: 'Volume' },
              { key: 'fees', label: 'Fees' },
              { key: 'rating', label: 'Rating' },
              { key: 'tags', label: 'Tags' },
              { key: 'pnlPct', label: 'Realized PnL %' },
              { key: 'pnl', label: 'Realized PnL' },
            ];
            return (
              <div className="space-y-4 pb-6">
                {/* Month switcher + gear */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button type="button" title="Previous month" onClick={() => { setCalMonthOffset((o) => o - 1); setCalSelectedDay(null); setCalColMenuOpen(false); }} className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer">
                      <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4.5 6.5 9l4.5 4.5" /></svg>
                    </button>
                    <button type="button" title="Next month" onClick={() => { setCalMonthOffset((o) => o + 1); setCalSelectedDay(null); setCalColMenuOpen(false); }} className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer">
                      <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7 4.5 11.5 9 7 13.5" /></svg>
                    </button>
                    <span className="flex items-center gap-1 text-[18px] font-bold text-[#000000]">
                      {monthLabel}
                      <ChevronDown />
                    </span>
                  </div>
                  <button type="button" title="Calendar settings" className="flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[#ebebeb] bg-white text-[#5d606b] hover:bg-[#f2f2f2] cursor-pointer">
                    <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.4"><circle cx="9" cy="9" r="2.2" /><path d="M9 2.5 10.6 3l1.2 1.2.5 1.6L14 7.4v3.2l-1.7 1.6-.5 1.6L10.6 15 9 15.5 7.4 15l-1.2-1.2-.5-1.6L4 10.6V7.4l1.7-1.6.5-1.6L7.4 3z" /></svg>
                  </button>
                </div>

                {/* 4 Monthly KPI cards */}
                <div className="grid grid-cols-2 gap-2.5 min-[540px]:grid-cols-4">
                  <div className="rounded-[12px] border border-[#f2f2f2] bg-white px-4 py-3.5">
                    <div className="text-[12.5px] text-[#707070]">PnL</div>
                    <div className={cn('mt-1 text-[18px] font-bold tabular-nums', mPnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                      {mPnl >= 0 ? '+' : '−'}{Math.abs(mPnl).toFixed(2)} <span className="text-[11px] font-normal">USD</span>
                    </div>
                  </div>
                  <div className="rounded-[12px] border border-[#f2f2f2] bg-white px-4 py-3.5">
                    <div className="text-[12.5px] text-[#707070]">Fees</div>
                    <div className="mt-1 text-[18px] font-bold text-[#000000] tabular-nums">0 <span className="text-[11px] font-normal">USD</span></div>
                    <div className="mt-0.5 text-[11.5px] text-[#707070]">0 USD per trade</div>
                  </div>
                  <div className="rounded-[12px] border border-[#f2f2f2] bg-white px-4 py-3.5">
                    <div className="text-[12.5px] text-[#707070]">Trades</div>
                    <div className="mt-1 text-[18px] font-bold text-[#000000] tabular-nums">{monthTrades.length}</div>
                    <div className="mt-0.5 text-[11.5px] text-[#707070]">Long {mLong} · Short {mShort}</div>
                  </div>
                  <div className="rounded-[12px] border border-[#f2f2f2] bg-white px-4 py-3.5">
                    <div className="text-[12.5px] text-[#707070]">Win rate</div>
                    <div className="mt-1 text-[18px] font-bold text-[#000000] tabular-nums">{mWr}%</div>
                    <div className="mt-0.5 text-[11.5px] text-[#707070]">{mWins} of {monthTrades.length}</div>
                  </div>
                </div>

                {/* Weekday labels */}
                <div className="grid grid-cols-7 gap-2 px-1 text-right text-[12px] text-[#5d606b]">
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d}>{d}</div>)}
                </div>

                {/* Spacious Mon-Sun calendar grid */}
                <div className="grid grid-cols-7 gap-2">
                  {Array.from({ length: firstDow }, (_, i) => (
                    <div key={`cp-${i}`} className="h-[clamp(76px,11vw,104px)]" />
                  ))}
                  {Array.from({ length: dCount }, (_, i) => {
                    const day = i + 1;
                    const info = byDay.get(day);
                    const isSelected = calSelectedDay === day;
                    return (
                      <div
                        key={day}
                        onClick={() => {
                          setCalSelectedDay((prev) => (prev === day ? null : day));
                          setCalColMenuOpen(false);
                        }}
                        onMouseEnter={(e) => {
                          if (!info) return;
                          showTip(e, (
                            <div className="min-w-[152px] space-y-1">
                              <div className="flex items-center justify-between gap-3">
                                <span className="flex items-center gap-1.5"><span className={cn('h-2 w-2 rounded-full', info.pnl >= 0 ? 'bg-[#089981]' : 'bg-[#f23645]')} /> Net PnL</span>
                                <span className={cn('font-semibold tabular-nums', info.pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                  {info.pnl >= 0 ? '+' : '−'}{Math.abs(info.pnl).toFixed(2)} USD
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-3">
                                <span className="text-white/80">Trades</span>
                                <span className="font-semibold tabular-nums">{info.count}</span>
                              </div>
                              <div className="border-t border-white/10 pt-1 text-center text-[11px] text-white/75">
                                {new Date(vy, vm, day).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                              </div>
                            </div>
                          ));
                        }}
                        onMouseLeave={hideTip}
                        className={cn(
                          'flex h-[clamp(76px,11vw,104px)] flex-col justify-between rounded-[10px] border p-2.5 transition-colors cursor-pointer',
                          !info
                            ? 'bg-white'
                            : info.pnl >= 0
                              ? 'bg-[#dcf3ef]'
                              : 'bg-[#fdecec]',
                          isSelected
                            ? 'border-[1.5px] border-[#131722]'
                            : !info
                              ? 'border-[#f2f2f2]'
                              : info.pnl >= 0
                                ? 'border-[#d3f0ea]'
                                : 'border-[#fbdcdc]',
                        )}
                      >
                        <div className="flex items-start justify-between gap-1">
                          {info ? (
                            <span className={cn('text-[14px] font-bold leading-none tabular-nums', info.pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                              {info.pnl >= 0 ? '+' : '−'}{Math.abs(info.pnl).toFixed(2)}
                            </span>
                          ) : <span />}
                          <span className="text-[12px] text-[#5d606b]">{day}</span>
                        </div>
                        {info && (
                          <div className="text-[11.5px] leading-snug text-[#5d606b]">
                            <div>{info.count} trade{info.count === 1 ? '' : 's'}</div>
                            {info.vol > 0 && <div>{fmtVol(info.vol)} volume</div>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Selected day detail drawer */}
                {calSelectedDay !== null && (
                  <div className="relative pt-3">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-[21px] font-bold text-[#000000]">
                        {new Date(vy, vm, calSelectedDay).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                      </h3>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            const today = new Date();
                            const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
                            const selMid = new Date(vy, vm, calSelectedDay).getTime();
                            setJournalDayOffset(Math.round((selMid - todayMid) / 86400000));
                            setTab('journal');
                            setCalColMenuOpen(false);
                          }}
                          className="inline-flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-[16px] font-normal text-[#0f0f0f] hover:bg-[#f2f2f2] cursor-pointer"
                        >
                          <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="2.5" y="3.5" width="15" height="12" rx="2" />
                            <path d="M5.5 7.5h4M5.5 10.5h3M11.5 10.5l1.5 1.5 2.5-3" />
                          </svg>
                          Open in Journal
                        </button>
                        <span className="h-5 w-px bg-[#e0e3eb]" />
                        <button
                          type="button"
                          title="Close day details"
                          onClick={() => { setCalSelectedDay(null); setCalColMenuOpen(false); }}
                          className="flex h-9 w-9 items-center justify-center rounded-[8px] text-[#0f0f0f] hover:bg-[#f2f2f2] cursor-pointer"
                        >
                          <svg viewBox="0 0 18 18" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="m4.5 4.5 9 9m0-9-9 9" /></svg>
                        </button>
                      </div>
                    </div>

                    {selectedTrades.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12 text-center">
                        <svg viewBox="0 0 112 96" width="124" height="106" fill="none" stroke="#0f0f0f" strokeLinecap="round" strokeLinejoin="round" className="mb-3.5">
                          <path d="M41 18c0-8 6.5-13 15-13s15 5 15 13" strokeWidth="3" />
                          <ellipse cx="56" cy="22" rx="23" ry="7.5" fill="#ffffff" strokeWidth="3" />
                          <circle cx="44" cy="22.5" r="1.5" fill="#0f0f0f" stroke="none" />
                          <circle cx="56" cy="24" r="1.5" fill="#0f0f0f" stroke="none" />
                          <circle cx="68" cy="22.5" r="1.5" fill="#0f0f0f" stroke="none" />
                          <path d="M39 28 11 86" strokeWidth="3.2" />
                          <path d="M73 28 101 86" strokeWidth="3.2" />
                          <g transform="translate(56 61) rotate(-18)">
                            <path d="M-14 -1c2-5 9-7 16-6h6l4-5 2 5 5 1-1.5 5.5-5.5 1-1 3.5-1 11h-3.5v-8.5l-10 1v7.5h-3.5l-.5-9.5-5-1.5-2 7h-2.5l1.5-10.5c-1.5-1-2.5-2.8-2-5.5z" strokeWidth="2.8" fill="#ffffff" />
                            <path d="M-15 1c-2.5 2-4 5-4 8" strokeWidth="2.2" />
                            <circle cx="13" cy="-2" r="1.1" fill="#0f0f0f" stroke="none" />
                          </g>
                        </svg>
                        <div className="text-[21px] font-bold text-[#000000]">No trades this day</div>
                        <div className="mt-2 text-[16.5px] text-[#131722]">You can still review it in the Journal.</div>
                      </div>
                    ) : (
                      <>
                    {/* Columns picker popover */}
                    {calColMenuOpen && (
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setCalColMenuOpen(false)}
                      />
                    )}
                    {calColMenuOpen && (
                      <div className="absolute right-2 top-[52px] z-50 w-[236px] rounded-[12px] border border-[#ebebeb] bg-white py-2 shadow-[0_8px_28px_rgba(0,0,0,0.12)]">
                        <div className="space-y-0.5 px-1.5">
                          {colDefs.map((col) => {
                            const checked = calCols[col.key];
                            return (
                              <button
                                key={col.key}
                                type="button"
                                onClick={() => setCalCols((prev) => ({ ...prev, [col.key]: !prev[col.key] }))}
                                className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-[13.5px] text-[#131722] hover:bg-[#f2f2f2] cursor-pointer"
                              >
                                <span
                                  className={cn(
                                    'flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors',
                                    checked
                                      ? 'border-[#131722] bg-[#131722] text-white'
                                      : 'border-[#b2b5be] bg-white',
                                  )}
                                >
                                  {checked && (
                                    <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M2.2 6.2 4.8 8.8 9.8 3.2" />
                                    </svg>
                                  )}
                                </span>
                                <span>{col.label}</span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="my-2 border-t border-[#f0f3fa]" />
                        <div className="space-y-1 px-4 py-0.5">
                          <button
                            type="button"
                            onClick={() => setCalShowQuickNotes((v) => !v)}
                            className="flex w-full items-center justify-between py-1 text-[13.5px] text-[#131722] cursor-pointer"
                          >
                            <span>Show quick notes</span>
                            <span className={cn('relative inline-flex h-[20px] w-[36px] items-center rounded-full transition-colors', calShowQuickNotes ? 'bg-[#131722]' : 'bg-[#a3a6af]')}>
                              <span className={cn('inline-block h-[16px] w-[16px] rounded-full bg-white transition-transform', calShowQuickNotes ? 'translate-x-[18px]' : 'translate-x-[2px]')} />
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setCalGroupByDay((v) => !v)}
                            className="flex w-full items-center justify-between py-1 text-[13.5px] text-[#131722] cursor-pointer"
                          >
                            <span>Group by day</span>
                            <span className={cn('relative inline-flex h-[20px] w-[36px] items-center rounded-full transition-colors', calGroupByDay ? 'bg-[#131722]' : 'bg-[#a3a6af]')}>
                              <span className={cn('inline-block h-[16px] w-[16px] rounded-full bg-white transition-transform', calGroupByDay ? 'translate-x-[18px]' : 'translate-x-[2px]')} />
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="overflow-x-auto rounded-[12px] border border-[#f2f2f2] bg-white">
                      <table className="w-full min-w-[760px] text-left text-[13px]">
                        <thead className="border-b border-[#f2f2f2] text-[#707070]">
                          <tr>
                            <th className="py-2.5 pl-4 pr-3 font-normal align-top">
                              <div>Symbol</div>
                              <div className="text-[11.5px] text-[#131722]">{selectedTrades.length} trade{selectedTrades.length === 1 ? '' : 's'}</div>
                            </th>
                            {calCols.status && <th className="px-3 py-2.5 font-normal align-top">Status</th>}
                            {calCols.entryDate && <th className="px-3 py-2.5 font-normal align-top whitespace-nowrap">Entry date</th>}
                            {calCols.exitDate && (
                              <th className="px-3 py-2.5 font-normal align-top whitespace-nowrap">
                                <button type="button" onClick={() => setCalExitSortDesc((v) => !v)} className="inline-flex items-center gap-1 text-[#131722] cursor-pointer">
                                  Exit date
                                  <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={cn('transition-transform', !calExitSortDesc && 'rotate-180')}>
                                    <path d="M6 2.5v7M3 6.5l3 3 3-3" />
                                  </svg>
                                </button>
                              </th>
                            )}
                            {calCols.hold && <th className="px-3 py-2.5 font-normal align-top">Hold</th>}
                            {calCols.filledOrders && <th className="px-3 py-2.5 font-normal align-top whitespace-nowrap">Filled orders</th>}
                            {calCols.qty && <th className="px-3 py-2.5 font-normal text-right align-top">Quantity</th>}
                            {calCols.volume && <th className="px-3 py-2.5 font-normal text-right align-top">Volume</th>}
                            {calCols.fees && <th className="px-3 py-2.5 font-normal text-right align-top">Fees</th>}
                            {calCols.rating && <th className="px-3 py-2.5 font-normal align-top">Rating</th>}
                            {calCols.tags && <th className="px-3 py-2.5 font-normal align-top">Tags</th>}
                            {calCols.pnlPct && <th className="px-3 py-2.5 font-normal text-right align-top whitespace-nowrap">Realized PnL %</th>}
                            {calCols.pnl && <th className="px-3 py-2.5 font-normal text-right align-top whitespace-nowrap">Realized PnL</th>}
                            <th className="w-[44px] py-2.5 pl-1 pr-3 text-right align-top sticky right-0 bg-white">
                              <button
                                type="button"
                                title="Columns"
                                onClick={() => setCalColMenuOpen((v) => !v)}
                                className={cn(
                                  'inline-flex h-[28px] w-[28px] items-center justify-center rounded-[7px] text-[#5d606b] hover:bg-[#f2f2f2] cursor-pointer',
                                  calColMenuOpen && 'bg-[#f2f2f2] text-[#000000]',
                                )}
                              >
                                <svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                                  <rect x="3" y="3.5" width="3" height="11" rx="0.8" />
                                  <rect x="7.5" y="3.5" width="3" height="11" rx="0.8" />
                                  <rect x="12" y="3.5" width="3" height="11" rx="0.8" />
                                </svg>
                              </button>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedTrades.map((t) => {
                            const isExp = calExpandedIds.includes(t.id);
                            const badge = symBg(t.symbol);
                            const notional = Math.abs(t.entryPrice * t.qty);
                            const pnlPct = notional > 0 ? (t.pnl / notional) * 100 : 0;
                            const statusLabel = t.pnl > 0 ? 'WIN' : t.pnl < 0 ? 'LOSS' : 'BE';
                            const orders = [
                              {
                                id: `${t.id}_exit`,
                                type: t.side === 'buy' ? 'Market sell' : 'Market buy',
                                time: t.exitTime,
                                qtyText: `${t.side === 'buy' ? '−' : ''}${t.qty.toLocaleString()} → 0`,
                                price: t.exitPrice,
                              },
                              {
                                id: `${t.id}_entry`,
                                type: t.side === 'buy' ? 'Market buy' : 'Market sell',
                                time: t.entryTime,
                                qtyText: t.qty.toLocaleString(),
                                price: t.entryPrice,
                              },
                            ].sort((a, b) => (calOrderSortDesc ? b.time - a.time : a.time - b.time));
                            const colSpan = 2 + Object.values(calCols).filter(Boolean).length;
                            return (
                              <React.Fragment key={t.id}>
                                <tr
                                  onClick={() =>
                                    setCalExpandedIds((prev) =>
                                      prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id],
                                    )
                                  }
                                  className="border-b border-[#f0f3fa] hover:bg-[#fafafa] cursor-pointer"
                                >
                                  <td className="py-3 pl-3 pr-3 whitespace-nowrap">
                                    <div className="flex items-center gap-2">
                                      <svg viewBox="0 0 18 18" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={cn('text-[#5d606b] transition-transform', !isExp && '-rotate-90')}>
                                        <path d="m4.5 6.75 4.5 4.5 4.5-4.5" />
                                      </svg>
                                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: badge.bg }}>
                                        {badge.label}
                                      </span>
                                      <span className="font-bold text-[#131722]">{t.symbol}</span>
                                      <svg viewBox="0 0 14 14" width="12" height="12" fill="none" stroke="#2962ff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M4 10 10 4M5 4h5v5" />
                                      </svg>
                                    </div>
                                  </td>
                                  {calCols.status && (
                                    <td className="px-3 py-3 whitespace-nowrap">
                                      <span
                                        className={cn(
                                          'inline-flex rounded-[6px] px-2 py-0.5 text-[11.5px] font-bold tracking-wide',
                                          statusLabel === 'WIN'
                                            ? 'bg-[#dcf3ef] text-[#089981]'
                                            : statusLabel === 'LOSS'
                                              ? 'bg-[#fdecec] text-[#f23645]'
                                              : 'bg-[#f0f3fa] text-[#5d606b]',
                                        )}
                                      >
                                        {statusLabel}
                                      </span>
                                    </td>
                                  )}
                                  {calCols.entryDate && <td className="px-3 py-3 whitespace-nowrap text-[#131722] tabular-nums">{fmtTvDate(t.entryTime)}</td>}
                                  {calCols.exitDate && <td className="px-3 py-3 whitespace-nowrap text-[#131722] tabular-nums">{fmtTvDate(t.exitTime)}</td>}
                                  {calCols.hold && (
                                    <td className="px-3 py-3 whitespace-nowrap">
                                      <span className="inline-flex rounded-[6px] bg-[#f0f3fa] px-2 py-0.5 text-[12px] font-medium text-[#131722] tabular-nums">
                                        {fmtHold(t.entryTime, t.exitTime)}
                                      </span>
                                    </td>
                                  )}
                                  {calCols.filledOrders && <td className="px-3 py-3 whitespace-nowrap text-[#131722] tabular-nums">2</td>}
                                  {calCols.qty && <td className="px-3 py-3 text-right whitespace-nowrap text-[#131722] tabular-nums">{t.qty.toLocaleString()}</td>}
                                  {calCols.volume && <td className="px-3 py-3 text-right whitespace-nowrap text-[#131722] tabular-nums">{fmtVol(notional)}</td>}
                                  {calCols.fees && <td className="px-3 py-3 text-right whitespace-nowrap text-[#707070] tabular-nums">0 USD</td>}
                                  {calCols.rating && (
                                    <td className="px-3 py-3 whitespace-nowrap text-[#f59e0b]">
                                      {t.rating ? '★'.repeat(Math.min(5, Math.max(1, t.rating))) : <span className="text-[#b2b5be]">—</span>}
                                    </td>
                                  )}
                                  {calCols.tags && (
                                    <td className="px-3 py-3 whitespace-nowrap">
                                      {t.tags && t.tags.length > 0 ? (
                                        <div className="flex items-center gap-1">
                                          {t.tags.map((tg) => (
                                            <span key={tg} className="rounded-[5px] bg-[#f0f3fa] px-1.5 py-0.5 text-[11px] text-[#131722]">{tg}</span>
                                          ))}
                                        </div>
                                      ) : <span className="text-[#b2b5be]">—</span>}
                                    </td>
                                  )}
                                  {calCols.pnlPct && (
                                    <td className={cn('px-3 py-3 text-right whitespace-nowrap tabular-nums', pnlPct >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                      {pnlPct >= 0 ? '+' : '−'}{Math.abs(pnlPct).toFixed(2)}%
                                    </td>
                                  )}
                                  {calCols.pnl && (
                                    <td className={cn('px-3 py-3 text-right whitespace-nowrap font-bold tabular-nums', t.pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                      {t.pnl >= 0 ? '+' : '−'}{Math.abs(t.pnl).toFixed(2)} <span className="text-[11px] font-normal">USD</span>
                                    </td>
                                  )}
                                  <td className="py-3 pl-1 pr-3 sticky right-0 bg-white" />
                                </tr>
                                {calShowQuickNotes && t.note && (
                                  <tr className="border-b border-[#f0f3fa] bg-[#fcfcfd]">
                                    <td colSpan={colSpan} className="px-11 py-2 text-[12.5px] text-[#5d606b]">
                                      <span className="font-semibold text-[#131722]">Note: </span>{t.note}
                                    </td>
                                  </tr>
                                )}
                                {isExp && (
                                  <tr className="bg-white">
                                    <td colSpan={colSpan} className="px-3 py-2.5">
                                      <div className="rounded-[10px] border border-[#f2f2f2] bg-[#fafafa]/70 px-4 py-2">
                                        <table className="w-full text-left text-[12.5px]">
                                          <thead>
                                            <tr className="text-[#707070]">
                                              <th className="py-2 font-normal">Order type</th>
                                              <th className="py-2 font-normal">
                                                <button type="button" onClick={() => setCalOrderSortDesc((v) => !v)} className="inline-flex items-center gap-1 text-[#131722] cursor-pointer">
                                                  Date
                                                  <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={cn('transition-transform', !calOrderSortDesc && 'rotate-180')}>
                                                    <path d="M6 2.5v7M3 6.5l3 3 3-3" />
                                                  </svg>
                                                </button>
                                              </th>
                                              <th className="py-2 font-normal">Quantity</th>
                                              <th className="py-2 text-right font-normal">Price</th>
                                            </tr>
                                          </thead>
                                          <tbody>
                                            {orders.map((o) => (
                                              <tr key={o.id} className="border-t border-[#f0f3fa] text-[#131722]">
                                                <td className="py-2.5 font-semibold">{o.type}</td>
                                                <td className="py-2.5 tabular-nums">{fmtTvDate(o.time)}</td>
                                                <td className="py-2.5 tabular-nums">{o.qtyText}</td>
                                                <td className="py-2.5 text-right tabular-nums">{o.price ? o.price.toFixed(o.price < 10 ? 5 : 2) : '—'}</td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {tab === 'trades' && (() => {
            const fmtVol = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(2)}K` : v.toFixed(2));
            const fmtTvDate = (ts: number) => {
              const dt = new Date(ts);
              const now = new Date();
              const time = dt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
              const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
              const startOfDay = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
              const diffDays = Math.round((startOfToday - startOfDay) / 86400000);
              if (diffDays === 0) return `Today, ${time}`;
              if (diffDays === 1) return `Yesterday, ${time}`;
              const dStr = dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
              return `${dStr}, ${time}`;
            };
            const fmtHold = (entry: number, exit: number) => {
              const secs = Math.max(0, Math.round((exit - entry) / 1000));
              if (secs < 60) return `${secs}s`;
              const mins = Math.floor(secs / 60);
              if (mins < 60) return `${mins}m ${secs % 60}s`;
              const hrs = Math.floor(mins / 60);
              if (hrs < 24) return `${hrs}h ${mins % 60}m`;
              const days = Math.floor(hrs / 24);
              return `${days}d ${hrs % 24}h`;
            };
            const symBg = (sym: string) => {
              const s = sym.toUpperCase();
              if (s.includes('BTC')) return { bg: '#f7931a', label: '₿' };
              if (s.includes('ETH')) return { bg: '#627eea', label: 'Ξ' };
              if (s.includes('EUR')) return { bg: '#1d4ed8', label: '€' };
              if (s.includes('GBP')) return { bg: '#0369a1', label: '£' };
              if (s.includes('SPX')) return { bg: '#dc2626', label: '500' };
              if (s.includes('XAU') || s.includes('GOLD')) return { bg: '#d4a017', label: 'Au' };
              return { bg: '#131722', label: s.slice(0, 2) };
            };
            const q = tradesSearch.trim().toLowerCase();
            const list = filtered
              .filter((t) => (!q ? true : t.symbol.toLowerCase().includes(q) || (t.note ?? '').toLowerCase().includes(q)))
              .slice()
              .sort((a, b) => (calExitSortDesc ? b.exitTime - a.exitTime : a.exitTime - b.exitTime));
            const colDefs: Array<{ key: keyof typeof calCols; label: string }> = [
              { key: 'status', label: 'Status' },
              { key: 'entryDate', label: 'Entry date' },
              { key: 'exitDate', label: 'Exit date' },
              { key: 'hold', label: 'Hold' },
              { key: 'filledOrders', label: 'Filled orders' },
              { key: 'qty', label: 'Quantity' },
              { key: 'volume', label: 'Volume' },
              { key: 'fees', label: 'Fees' },
              { key: 'rating', label: 'Rating' },
              { key: 'tags', label: 'Tags' },
              { key: 'pnlPct', label: 'Realized PnL %' },
              { key: 'pnl', label: 'Realized PnL' },
            ];
            return (
              <div className="relative pb-6">
                {calColMenuOpen && (
                  <div className="fixed inset-0 z-40" onClick={() => setCalColMenuOpen(false)} />
                )}
                {calColMenuOpen && (
                  <div className="absolute right-1 top-[44px] z-50 w-[236px] rounded-[12px] border border-[#ebebeb] bg-white py-2 shadow-[0_8px_28px_rgba(0,0,0,0.12)]">
                    <div className="space-y-0.5 px-1.5">
                      {colDefs.map((col) => {
                        const checked = calCols[col.key];
                        return (
                          <button
                            key={col.key}
                            type="button"
                            onClick={() => setCalCols((prev) => ({ ...prev, [col.key]: !prev[col.key] }))}
                            className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-[13.5px] text-[#131722] hover:bg-[#f2f2f2] cursor-pointer"
                          >
                            <span
                              className={cn(
                                'flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors',
                                checked ? 'border-[#131722] bg-[#131722] text-white' : 'border-[#b2b5be] bg-white',
                              )}
                            >
                              {checked && (
                                <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M2.2 6.2 4.8 8.8 9.8 3.2" />
                                </svg>
                              )}
                            </span>
                            <span>{col.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="my-2 border-t border-[#f0f3fa]" />
                    <div className="space-y-1 px-4 py-0.5">
                      <button type="button" onClick={() => setCalShowQuickNotes((v) => !v)} className="flex w-full items-center justify-between py-1 text-[13.5px] text-[#131722] cursor-pointer">
                        <span>Show quick notes</span>
                        <span className={cn('relative inline-flex h-[20px] w-[36px] items-center rounded-full transition-colors', calShowQuickNotes ? 'bg-[#131722]' : 'bg-[#a3a6af]')}>
                          <span className={cn('inline-block h-[16px] w-[16px] rounded-full bg-white transition-transform', calShowQuickNotes ? 'translate-x-[18px]' : 'translate-x-[2px]')} />
                        </span>
                      </button>
                      <button type="button" onClick={() => setCalGroupByDay((v) => !v)} className="flex w-full items-center justify-between py-1 text-[13.5px] text-[#131722] cursor-pointer">
                        <span>Group by day</span>
                        <span className={cn('relative inline-flex h-[20px] w-[36px] items-center rounded-full transition-colors', calGroupByDay ? 'bg-[#131722]' : 'bg-[#a3a6af]')}>
                          <span className={cn('inline-block h-[16px] w-[16px] rounded-full bg-white transition-transform', calGroupByDay ? 'translate-x-[18px]' : 'translate-x-[2px]')} />
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto bg-white">
                  <table className="w-full min-w-[780px] text-left text-[14px]">
                    <thead className="border-b border-[#f0f3fa] text-[#6a6d78]">
                      <tr>
                        <th className="py-2.5 pl-2 pr-3 font-normal align-middle whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              title="Search symbol"
                              onClick={() => setTradesSearchOpen((v) => !v)}
                              className="flex h-7 w-7 items-center justify-center rounded-[7px] text-[#0f0f0f] hover:bg-[#f2f2f2] cursor-pointer"
                            >
                              <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                                <circle cx="8" cy="8" r="5" />
                                <path d="m12 12 3.5 3.5" />
                              </svg>
                            </button>
                            {tradesSearchOpen ? (
                              <input
                                autoFocus
                                value={tradesSearch}
                                onChange={(e) => setTradesSearch(e.target.value)}
                                onBlur={() => { if (!tradesSearch.trim()) setTradesSearchOpen(false); }}
                                placeholder="Filter symbol..."
                                className="h-7 w-[140px] rounded-[6px] border border-[#dbdbdb] px-2 text-[13.5px] text-[#0f0f0f] outline-none focus:border-[#0f0f0f]"
                              />
                            ) : (
                              <div>
                                <div className="text-[14px] font-normal leading-[16px] text-[#8c8c8c]">Symbol</div>
                                <div className="text-[12px] font-normal leading-[16px] text-[#000000]">{list.length} trade{list.length === 1 ? '' : 's'}</div>
                              </div>
                            )}
                          </div>
                        </th>
                        {calCols.status && <th className="px-3 py-2 text-[14px] font-normal leading-[16px] text-[#8c8c8c] whitespace-nowrap">Status</th>}
                        {calCols.entryDate && <th className="px-3 py-2 text-[14px] font-normal leading-[16px] text-[#8c8c8c] whitespace-nowrap">Entry date</th>}
                        {calCols.exitDate && (
                          <th className="px-3 py-2 font-normal whitespace-nowrap">
                            <button type="button" onClick={() => setCalExitSortDesc((v) => !v)} className="inline-flex items-center gap-1 text-[14px] font-medium leading-[16px] text-[#000000] cursor-pointer">
                              Exit date
                              <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={cn('transition-transform', !calExitSortDesc && 'rotate-180')}>
                                <path d="M6 2.5v7M3 6.5l3 3 3-3" />
                              </svg>
                            </button>
                          </th>
                        )}
                        {calCols.hold && <th className="px-3 py-2 text-[14px] font-normal leading-[16px] text-[#8c8c8c] whitespace-nowrap">Hold</th>}
                        {calCols.filledOrders && <th className="px-3 py-2 text-[14px] font-normal leading-[16px] text-[#8c8c8c] whitespace-nowrap">Filled orders</th>}
                        {calCols.qty && <th className="px-3 py-2 text-[14px] font-normal leading-[16px] text-[#8c8c8c] text-right whitespace-nowrap">Quantity</th>}
                        {calCols.volume && <th className="px-3 py-2 text-[14px] font-normal leading-[16px] text-[#8c8c8c] text-right whitespace-nowrap">Volume</th>}
                        {calCols.fees && <th className="px-3 py-2 text-[14px] font-normal leading-[16px] text-[#8c8c8c] text-right whitespace-nowrap">Fees</th>}
                        {calCols.rating && <th className="px-3 py-2 text-[14px] font-normal leading-[16px] text-[#8c8c8c] whitespace-nowrap">Rating</th>}
                        {calCols.tags && <th className="px-3 py-2 text-[14px] font-normal leading-[16px] text-[#8c8c8c] whitespace-nowrap">Tags</th>}
                        {(calCols.pnlPct || calCols.pnl) && (
                          <th colSpan={(calCols.pnlPct ? 1 : 0) + (calCols.pnl ? 1 : 0)} className="px-3 py-2 text-[14px] font-normal leading-[16px] text-[#8c8c8c] text-right whitespace-nowrap">
                            Realized PnL
                          </th>
                        )}
                        <th className="w-[44px] py-2.5 pl-1 pr-2 text-right sticky right-0 bg-white">
                          <button
                            type="button"
                            title="Columns"
                            onClick={() => setCalColMenuOpen((v) => !v)}
                            className={cn(
                              'inline-flex h-[28px] w-[28px] items-center justify-center rounded-[7px] text-[#131722] hover:bg-[#f2f2f2] cursor-pointer',
                              calColMenuOpen && 'bg-[#f2f2f2]',
                            )}
                          >
                            <svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                              <rect x="3" y="3.5" width="3" height="11" rx="0.8" />
                              <rect x="7.5" y="3.5" width="3" height="11" rx="0.8" />
                              <rect x="12" y="3.5" width="3" height="11" rx="0.8" />
                            </svg>
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.length === 0 ? (
                        <tr>
                          <td colSpan={14} className="py-12 text-center text-[14px] text-[#707070]">
                            No trades match the current filters.
                          </td>
                        </tr>
                      ) : list.map((t) => {
                        const isExp = calExpandedIds.includes(t.id);
                        const badge = symBg(t.symbol);
                        const notional = Math.abs(t.entryPrice * t.qty);
                        const pnlPct = notional > 0 ? (t.pnl / notional) * 100 : 0;
                        const statusLabel = t.pnl > 0 ? 'WIN' : t.pnl < 0 ? 'LOSS' : 'BE';
                        const isLong = t.side === 'buy';
                        const orders = [
                          {
                            id: `${t.id}_exit`,
                            type: isLong ? 'Market sell' : 'Market buy',
                            time: t.exitTime,
                            qtyText: `${isLong ? '−' : ''}${t.qty.toLocaleString()} → 0`,
                            price: t.exitPrice,
                          },
                          {
                            id: `${t.id}_entry`,
                            type: isLong ? 'Market buy' : 'Market sell',
                            time: t.entryTime,
                            qtyText: t.qty.toLocaleString(),
                            price: t.entryPrice,
                          },
                        ].sort((a, b) => (calOrderSortDesc ? b.time - a.time : a.time - b.time));
                        const colSpan = 2 + Object.values(calCols).filter(Boolean).length;
                        return (
                          <React.Fragment key={t.id}>
                            <tr
                              onClick={() =>
                                setCalExpandedIds((prev) =>
                                  prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id],
                                )
                              }
                              className="group border-b border-[#f0f3fa] hover:bg-[#fafafa] cursor-pointer"
                            >
                              <td className="py-3 pl-2 pr-3 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <svg viewBox="0 0 18 18" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={cn('text-[#5d606b] transition-transform', !isExp && '-rotate-90')}>
                                    <path d="m4.5 6.75 4.5 4.5 4.5-4.5" />
                                  </svg>
                                  <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-bold text-white', badge.label.length > 2 ? 'text-[8.5px]' : 'text-[11px]')} style={{ backgroundColor: badge.bg }}>
                                    {badge.label}
                                  </span>
                                  <span className="font-bold text-[#131722]">{t.symbol}</span>
                                  {isLong ? (
                                    <svg viewBox="0 0 14 14" width="12" height="12" fill="none" stroke="#2962ff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 10 10 4M5 4h5v5" /></svg>
                                  ) : (
                                    <svg viewBox="0 0 14 14" width="12" height="12" fill="none" stroke="#f23645" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4l6 6M5 10h5V5" /></svg>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setNoteTradeId((prev) => (prev === t.id ? null : t.id));
                                    }}
                                    onMouseEnter={(e) => showTip(e, <span>Add note to trade</span>)}
                                    onMouseLeave={hideTip}
                                    className={cn(
                                      'ml-auto flex h-6 w-6 items-center justify-center rounded-[5px] text-[#707070] hover:bg-[#ebebeb] hover:text-[#131722] cursor-pointer transition-opacity',
                                      (tradeMeta[t.id]?.note || t.note || noteTradeId === t.id) ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
                                    )}
                                  >
                                    <svg viewBox="0 0 18 18" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5v6a1.5 1.5 0 0 1-1.5 1.5H8L4.5 15v-3H4.5A1.5 1.5 0 0 1 3 10.5z" />
                                      <path d="M6.5 6.5h5M6.5 9h3" />
                                    </svg>
                                  </button>
                                </div>
                              </td>
                              {calCols.status && (
                                <td className="px-3 py-3 whitespace-nowrap">
                                  <span
                                    className={cn(
                                      'inline-flex rounded-[6px] px-2 py-0.5 text-[11.5px] font-bold tracking-wide',
                                      statusLabel === 'WIN'
                                        ? 'bg-[#dcf3ef] text-[#089981]'
                                        : statusLabel === 'LOSS'
                                          ? 'bg-[#fdecec] text-[#f23645]'
                                          : 'bg-[#f0f3fa] text-[#5d606b]',
                                    )}
                                  >
                                    {statusLabel}
                                  </span>
                                </td>
                              )}
                              {calCols.entryDate && <td className="px-3 py-3 whitespace-nowrap text-[#131722] tabular-nums">{fmtTvDate(t.entryTime)}</td>}
                              {calCols.exitDate && <td className="px-3 py-3 whitespace-nowrap text-[#131722] tabular-nums">{fmtTvDate(t.exitTime)}</td>}
                              {calCols.hold && (
                                <td className="px-3 py-3 whitespace-nowrap">
                                  <span className="inline-flex rounded-[6px] bg-[#f0f3fa] px-2 py-0.5 text-[12px] font-medium text-[#131722] tabular-nums">
                                    {fmtHold(t.entryTime, t.exitTime)}
                                  </span>
                                </td>
                              )}
                              {calCols.filledOrders && <td className="px-3 py-3 whitespace-nowrap text-[#131722] tabular-nums">2</td>}
                              {calCols.qty && <td className="px-3 py-3 text-right whitespace-nowrap text-[#131722] tabular-nums">{t.qty ? t.qty.toLocaleString() : '—'}</td>}
                              {calCols.volume && <td className="px-3 py-3 text-right whitespace-nowrap text-[#131722] tabular-nums">{notional > 0 ? fmtVol(notional) : '—'}</td>}
                              {calCols.fees && <td className="px-3 py-3 text-right whitespace-nowrap text-[#707070] tabular-nums">0 USD</td>}
                              {calCols.rating && (() => {
                                const curRating = tradeMeta[t.id]?.rating ?? t.rating ?? 0;
                                return (
                                  <td className="px-3 py-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                    <div className="inline-flex items-center gap-0.5">
                                      {[1, 2, 3, 4, 5].map((star) => (
                                        <button
                                          key={star}
                                          type="button"
                                          title={`Rate ${star} star${star === 1 ? '' : 's'}`}
                                          onClick={() => updateTradeMeta(t.id, { rating: curRating === star ? 0 : star })}
                                          className="cursor-pointer p-0 text-[15px] leading-none transition-transform hover:scale-110"
                                        >
                                          <svg viewBox="0 0 16 16" width="15" height="15" fill={star <= curRating ? '#0f0f0f' : 'none'} stroke={star <= curRating ? '#0f0f0f' : '#d1d4dc'} strokeWidth="1.2">
                                            <path d="M8 1.6 9.9 5.5l4.3.6-3.1 3 .7 4.3L8 11.4l-3.8 2 .7-4.3-3.1-3 4.3-.6z" />
                                          </svg>
                                        </button>
                                      ))}
                                    </div>
                                  </td>
                                );
                              })()}
                              {calCols.tags && (() => {
                                const curTags = tradeMeta[t.id]?.tags ?? t.tags ?? [];
                                const tagStyles: Record<string, string> = {
                                  Breakout: 'bg-[#fde2e1] text-[#131722]',
                                  Pullback: 'bg-[#d9e8ff] text-[#131722]',
                                  Reversal: 'bg-[#d8f1dc] text-[#131722]',
                                };
                                const baseTags = Array.from(new Set(['Breakout', 'Pullback', 'Reversal', ...curTags]));
                                const matchingTags = baseTags.filter((tg) => !tagQuery.trim() || tg.toLowerCase().includes(tagQuery.trim().toLowerCase()));
                                const toggleTag = (tg: string) => {
                                  const next = curTags.includes(tg) ? curTags.filter((x) => x !== tg) : [...curTags, tg];
                                  updateTradeMeta(t.id, { tags: next });
                                };
                                return (
                                  <td className="relative px-3 py-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                    <div className="flex items-center gap-1">
                                      {curTags.map((tg) => (
                                        <span key={tg} className={cn('rounded-[5px] px-2 py-0.5 text-[11.5px] font-medium', tagStyles[tg] ?? 'bg-[#f0f3fa] text-[#131722]')}>{tg}</span>
                                      ))}
                                      <button
                                        type="button"
                                        onClick={() => { setTagPopoverId((prev) => (prev === t.id ? null : t.id)); setTagQuery(''); }}
                                        onMouseEnter={(e) => showTip(e, <span>Add tag</span>)}
                                        onMouseLeave={hideTip}
                                        className={cn(
                                          'flex h-6 w-6 items-center justify-center rounded-[5px] text-[#5d606b] hover:bg-[#ebebeb] hover:text-[#131722] cursor-pointer transition-opacity',
                                          (curTags.length > 0 || tagPopoverId === t.id) ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
                                        )}
                                      >
                                        <svg viewBox="0 0 14 14" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M7 2.5v9M2.5 7h9" /></svg>
                                      </button>
                                    </div>
                                    {tagPopoverId === t.id && (
                                      <>
                                        <div className="fixed inset-0 z-40" onClick={() => setTagPopoverId(null)} />
                                        <div className="absolute right-0 top-[44px] z-50 w-[236px] rounded-[12px] border border-[#ebebeb] bg-white p-2 shadow-[0_8px_28px_rgba(0,0,0,0.12)]">
                                          <input
                                            autoFocus
                                            value={tagQuery}
                                            onChange={(e) => setTagQuery(e.target.value)}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter' && tagQuery.trim()) {
                                                toggleTag(tagQuery.trim());
                                                setTagQuery('');
                                              }
                                            }}
                                            placeholder="Search or add a tag"
                                            className="mb-2 h-9 w-full rounded-[8px] border border-[#dbdbdb] px-2.5 text-[13.5px] text-[#131722] outline-none focus:border-[#131722]"
                                          />
                                          <div className="space-y-0.5">
                                            {matchingTags.map((tg) => {
                                              const checked = curTags.includes(tg);
                                              return (
                                                <button
                                                  key={tg}
                                                  type="button"
                                                  onClick={() => toggleTag(tg)}
                                                  className="flex w-full items-center gap-2.5 rounded-[7px] px-2 py-1.5 text-left hover:bg-[#f2f2f2] cursor-pointer"
                                                >
                                                  <span className={cn('flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border', checked ? 'border-[#131722] bg-[#131722] text-white' : 'border-[#b2b5be] bg-white')}>
                                                    {checked && <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.2 6.2 4.8 8.8 9.8 3.2" /></svg>}
                                                  </span>
                                                  <span className={cn('rounded-[5px] px-2 py-0.5 text-[13px] font-medium', tagStyles[tg] ?? 'bg-[#f0f3fa] text-[#131722]')}>{tg}</span>
                                                </button>
                                              );
                                            })}
                                          </div>
                                        </div>
                                      </>
                                    )}
                                  </td>
                                );
                              })()}
                              {calCols.pnlPct && (
                                <td className={cn('px-3 py-3 text-right whitespace-nowrap tabular-nums', pnlPct >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                  {pnlPct >= 0 ? '+' : '−'}{Math.abs(pnlPct).toFixed(2)}%
                                </td>
                              )}
                              {calCols.pnl && (
                                <td className={cn('px-3 py-3 text-right whitespace-nowrap font-bold tabular-nums', t.pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                                  {t.pnl >= 0 ? '+' : '−'}{Math.abs(t.pnl).toFixed(2)} <span className="text-[11px] font-normal">USD</span>
                                </td>
                              )}
                              <td className="py-3 pl-1 pr-2 sticky right-0 bg-white" />
                            </tr>
                            {calShowQuickNotes && t.note && (
                              <tr className="border-b border-[#f0f3fa] bg-[#fcfcfd]">
                                <td colSpan={colSpan} className="px-11 py-2 text-[12.5px] text-[#5d606b]">
                                  <span className="font-semibold text-[#131722]">Note: </span>{t.note}
                                </td>
                              </tr>
                            )}
                            {isExp && (
                              <tr className="bg-white border-b border-[#f0f3fa]">
                                <td colSpan={colSpan} className="px-2 py-2.5">
                                  <div className="rounded-[10px] border border-[#f2f2f2] bg-[#fafafa]/70 px-4 py-2">
                                    <table className="w-full text-left text-[12.5px]">
                                      <thead>
                                        <tr className="text-[#707070]">
                                          <th className="py-2 font-normal">Order type</th>
                                          <th className="py-2 font-normal">
                                            <button type="button" onClick={() => setCalOrderSortDesc((v) => !v)} className="inline-flex items-center gap-1 text-[#131722] cursor-pointer">
                                              Date
                                              <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={cn('transition-transform', !calOrderSortDesc && 'rotate-180')}>
                                                <path d="M6 2.5v7M3 6.5l3 3 3-3" />
                                              </svg>
                                            </button>
                                          </th>
                                          <th className="py-2 font-normal">Quantity</th>
                                          <th className="py-2 text-right font-normal">Price</th>
                                          <th className="py-2 text-right font-normal">Size</th>
                                          <th className="py-2 text-right font-normal">Fee</th>
                                          <th className="py-2 text-right font-normal">Realized PnL</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {orders.map((o) => (
                                          <tr key={o.id} className="border-t border-[#f0f3fa] text-[#131722]">
                                            <td className="py-2.5 font-semibold">{o.type}</td>
                                            <td className="py-2.5 tabular-nums">{fmtTvDate(o.time)}</td>
                                            <td className="py-2.5 tabular-nums">{o.qtyText}</td>
                                            <td className="py-2.5 text-right tabular-nums">{o.price ? o.price.toFixed(o.price < 10 ? 5 : 2) : '—'}</td>
                                            <td className="py-2.5 text-right tabular-nums">{notional > 0 ? `${fmtVol(notional)} USD` : '—'}</td>
                                            <td className="py-2.5 text-right tabular-nums text-[#707070]">0.00 <span className="text-[11px]">USD</span></td>
                                            <td className={cn('py-2.5 text-right tabular-nums font-semibold', o.id.endsWith('_exit') ? (t.pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]') : 'text-[#b2b5be]')}>
                                              {o.id.endsWith('_exit') ? `${t.pnl >= 0 ? '+' : '−'}${Math.abs(t.pnl).toFixed(2)} USD` : ''}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Bottom Trade Note Drawer */}
                {noteTradeId && (() => {
                  const nt = list.find((x) => x.id === noteTradeId) ?? filtered.find((x) => x.id === noteTradeId);
                  if (!nt) return null;
                  const nBadge = symBg(nt.symbol);
                  const nIsLong = nt.side === 'buy';
                  const defaultTpl =
                    '<div style="font-weight:700;margin-bottom:4px">Setup</div><ul style="margin:0 0 12px 18px;list-style:disc"><li><b>Why I took it:</b> </li><li><b>Entry, stop, and target:</b> </li></ul>' +
                    '<div style="font-weight:700;margin-bottom:4px">Execution</div><ul style="margin:0 0 12px 18px;list-style:disc"><li><b>Plan vs. what I did:</b> </li><li><b>How I felt:</b> </li></ul>' +
                    '<div style="font-weight:700;margin-bottom:4px">Takeaways</div><ul style="margin:0 0 4px 18px;list-style:disc"><li><b>What worked:</b> </li><li><b>What to fix:</b> </li></ul>';
                  const exec = (cmd: string, val?: string) => document.execCommand(cmd, false, val);
                  return (
                    <div className={cn('fixed bottom-0 left-[66px] right-0 z-40 flex flex-col border-t border-[#ebebeb] bg-white shadow-[0_-6px_24px_rgba(0,0,0,0.08)]', noteExpanded ? 'top-[110px]' : 'h-[320px]')}>
                      <div className="flex h-[44px] shrink-0 items-center justify-between border-b border-[#f0f3fa] px-4">
                        <div className="flex items-center gap-2 text-[13.5px]">
                          <span className={cn('flex h-5 w-5 items-center justify-center rounded-full font-bold text-white', nBadge.label.length > 2 ? 'text-[7.5px]' : 'text-[10px]')} style={{ backgroundColor: nBadge.bg }}>{nBadge.label}</span>
                          <span className="font-bold text-[#131722]">{nt.symbol}</span>
                          {nIsLong ? (
                            <svg viewBox="0 0 14 14" width="12" height="12" fill="none" stroke="#2962ff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 10 10 4M5 4h5v5" /></svg>
                          ) : (
                            <svg viewBox="0 0 14 14" width="12" height="12" fill="none" stroke="#f23645" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4l6 6M5 10h5V5" /></svg>
                          )}
                          <span className="text-[#b2b5be]">•</span>
                          <span className="text-[#131722] tabular-nums">{fmtTvDate(nt.exitTime)}</span>
                          <span className="text-[#b2b5be]">•</span>
                          <span className={cn('font-semibold', nt.pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                            {nt.pnl >= 0 ? '+' : '−'}{Math.abs(nt.pnl).toFixed(2)} <span className="text-[11px] font-normal">USD</span>
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button type="button" title={noteExpanded ? 'Restore height' : 'Expand note'} onClick={() => setNoteExpanded((v) => !v)} className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#5d606b] hover:bg-[#f2f2f2] cursor-pointer">
                            <svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M11 3h4v4M7 15H3v-4M15 3l-5 5M3 15l5-5" /></svg>
                          </button>
                          <button type="button" title="Close note" onClick={() => setNoteTradeId(null)} className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#5d606b] hover:bg-[#f2f2f2] cursor-pointer">
                            <svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="m4.5 4.5 9 9m0-9-9 9" /></svg>
                          </button>
                        </div>
                      </div>
                      <div className="flex h-[40px] shrink-0 items-center gap-1 border-b border-[#f0f3fa] bg-[#fafafa] px-3 text-[#131722]">
                        <button type="button" title="Bold" onClick={() => exec('bold')} className="h-7 w-7 rounded-[6px] font-bold hover:bg-[#ebebeb] cursor-pointer">B</button>
                        <button type="button" title="Italic" onClick={() => exec('italic')} className="h-7 w-7 rounded-[6px] italic hover:bg-[#ebebeb] cursor-pointer">I</button>
                        <button type="button" title="Heading" onClick={() => exec('formatBlock', 'H3')} className="h-7 w-7 rounded-[6px] text-[13px] font-semibold hover:bg-[#ebebeb] cursor-pointer">H</button>
                        <span className="mx-1 h-4 w-px bg-[#ebebeb]" />
                        <button type="button" title="Bullet list" onClick={() => exec('insertUnorderedList')} className="flex h-7 w-7 items-center justify-center rounded-[6px] hover:bg-[#ebebeb] cursor-pointer">
                          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M5 4h8M5 8h8M5 12h8" /><circle cx="2.5" cy="4" r="1" fill="currentColor" /><circle cx="2.5" cy="8" r="1" fill="currentColor" /><circle cx="2.5" cy="12" r="1" fill="currentColor" /></svg>
                        </button>
                        <button type="button" title="Numbered list" onClick={() => exec('insertOrderedList')} className="flex h-7 w-7 items-center justify-center rounded-[6px] hover:bg-[#ebebeb] cursor-pointer">
                          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M6 4h7M6 8h7M6 12h7M2.5 3v3M2 10.5c0-.6.5-1 1-1s1 .4 1 .9c0 .5-.4.8-1 1.1L2 12.5h2" /></svg>
                        </button>
                      </div>
                      <div
                        key={nt.id}
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) => updateTradeMeta(nt.id, { note: e.currentTarget.innerHTML })}
                        dangerouslySetInnerHTML={{ __html: tradeMeta[nt.id]?.note ?? nt.note ?? defaultTpl }}
                        className="flex-1 overflow-y-auto px-6 py-4 text-[14px] leading-relaxed text-[#131722] outline-none"
                      />
                    </div>
                  );
                })()}
              </div>
            );
          })()}
        </main>
      </div>

      {showAddSymInput && (() => {
        const catalog: Array<{ sym: string; desc: string; kind: string; cat: 'Stocks' | 'Futures' | 'Forex' | 'Crypto' | 'Indices'; ex: string; bg: string; badge: string }> = [
          { sym: 'NIFTY', desc: 'Nifty 50 Index', kind: 'INDEX', cat: 'Indices', ex: 'NSE', bg: '#1e3a8a', badge: '50' },
          { sym: 'BANKNIFTY', desc: 'Nifty Bank Index', kind: 'INDEX', cat: 'Indices', ex: 'NSE', bg: '#1e3a8a', badge: 'BN' },
          { sym: 'SENSEX', desc: 'BSE Sensex Index', kind: 'INDEX', cat: 'Indices', ex: 'BSE', bg: '#2563eb', badge: 'BS' },
          { sym: 'XAUUSD', desc: 'Gold / U.S. Dollar', kind: 'COMMODITY CFD', cat: 'Forex', ex: 'OANDA', bg: '#d4a017', badge: 'Au' },
          { sym: 'BTCUSDT', desc: 'Bitcoin / TetherUS', kind: 'SPOT CRYPTO', cat: 'Crypto', ex: 'BINANCE', bg: '#f7931a', badge: '₿' },
          { sym: 'ETHUSDT', desc: 'Ethereum / TetherUS', kind: 'SPOT CRYPTO', cat: 'Crypto', ex: 'BINANCE', bg: '#627eea', badge: 'Ξ' },
          { sym: 'EURUSD', desc: 'Euro / U.S. Dollar', kind: 'FOREX', cat: 'Forex', ex: 'ICE', bg: '#0284c7', badge: '€$' },
          { sym: 'GBPUSD', desc: 'British Pound / U.S. Dollar', kind: 'FOREX', cat: 'Forex', ex: 'ICE', bg: '#0369a1', badge: '£$' },
          { sym: 'USDCHF', desc: 'U.S. Dollar / Swiss Franc', kind: 'FOREX', cat: 'Forex', ex: 'ICE', bg: '#dc2626', badge: 'CH' },
          { sym: 'SPX500', desc: 'S&P 500 Index', kind: 'INDEX', cat: 'Indices', ex: 'CBOE', bg: '#111827', badge: 'SP' },
          { sym: 'NVDA', desc: 'NVIDIA Corporation', kind: 'STOCK', cat: 'Stocks', ex: 'NASDAQ', bg: '#16a34a', badge: 'NV' },
          { sym: 'AAPL', desc: 'Apple Inc.', kind: 'STOCK', cat: 'Stocks', ex: 'NASDAQ', bg: '#18181b', badge: 'AA' },
          { sym: 'RELIANCE', desc: 'Reliance Industries', kind: 'STOCK', cat: 'Stocks', ex: 'NSE', bg: '#1d4ed8', badge: 'RI' },
        ];
        const q = symQuery.trim().toLowerCase();
        const list = catalog.filter((c) => {
          if (symCat !== 'All' && c.cat !== symCat) return false;
          if (q && !c.sym.toLowerCase().includes(q) && !c.desc.toLowerCase().includes(q)) return false;
          return true;
        });
        const toggle = (sym: string) =>
          setSymDraft((prev) => (prev.includes(sym) ? prev.filter((x) => x !== sym) : [...prev, sym]));
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-transparent p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowAddSymInput(false);
            }}
          >
            <div className="flex max-h-[84vh] w-full max-w-[680px] flex-col overflow-hidden rounded-[14px] border border-[#e0e3eb] bg-white shadow-[0_10px_36px_rgba(0,0,0,0.14)]">
              <div className="flex items-center gap-2.5 border-b border-[#f0f3fa] px-4 py-3">
                <svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="#5d606b" strokeWidth="1.5" strokeLinecap="round"><circle cx="8" cy="8" r="5" /><path d="m12 12 4 4" /></svg>
                <input
                  autoFocus
                  value={symQuery}
                  onChange={(e) => setSymQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setShowAddSymInput(false);
                    if (e.key === 'Enter' && symQuery.trim()) {
                      const s = symQuery.trim().toUpperCase();
                      setPlannedSyms((prev) => (prev.includes(s) ? prev : [...prev, s]));
                      setShowAddSymInput(false);
                    }
                  }}
                  placeholder="Symbol, ISIN, or CUSIP"
                  className="w-full bg-transparent text-[15px] text-[#000000] outline-none placeholder:text-[#787b86]"
                />
              </div>
              <div className="flex flex-wrap gap-1.5 px-4 py-2.5 border-b border-[#f0f3fa]">
                {(['All', 'Stocks', 'Futures', 'Forex', 'Crypto', 'Indices'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSymCat(cat)}
                    className={cn(
                      'rounded-full px-3 py-1 text-[13px] cursor-pointer transition-colors',
                      symCat === cat ? 'bg-[#1a1a1a] text-white font-semibold' : 'bg-[#f2f2f2] text-[#000000] hover:bg-[#e8e8e8]',
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-[#f5f5f5]">
                {list.map((c) => {
                  const picked = symDraft.includes(c.sym) || plannedSyms.includes(c.sym);
                  return (
                    <button
                      key={c.sym}
                      type="button"
                      onClick={() => toggle(c.sym)}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-[#f8f9fd] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: c.bg }}>
                          {c.badge}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold text-[#000000]">{c.sym}</div>
                          <div className="flex items-center gap-1.5 text-[12px] text-[#5d606b] truncate">
                            <span>{c.desc}</span>
                            <span className="rounded bg-[#f2f2f2] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#5d606b]">{c.kind}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[12px] text-[#5d606b]">{c.ex}</span>
                        <span className={cn('flex h-7 w-7 items-center justify-center rounded-full text-[16px]', picked ? 'bg-[#1a1a1a] text-white' : 'text-[#000000]')}>
                          {picked ? '✓' : '+'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between border-t border-[#f0f3fa] px-4 py-3">
                <span className="text-[13px] text-[#5d606b]">
                  {symDraft.length > 0 ? `${symDraft.length} selected` : 'Select symbols'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddSymInput(false)}
                    className="h-[34px] rounded-[8px] border border-[#ebebeb] bg-white px-4 text-[13.5px] font-medium text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={symDraft.length === 0 && !symQuery.trim()}
                    onClick={() => {
                      const extra = symQuery.trim() ? [symQuery.trim().toUpperCase()] : [];
                      setPlannedSyms((prev) => [...new Set([...prev, ...symDraft, ...extra])]);
                      setShowAddSymInput(false);
                    }}
                    className="h-[34px] rounded-[8px] bg-[#1a1a1a] px-4 text-[13.5px] font-medium text-white disabled:bg-[#ebebeb] disabled:text-[#9ca3af] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/15 p-4">
          <div className="w-full max-w-[380px] space-y-3 rounded-[12px] border border-[#e0e3eb] bg-white p-5 shadow-xl">
            <h3 className="text-[16px] font-semibold">Log trade</h3>
            <input
              value={draft.symbol}
              onChange={(e) => setDraft((d) => ({ ...d, symbol: e.target.value }))}
              placeholder="Symbol (e.g. BTCUSDT)"
              className="h-[34px] w-full rounded-[8px] border border-[#e0e3eb] px-3 text-[13.5px]"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={draft.side}
                onChange={(e) => setDraft((d) => ({ ...d, side: e.target.value as 'buy' | 'sell' }))}
                className="h-[34px] rounded-[8px] border border-[#e0e3eb] px-2.5 text-[13.5px]"
              >
                <option value="buy">Buy / Long</option>
                <option value="sell">Sell / Short</option>
              </select>
              <input
                type="number"
                value={draft.pnl}
                onChange={(e) => setDraft((d) => ({ ...d, pnl: e.target.value }))}
                placeholder="PnL USD"
                className="h-[34px] rounded-[8px] border border-[#e0e3eb] px-3 text-[13.5px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={draft.tag}
                onChange={(e) => setDraft((d) => ({ ...d, tag: e.target.value }))}
                placeholder="Tag (optional)"
                className="h-[34px] rounded-[8px] border border-[#e0e3eb] px-3 text-[13.5px]"
              />
              <select
                value={draft.rating}
                onChange={(e) => setDraft((d) => ({ ...d, rating: e.target.value }))}
                className="h-[34px] rounded-[8px] border border-[#e0e3eb] px-2.5 text-[13.5px]"
              >
                <option value="5">5★</option>
                <option value="4">4★</option>
                <option value="3">3★</option>
                <option value="2">2★</option>
                <option value="1">1★</option>
              </select>
            </div>
            <textarea
              rows={3}
              value={draft.note}
              onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
              placeholder="Notes..."
              className="w-full rounded-[8px] border border-[#e0e3eb] p-2.5 text-[13.5px]"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="h-[32px] rounded-[8px] border border-[#e0e3eb] px-3.5 text-[13px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={addManualTrade}
                className="h-[32px] rounded-[8px] bg-[#1f1f1f] px-4 text-[13px] font-medium text-white cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
      {tvTip && (
        <div
          style={{ left: tvTip.x, top: tvTip.y - 10, transform: 'translate(-50%, -100%)' }}
          className="pointer-events-none fixed z-[9999] rounded-[8px] bg-[#262626] px-3 py-2 text-[12px] text-white shadow-xl"
        >
          {tvTip.content}
          <span className="absolute left-1/2 -bottom-[5px] -translate-x-1/2 border-x-[6px] border-t-[6px] border-x-transparent border-t-[#262626]" />
        </div>
      )}
    </div>
  );
}
