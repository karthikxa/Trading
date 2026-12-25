'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Filter,
  Search,
  X,
} from 'lucide-react';
import { Badge } from '@kortix-components/badge';
import { Button } from '@kortix-components/button';
import { Card } from '@kortix-components/card';
import { Checkbox } from '@kortix-components/checkbox';
import { Input } from '@kortix-components/input';
import { Separator } from '@kortix-components/separator';
import { Skeleton } from '@kortix-components/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@kortix-components/select';
import { Tabs, TabsList, TabsTrigger } from '@kortix-components/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@kortix-components/table';
import { SidebarToggle } from '@kortix/ui/workspace';
import { cn } from '@kortix/ui';
import StockSymbolIcon from '@/features/markets/StockSymbolIcon';
import type { MostActiveEquityRow } from '@/app/api/markets/nse-active/route';
import type { InstitutionalDealRow } from '@/app/api/markets/institutional-deals/route';
import type { DeliveryRow, ParticipantOiRow } from '@/app/api/markets/nse-archives/route';

type MarketTab = 'equities' | 'institutional' | 'delivery' | 'fao_oi';
type SortOption = 'volume' | 'value' | 'gainers' | 'losers';
type DeliverySortOption = 'turnover' | 'deliv_per' | 'deliv_qty';
type DealSortOption = 'date_desc' | 'date_asc' | 'value_desc' | 'qty_desc';
type DealTypeOption = 'all' | 'block' | 'bulk' | 'insider' | 'sast';
type DealActionOption = 'Buy' | 'Sell' | 'all';
type DealExchangeOption = 'all' | 'NSE' | 'BSE';
type DealPeriodOption = '5y' | '1y' | '6m' | '1m';
type SegmentOption = 'all' | 'nifty50' | 'nifty_next50' | 'large_cap' | 'etf';
type DirectionFilter = 'all' | 'gainers' | 'losers';
type PriceBucket = 'all' | 'under_100' | '100_1000' | 'above_1000';

const SORT_OPTIONS: Array<{ id: SortOption; label: string }> = [
  { id: 'volume', label: 'Volume' },
  { id: 'value', label: 'Value' },
  { id: 'gainers', label: 'Gainers' },
  { id: 'losers', label: 'Losers' },
];

const SEGMENT_OPTIONS: Array<{ id: SegmentOption; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'nifty50', label: 'Nifty 50' },
  { id: 'nifty_next50', label: 'Nifty Next 50' },
  { id: 'large_cap', label: 'Large Cap' },
  { id: 'etf', label: 'ETFs' },
];

const DIRECTION_OPTIONS: Array<{ id: DirectionFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'gainers', label: 'Gainers' },
  { id: 'losers', label: 'Losers' },
];

const PRICE_OPTIONS: Array<{ id: PriceBucket; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'under_100', label: '< ₹100' },
  { id: '100_1000', label: '₹100 – ₹1,000' },
  { id: 'above_1000', label: '> ₹1,000' },
];

const DEAL_SORT_OPTIONS: Array<{ id: DealSortOption; label: string }> = [
  { id: 'date_desc', label: 'Latest' },
  { id: 'date_asc', label: 'Oldest' },
  { id: 'value_desc', label: 'Value' },
  { id: 'qty_desc', label: 'Qty' },
];

const DEAL_TYPE_OPTIONS: Array<{ id: DealTypeOption; label: string }> = [
  { id: 'all', label: 'All Deals' },
  { id: 'block', label: 'Block Deals' },
  { id: 'bulk', label: 'Bulk Deals' },
  { id: 'insider', label: 'Insider' },
  { id: 'sast', label: 'SAST' },
];

const DEAL_ACTION_OPTIONS: Array<{ id: DealActionOption; label: string }> = [
  { id: 'Buy', label: 'Buyers' },
  { id: 'Sell', label: 'Sellers' },
  { id: 'all', label: 'All' },
];

const DEAL_EXCHANGE_OPTIONS: Array<{ id: DealExchangeOption; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'NSE', label: 'NSE' },
  { id: 'BSE', label: 'BSE' },
];

const DEAL_PERIOD_OPTIONS: Array<{ id: DealPeriodOption; label: string }> = [
  { id: '5y', label: '5 Years' },
  { id: '1y', label: '1 Year' },
  { id: '6m', label: '6 Months' },
  { id: '1m', label: '1 Month' },
];

const DELIVERY_SORT_OPTIONS: Array<{ id: DeliverySortOption; label: string }> = [
  { id: 'turnover', label: 'Turnover' },
  { id: 'deliv_per', label: 'Delivery %' },
  { id: 'deliv_qty', label: 'Delivery Qty' },
];

const MIN_DELIVERY_OPTIONS: Array<{ id: number; label: string }> = [
  { id: 0, label: 'All' },
  { id: 50, label: '≥ 50%' },
  { id: 70, label: '≥ 70%' },
];

function computePeriodFromDate(period: DealPeriodOption): string {
  const d = new Date();
  if (period === '5y') d.setFullYear(d.getFullYear() - 5);
  else if (period === '1y') d.setFullYear(d.getFullYear() - 1);
  else if (period === '6m') d.setMonth(d.getMonth() - 6);
  else d.setMonth(d.getMonth() - 1);
  return d.toISOString().slice(0, 10);
}

function formatDealDate(iso: string): string {
  if (!iso) return '—';
  try {
    const dt = new Date(`${iso}T09:15:00+05:30`);
    return dt.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function formatInr(value: number): string {
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatLakhs(value: number): string {
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatVolume(value: number): string {
  return value.toLocaleString('en-IN');
}

const PAGE_SIZE = 25;

export interface MarketViewProps {
  onSelectSymbol?: (symbol: string, companyName?: string) => void;
}

export default function MarketView({ onSelectSymbol }: MarketViewProps) {
  const [marketTab, setMarketTab] = useState<MarketTab>('equities');
  const [sortBy, setSortBy] = useState<SortOption>('volume');
  const [segment, setSegment] = useState<SegmentOption>('all');
  const [direction, setDirection] = useState<DirectionFilter>('all');
  const [priceBucket, setPriceBucket] = useState<PriceBucket>('all');
  const [symbolQuery, setSymbolQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedSectors, setSelectedSectors] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);

  const [rows, setRows] = useState<MostActiveEquityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [dealSort, setDealSort] = useState<DealSortOption>('date_desc');
  const [dealType, setDealType] = useState<DealTypeOption>('all');
  const [dealAction, setDealAction] = useState<DealActionOption>('Buy');
  const [dealExchange, setDealExchange] = useState<DealExchangeOption>('all');
  const [dealPeriod, setDealPeriod] = useState<DealPeriodOption>('5y');
  const [dealRows, setDealRows] = useState<InstitutionalDealRow[]>([]);
  const [dealsLoading, setDealsLoading] = useState(false);
  const [dealsError, setDealsError] = useState<string | null>(null);
  const [dealsPage, setDealsPage] = useState(1);

  const [archiveDate, setArchiveDate] = useState('');
  const [resolvedArchiveDate, setResolvedArchiveDate] = useState<string | null>(null);
  const [deliverySort, setDeliverySort] = useState<DeliverySortOption>('turnover');
  const [minDeliveryPct, setMinDeliveryPct] = useState<number>(0);
  const [deliveryRows, setDeliveryRows] = useState<DeliveryRow[]>([]);
  const [deliveryLoading, setDeliveryLoading] = useState(false);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const [deliveryPage, setDeliveryPage] = useState(1);

  const [faoRows, setFaoRows] = useState<ParticipantOiRow[]>([]);
  const [faoLoading, setFaoLoading] = useState(false);
  const [faoError, setFaoError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(symbolQuery.trim()), 250);
    return () => clearTimeout(timer);
  }, [symbolQuery]);

  const fetchMarketData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({
        sort: sortBy,
        segment,
        ...(debouncedQuery ? { q: debouncedQuery } : {}),
      });
      const res = await fetch(`/api/markets/nse-active?${qs.toString()}`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as {
        ok?: boolean;
        items?: MostActiveEquityRow[];
        error?: string;
      };
      if (Array.isArray(json?.items)) {
        setRows(json.items);
      }
      if (json?.ok === false && json?.error) setErrorMsg(json.error);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load market data');
    } finally {
      setLoading(false);
    }
  }, [sortBy, segment, debouncedQuery]);

  const fetchInstitutionalDeals = useCallback(async () => {
    setDealsLoading(true);
    setDealsError(null);
    try {
      const qs = new URLSearchParams({
        dealType,
        action: dealAction,
        exchange: dealExchange,
        sort: dealSort,
        from: computePeriodFromDate(dealPeriod),
        ...(debouncedQuery ? { q: debouncedQuery } : {}),
      });
      const res = await fetch(`/api/markets/institutional-deals?${qs.toString()}`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as {
        ok?: boolean;
        items?: InstitutionalDealRow[];
        error?: string;
      };
      if (Array.isArray(json?.items)) {
        setDealRows(json.items);
      }
      if (json?.ok === false && json?.error) setDealsError(json.error);
    } catch (err) {
      setDealsError(err instanceof Error ? err.message : 'Unable to load institutional deals');
    } finally {
      setDealsLoading(false);
    }
  }, [dealType, dealAction, dealExchange, dealSort, dealPeriod, debouncedQuery]);

  const fetchDeliveryData = useCallback(async () => {
    setDeliveryLoading(true);
    setDeliveryError(null);
    try {
      const qs = new URLSearchParams({
        type: 'delivery',
        sort: deliverySort,
        ...(archiveDate ? { date: archiveDate } : {}),
        ...(debouncedQuery ? { q: debouncedQuery } : {}),
      });
      const res = await fetch(`/api/markets/nse-archives?${qs.toString()}`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as {
        ok?: boolean;
        date?: string | null;
        items?: DeliveryRow[];
        error?: string;
      };
      if (Array.isArray(json?.items)) setDeliveryRows(json.items);
      if (json?.date) setResolvedArchiveDate(json.date);
      if (json?.ok === false && json?.error) setDeliveryError(json.error);
    } catch (err) {
      setDeliveryError(err instanceof Error ? err.message : 'Unable to load delivery data');
    } finally {
      setDeliveryLoading(false);
    }
  }, [deliverySort, archiveDate, debouncedQuery]);

  const fetchFaoOiData = useCallback(async () => {
    setFaoLoading(true);
    setFaoError(null);
    try {
      const qs = new URLSearchParams({
        type: 'fao_oi',
        ...(archiveDate ? { date: archiveDate } : {}),
      });
      const res = await fetch(`/api/markets/nse-archives?${qs.toString()}`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as {
        ok?: boolean;
        date?: string | null;
        items?: ParticipantOiRow[];
        error?: string;
      };
      if (Array.isArray(json?.items)) setFaoRows(json.items);
      if (json?.date) setResolvedArchiveDate(json.date);
      if (json?.ok === false && json?.error) setFaoError(json.error);
    } catch (err) {
      setFaoError(err instanceof Error ? err.message : 'Unable to load F&O OI data');
    } finally {
      setFaoLoading(false);
    }
  }, [archiveDate]);

  useEffect(() => {
    if (marketTab === 'equities') {
      void fetchMarketData();
    } else if (marketTab === 'institutional') {
      void fetchInstitutionalDeals();
    } else if (marketTab === 'delivery') {
      void fetchDeliveryData();
    } else {
      void fetchFaoOiData();
    }
  }, [marketTab, fetchMarketData, fetchInstitutionalDeals, fetchDeliveryData, fetchFaoOiData]);

  useEffect(() => {
    setDeliveryPage(1);
  }, [deliverySort, minDeliveryPct, archiveDate, debouncedQuery]);

  const filteredDeliveryRows = useMemo(() => {
    if (minDeliveryPct <= 0) return deliveryRows;
    return deliveryRows.filter((r) => r.deliveryPct >= minDeliveryPct);
  }, [deliveryRows, minDeliveryPct]);

  const deliveryTotalPages = Math.max(1, Math.ceil(filteredDeliveryRows.length / PAGE_SIZE));
  const safeDeliveryPage = Math.min(deliveryPage, deliveryTotalPages);
  const paginatedDelivery = useMemo(() => {
    const start = (safeDeliveryPage - 1) * PAGE_SIZE;
    return filteredDeliveryRows.slice(start, start + PAGE_SIZE);
  }, [filteredDeliveryRows, safeDeliveryPage]);

  useEffect(() => {
    setDealsPage(1);
  }, [dealType, dealAction, dealExchange, dealSort, dealPeriod, debouncedQuery]);

  const dealsTotalPages = Math.max(1, Math.ceil(dealRows.length / PAGE_SIZE));
  const safeDealsPage = Math.min(dealsPage, dealsTotalPages);
  const paginatedDeals = useMemo(() => {
    const start = (safeDealsPage - 1) * PAGE_SIZE;
    return dealRows.slice(start, start + PAGE_SIZE);
  }, [dealRows, safeDealsPage]);

  const availableSectors = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.sector) set.add(r.sector);
    }
    return Array.from(set).sort();
  }, [rows]);

  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      if (direction === 'gainers' && row.changePct <= 0) return false;
      if (direction === 'losers' && row.changePct >= 0) return false;
      if (priceBucket === 'under_100' && row.ltp >= 100) return false;
      if (priceBucket === '100_1000' && (row.ltp < 100 || row.ltp > 1000)) return false;
      if (priceBucket === 'above_1000' && row.ltp <= 1000) return false;
      if (selectedSectors.length > 0 && !selectedSectors.includes(row.sector)) return false;
      return true;
    });
  }, [rows, direction, priceBucket, selectedSectors]);

  useEffect(() => {
    setCurrentPage(1);
  }, [sortBy, segment, direction, priceBucket, debouncedQuery, selectedSectors]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, safePage]);

  const hasActiveFilters =
    marketTab === 'equities'
      ? Boolean(symbolQuery.trim()) ||
        sortBy !== 'volume' ||
        segment !== 'all' ||
        direction !== 'all' ||
        priceBucket !== 'all' ||
        selectedSectors.length > 0
      : Boolean(symbolQuery.trim()) ||
        dealSort !== 'date_desc' ||
        dealType !== 'all' ||
        dealAction !== 'Buy' ||
        dealExchange !== 'all' ||
        dealPeriod !== '5y';

  const handleResetAll = () => {
    setSymbolQuery('');
    setDebouncedQuery('');
    if (marketTab === 'equities') {
      setSortBy('volume');
      setSegment('all');
      setDirection('all');
      setPriceBucket('all');
      setSelectedSectors([]);
    } else {
      setDealSort('date_desc');
      setDealType('all');
      setDealAction('Buy');
      setDealExchange('all');
      setDealPeriod('5y');
    }
  };

  const toggleSector = (sec: string) => {
    setSelectedSectors((prev) =>
      prev.includes(sec) ? prev.filter((s) => s !== sec) : [...prev, sec],
    );
  };

  return (
    <div className="flex h-full w-full flex-col bg-background text-foreground overflow-hidden font-sans">
      {/* Top Header */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border/60 bg-card/50 px-3 py-2 sm:px-6 font-sans">
        <div className="flex items-center gap-3">
          <SidebarToggle />
          <h1 className="text-xl font-semibold tracking-tight text-foreground font-sans">
            Market
          </h1>
          <Tabs
            value={marketTab}
            onValueChange={(v) => setMarketTab(v as MarketTab)}
          >
            <TabsList className="h-8 bg-muted/60 p-0.5">
              <TabsTrigger value="equities" className="h-7 px-3 text-xs font-medium cursor-pointer">
                Equities
              </TabsTrigger>
              <TabsTrigger value="institutional" className="h-7 px-3 text-xs font-medium cursor-pointer">
                Institutional
              </TabsTrigger>
              <TabsTrigger value="delivery" className="h-7 px-3 text-xs font-medium cursor-pointer">
                Delivery
              </TabsTrigger>
              <TabsTrigger value="fao_oi" className="h-7 px-3 text-xs font-medium cursor-pointer">
                F&amp;O OI
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {marketTab === 'equities' ? (
          <Select value={sortBy} onValueChange={(v) => v && setSortBy(v as SortOption)}>
            <SelectTrigger size="sm" className="h-8 w-[124px] rounded-lg text-xs font-medium">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {SORT_OPTIONS.map((opt) => (
                <SelectItem key={opt.id} value={opt.id} className="text-xs">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : marketTab === 'institutional' ? (
          <Select value={dealSort} onValueChange={(v) => v && setDealSort(v as DealSortOption)}>
            <SelectTrigger size="sm" className="h-8 w-[124px] rounded-lg text-xs font-medium">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {DEAL_SORT_OPTIONS.map((opt) => (
                <SelectItem key={opt.id} value={opt.id} className="text-xs">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : marketTab === 'delivery' ? (
          <Select value={deliverySort} onValueChange={(v) => v && setDeliverySort(v as DeliverySortOption)}>
            <SelectTrigger size="sm" className="h-8 w-[132px] rounded-lg text-xs font-medium">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {DELIVERY_SORT_OPTIONS.map((opt) => (
                <SelectItem key={opt.id} value={opt.id} className="text-xs">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </header>

      {/* Split Layout: Left Side Filters + Right Table */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-2 sm:p-4 lg:flex-row lg:overflow-hidden lg:px-6 font-sans">
        {/* Left Sidebar Filters */}
        <aside className="flex w-full shrink-0 flex-col gap-3 lg:h-full lg:w-[248px]">
          <div className="relative shrink-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              value={symbolQuery}
              onChange={(e) => setSymbolQuery(e.target.value)}
              placeholder={marketTab === 'equities' ? 'Search symbols…' : 'Search buyer or symbol…'}
              aria-label={marketTab === 'equities' ? 'Search symbols' : 'Search buyer or symbol'}
              className="h-9 rounded-xl border-border/70 bg-card pl-8 pr-8 text-xs font-sans shadow-none"
            />
            {symbolQuery && (
              <button
                type="button"
                aria-label="Clear symbol search"
                onClick={() => setSymbolQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <Card className="flex min-h-0 flex-1 flex-col gap-3 rounded-2xl border-border/70 bg-card p-3.5 shadow-none font-sans">
            <div className="flex shrink-0 items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Filter className="size-3.5 text-muted-foreground" />
                <span className="text-xs font-semibold text-foreground">Filters</span>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Reset all
                </button>
              )}
            </div>

            <Separator className="shrink-0" />

            {marketTab === 'equities' ? (
              <>
                {/* Index */}
                <div className="flex shrink-0 flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Index
                  </span>
                  <div className="flex flex-col gap-1">
                    {SEGMENT_OPTIONS.map((opt) => (
                      <label
                        key={opt.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs text-foreground hover:bg-muted/50"
                      >
                        <Checkbox
                          checked={segment === opt.id}
                          onCheckedChange={() => setSegment(opt.id)}
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <Separator className="shrink-0" />

                {/* Change */}
                <div className="flex shrink-0 flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Change
                  </span>
                  <div className="flex flex-col gap-1">
                    {DIRECTION_OPTIONS.map((opt) => {
                      const dotClass =
                        opt.id === 'gainers'
                          ? 'bg-emerald-500'
                          : opt.id === 'losers'
                            ? 'bg-red-500'
                            : 'bg-zinc-400';
                      return (
                        <label
                          key={opt.id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs text-foreground hover:bg-muted/50"
                        >
                          <Checkbox
                            checked={direction === opt.id}
                            onCheckedChange={() => setDirection(opt.id)}
                          />
                          <span className={`size-2 rounded-full ${dotClass}`} />
                          <span>{opt.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <Separator className="shrink-0" />

                {/* Price */}
                <div className="flex shrink-0 flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Price
                  </span>
                  <div className="flex flex-col gap-1">
                    {PRICE_OPTIONS.map((opt) => (
                      <label
                        key={opt.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs text-foreground hover:bg-muted/50"
                      >
                        <Checkbox
                          checked={priceBucket === opt.id}
                          onCheckedChange={() => setPriceBucket(opt.id)}
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {availableSectors.length > 0 && (
                  <>
                    <Separator className="shrink-0" />
                    <div className="flex min-h-0 flex-1 flex-col gap-1.5">
                      <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Sectors
                      </span>
                      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1 [scrollbar-width:thin]">
                        {availableSectors.map((sec) => {
                          const checked = selectedSectors.includes(sec);
                          return (
                            <label
                              key={sec}
                              className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs text-foreground hover:bg-muted/50"
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={() => toggleSector(sec)}
                              />
                              <span className="truncate">{sec}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </>
            ) : marketTab === 'institutional' ? (
              <>
                {/* Deal Type */}
                <div className="flex shrink-0 flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Deal Type
                  </span>
                  <div className="flex flex-col gap-1">
                    {DEAL_TYPE_OPTIONS.map((opt) => (
                      <label
                        key={opt.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs text-foreground hover:bg-muted/50"
                      >
                        <Checkbox
                          checked={dealType === opt.id}
                          onCheckedChange={() => setDealType(opt.id)}
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <Separator className="shrink-0" />

                {/* Side */}
                <div className="flex shrink-0 flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Side
                  </span>
                  <div className="flex flex-col gap-1">
                    {DEAL_ACTION_OPTIONS.map((opt) => {
                      const dotClass =
                        opt.id === 'Buy'
                          ? 'bg-emerald-500'
                          : opt.id === 'Sell'
                            ? 'bg-red-500'
                            : 'bg-zinc-400';
                      return (
                        <label
                          key={opt.id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs text-foreground hover:bg-muted/50"
                        >
                          <Checkbox
                            checked={dealAction === opt.id}
                            onCheckedChange={() => setDealAction(opt.id)}
                          />
                          <span className={`size-2 rounded-full ${dotClass}`} />
                          <span>{opt.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <Separator className="shrink-0" />

                {/* Exchange */}
                <div className="flex shrink-0 flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Exchange
                  </span>
                  <div className="flex flex-col gap-1">
                    {DEAL_EXCHANGE_OPTIONS.map((opt) => (
                      <label
                        key={opt.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs text-foreground hover:bg-muted/50"
                      >
                        <Checkbox
                          checked={dealExchange === opt.id}
                          onCheckedChange={() => setDealExchange(opt.id)}
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <Separator className="shrink-0" />

                {/* Period */}
                <div className="flex shrink-0 flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Period
                  </span>
                  <div className="flex flex-col gap-1">
                    {DEAL_PERIOD_OPTIONS.map((opt) => (
                      <label
                        key={opt.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs text-foreground hover:bg-muted/50"
                      >
                        <Checkbox
                          checked={dealPeriod === opt.id}
                          onCheckedChange={() => setDealPeriod(opt.id)}
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Trading Date */}
                <div className="flex shrink-0 flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Date
                  </span>
                  <Input
                    type="date"
                    value={archiveDate || resolvedArchiveDate || ''}
                    onChange={(e) => setArchiveDate(e.target.value)}
                    aria-label="Trading date"
                    className="h-8 rounded-lg border-border/70 bg-card text-xs font-sans shadow-none"
                  />
                </div>

                {marketTab === 'delivery' && (
                  <>
                    <Separator className="shrink-0" />
                    <div className="flex shrink-0 flex-col gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Delivery %
                      </span>
                      <div className="flex flex-col gap-1">
                        {MIN_DELIVERY_OPTIONS.map((opt) => (
                          <label
                            key={opt.id}
                            className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs text-foreground hover:bg-muted/50"
                          >
                            <Checkbox
                              checked={minDeliveryPct === opt.id}
                              onCheckedChange={() => setMinDeliveryPct(opt.id)}
                            />
                            <span>{opt.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
          </Card>
        </aside>

        {/* Right Table Container */}
        <Card className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-none lg:h-full">
          {(marketTab === 'equities'
            ? errorMsg
            : marketTab === 'institutional'
              ? dealsError
              : marketTab === 'delivery'
                ? deliveryError
                : faoError) && (
            <div className="border-b border-border/60 bg-destructive/10 px-4 py-2 text-xs text-destructive">
              {marketTab === 'equities'
                ? errorMsg
                : marketTab === 'institutional'
                  ? dealsError
                  : marketTab === 'delivery'
                    ? deliveryError
                    : faoError}
            </div>
          )}

          {marketTab === 'equities' ? (
            <>
              <div className="min-h-0 flex-1 overflow-auto">
                <Table>
              <TableHeader className="sticky top-0 z-10 bg-card">
                <TableRow className="border-b border-border/60 hover:bg-transparent">
                  <TableHead className="h-10 w-[230px] px-4 text-xs font-medium text-muted-foreground">Symbol</TableHead>
                  <TableHead className="hidden md:table-cell h-10 px-3 text-right text-xs font-medium text-muted-foreground">Open</TableHead>
                  <TableHead className="hidden lg:table-cell h-10 px-3 text-right text-xs font-medium text-muted-foreground">High</TableHead>
                  <TableHead className="hidden lg:table-cell h-10 px-3 text-right text-xs font-medium text-muted-foreground">Low</TableHead>
                  <TableHead className="hidden sm:table-cell h-10 px-3 text-right text-xs font-medium text-muted-foreground">Prev. Close</TableHead>
                  <TableHead className="h-10 px-3 text-right text-xs font-medium text-muted-foreground">LTP</TableHead>
                  <TableHead className="h-10 px-3 text-right text-xs font-medium text-muted-foreground">% Chng</TableHead>
                  <TableHead className="h-10 px-3 text-right text-xs font-medium text-muted-foreground">Volume</TableHead>
                  <TableHead className="hidden sm:table-cell h-10 px-4 text-right text-xs font-medium text-muted-foreground">
                    Value (₹ L)
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && rows.length === 0 ? (
                  Array.from({ length: 14 }).map((_, i) => (
                    <TableRow key={`mkt-skel-${i}`} className="border-b-0">
                      <TableCell className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <Skeleton className="size-7 rounded-full" />
                          <Skeleton className="h-4 w-32" />
                        </div>
                      </TableCell>
                      <TableCell className="hidden md:table-cell py-3.5 px-3">
                        <Skeleton className="ml-auto h-4 w-14" />
                      </TableCell>
                      <TableCell className="hidden lg:table-cell py-3.5 px-3">
                        <Skeleton className="ml-auto h-4 w-14" />
                      </TableCell>
                      <TableCell className="hidden lg:table-cell py-3.5 px-3">
                        <Skeleton className="ml-auto h-4 w-14" />
                      </TableCell>
                      <TableCell className="hidden sm:table-cell py-3.5 px-3">
                        <Skeleton className="ml-auto h-4 w-14" />
                      </TableCell>
                      <TableCell className="py-3.5 px-3">
                        <Skeleton className="ml-auto h-4 w-16" />
                      </TableCell>
                      <TableCell className="py-3.5 px-3">
                        <Skeleton className="ml-auto h-5 w-14" />
                      </TableCell>
                      <TableCell className="py-3.5 px-3">
                        <Skeleton className="ml-auto h-4 w-20" />
                      </TableCell>
                      <TableCell className="hidden sm:table-cell py-3.5 px-4">
                        <Skeleton className="ml-auto h-4 w-20" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : filteredRows.length === 0 ? (
                  <TableRow className="border-b-0">
                    <TableCell
                      colSpan={9}
                      className="py-16 text-center text-sm text-muted-foreground"
                    >
                      No symbols found.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedRows.map((row) => {
                    const isPositive = row.changePct > 0;
                    const isNegative = row.changePct < 0;
                    return (
                      <TableRow
                        key={row.symbol}
                        onClick={() => onSelectSymbol?.(row.symbol, row.companyName)}
                        className={cn(
                          'border-b border-border/40 last:border-b-0 text-[13px] transition-colors font-sans',
                          onSelectSymbol && 'cursor-pointer hover:bg-muted/40',
                        )}
                      >
                        <TableCell className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <StockSymbolIcon symbol={row.symbol} size="sm" className="shrink-0" />
                            <div className="flex min-w-0 flex-col">
                              <span className="font-semibold text-foreground leading-tight">
                                {row.symbol}
                              </span>
                              <span className="max-w-[190px] truncate text-[11px] text-muted-foreground leading-tight mt-0.5">
                                {row.companyName}
                              </span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="hidden md:table-cell py-2.5 px-3 text-right tabular-nums text-muted-foreground">
                          {formatInr(row.open)}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell py-2.5 px-3 text-right tabular-nums text-muted-foreground">
                          {formatInr(row.high)}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell py-2.5 px-3 text-right tabular-nums text-muted-foreground">
                          {formatInr(row.low)}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell py-2.5 px-3 text-right tabular-nums text-muted-foreground">
                          {formatInr(row.prevClose)}
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-right font-medium tabular-nums text-foreground">
                          ₹{formatInr(row.ltp)}
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-right tabular-nums">
                          <Badge
                            variant={
                              isPositive
                                ? 'success'
                                : isNegative
                                  ? 'destructive'
                                  : 'secondary'
                            }
                            className="inline-flex items-center gap-0.5 px-2 py-0.5 normal-case tabular-nums"
                          >
                            {isPositive ? (
                              <ArrowUpRight className="size-3" />
                            ) : isNegative ? (
                              <ArrowDownRight className="size-3" />
                            ) : null}
                            {isPositive ? '+' : ''}
                            {row.changePct.toFixed(2)}%
                          </Badge>
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-right tabular-nums text-foreground">
                          {formatVolume(row.volume)}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell py-2.5 px-4 text-right tabular-nums text-foreground">
                          {formatLakhs(row.valueLakhs)}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {filteredRows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-card px-4 py-2.5 text-xs text-muted-foreground">
              <span className="tabular-nums">
                {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredRows.length)} of{' '}
                {filteredRows.length}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Previous page"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="h-7 gap-1 px-2.5 text-xs cursor-pointer"
                >
                  <ChevronLeft className="size-3.5" />
                  <span>Prev</span>
                </Button>
                <span className="px-2 tabular-nums font-medium text-foreground">
                  {safePage} / {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Next page"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="h-7 gap-1 px-2.5 text-xs cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          )}
            </>
          ) : marketTab === 'institutional' ? (
            <>
              <div className="min-h-0 flex-1 overflow-auto">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-card">
                    <TableRow className="border-b border-border/60 hover:bg-transparent">
                      <TableHead className="h-10 w-[180px] px-4 text-xs font-medium text-muted-foreground">Date &amp; Time (IST)</TableHead>
                      <TableHead className="h-10 w-[200px] px-3 text-xs font-medium text-muted-foreground">Symbol</TableHead>
                      <TableHead className="h-10 px-3 text-xs font-medium text-muted-foreground">Buyer / Institution</TableHead>
                      <TableHead className="h-10 px-3 text-center text-xs font-medium text-muted-foreground">Side</TableHead>
                      <TableHead className="hidden md:table-cell h-10 px-3 text-right text-xs font-medium text-muted-foreground">Qty</TableHead>
                      <TableHead className="h-10 px-3 text-right text-xs font-medium text-muted-foreground">Price</TableHead>
                      <TableHead className="h-10 px-3 text-right text-xs font-medium text-muted-foreground">Value (₹ Cr)</TableHead>
                      <TableHead className="hidden sm:table-cell h-10 px-4 text-right text-xs font-medium text-muted-foreground">Exchange</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dealsLoading && dealRows.length === 0 ? (
                      Array.from({ length: 14 }).map((_, i) => (
                        <TableRow key={`deal-skel-${i}`} className="border-b-0">
                          <TableCell className="py-3 px-4"><Skeleton className="h-4 w-28" /></TableCell>
                          <TableCell className="py-3 px-3"><Skeleton className="h-4 w-32" /></TableCell>
                          <TableCell className="py-3 px-3"><Skeleton className="h-4 w-44" /></TableCell>
                          <TableCell className="py-3 px-3"><Skeleton className="mx-auto h-5 w-12" /></TableCell>
                          <TableCell className="hidden md:table-cell py-3 px-3"><Skeleton className="ml-auto h-4 w-16" /></TableCell>
                          <TableCell className="py-3 px-3"><Skeleton className="ml-auto h-4 w-14" /></TableCell>
                          <TableCell className="py-3 px-3"><Skeleton className="ml-auto h-4 w-16" /></TableCell>
                          <TableCell className="hidden sm:table-cell py-3 px-4"><Skeleton className="ml-auto h-4 w-10" /></TableCell>
                        </TableRow>
                      ))
                    ) : paginatedDeals.length === 0 ? (
                      <TableRow className="border-b-0">
                        <TableCell colSpan={8} className="py-16 text-center text-sm text-muted-foreground">
                          No institutional deals found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedDeals.map((deal) => {
                        const isBuy = deal.action === 'Buy';
                        return (
                          <TableRow
                            key={deal.id}
                            onClick={() => onSelectSymbol?.(deal.symbol, deal.stockName)}
                            className={cn(
                              'border-b border-border/40 last:border-b-0 text-[13px] transition-colors font-sans',
                              onSelectSymbol && 'cursor-pointer hover:bg-muted/40',
                            )}
                          >
                            <TableCell className="py-2.5 px-4">
                              <div className="flex flex-col">
                                <span className="font-medium text-foreground tabular-nums leading-tight">
                                  {formatDealDate(deal.dealDate)}
                                </span>
                                <span className="text-[11px] text-muted-foreground tabular-nums leading-tight mt-0.5">
                                  {deal.executionWindow}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="py-2.5 px-3">
                              <div className="flex items-center gap-2.5">
                                <StockSymbolIcon symbol={deal.symbol} size="sm" className="shrink-0" />
                                <div className="flex min-w-0 flex-col">
                                  <span className="font-semibold text-foreground leading-tight">
                                    {deal.symbol}
                                  </span>
                                  <span className="max-w-[150px] truncate text-[11px] text-muted-foreground leading-tight mt-0.5">
                                    {deal.stockName}
                                  </span>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="py-2.5 px-3">
                              <div className="flex flex-col">
                                <span className="max-w-[260px] truncate font-medium text-foreground leading-tight">
                                  {deal.buyerName}
                                </span>
                                <span className="text-[11px] uppercase tracking-wide text-muted-foreground leading-tight mt-0.5">
                                  {deal.dealType}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="py-2.5 px-3 text-center">
                              <Badge
                                variant={isBuy ? 'success' : 'destructive'}
                                className="px-2 py-0.5 normal-case"
                              >
                                {deal.action}
                              </Badge>
                            </TableCell>
                            <TableCell className="hidden md:table-cell py-2.5 px-3 text-right tabular-nums text-foreground">
                              {formatVolume(deal.quantity)}
                            </TableCell>
                            <TableCell className="py-2.5 px-3 text-right tabular-nums text-muted-foreground">
                              ₹{formatInr(deal.tradedPrice)}
                            </TableCell>
                            <TableCell className="py-2.5 px-3 text-right font-medium tabular-nums text-foreground">
                              ₹{formatInr(deal.dealValueCr)}
                            </TableCell>
                            <TableCell className="hidden sm:table-cell py-2.5 px-4 text-right text-xs text-muted-foreground">
                              {deal.exchange}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {dealRows.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-card px-4 py-2.5 text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    {(safeDealsPage - 1) * PAGE_SIZE + 1}–
                    {Math.min(safeDealsPage * PAGE_SIZE, dealRows.length)} of{' '}
                    {dealRows.length}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label="Previous deals page"
                      disabled={safeDealsPage <= 1}
                      onClick={() => setDealsPage((p) => Math.max(1, p - 1))}
                      className="h-7 gap-1 px-2.5 text-xs cursor-pointer"
                    >
                      <ChevronLeft className="size-3.5" />
                      <span>Prev</span>
                    </Button>
                    <span className="px-2 tabular-nums font-medium text-foreground">
                      {safeDealsPage} / {dealsTotalPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label="Next deals page"
                      disabled={safeDealsPage >= dealsTotalPages}
                      onClick={() => setDealsPage((p) => Math.min(dealsTotalPages, p + 1))}
                      className="h-7 gap-1 px-2.5 text-xs cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight className="size-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : marketTab === 'delivery' ? (
            <>
              <div className="min-h-0 flex-1 overflow-auto">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-card">
                    <TableRow className="border-b border-border/60 hover:bg-transparent">
                      <TableHead className="h-10 w-[200px] px-4 text-xs font-medium text-muted-foreground">Symbol</TableHead>
                      <TableHead className="h-10 px-3 text-right text-xs font-medium text-muted-foreground">Close</TableHead>
                      <TableHead className="hidden sm:table-cell h-10 px-3 text-right text-xs font-medium text-muted-foreground">Traded Qty</TableHead>
                      <TableHead className="h-10 px-3 text-right text-xs font-medium text-muted-foreground">Delivery Qty</TableHead>
                      <TableHead className="h-10 px-3 text-right text-xs font-medium text-muted-foreground">Delivery %</TableHead>
                      <TableHead className="hidden md:table-cell h-10 px-4 text-right text-xs font-medium text-muted-foreground">Turnover (₹ L)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deliveryLoading && deliveryRows.length === 0 ? (
                      Array.from({ length: 14 }).map((_, i) => (
                        <TableRow key={`deliv-skel-${i}`} className="border-b-0">
                          <TableCell className="py-3 px-4"><Skeleton className="h-4 w-32" /></TableCell>
                          <TableCell className="py-3 px-3"><Skeleton className="ml-auto h-4 w-14" /></TableCell>
                          <TableCell className="hidden sm:table-cell py-3 px-3"><Skeleton className="ml-auto h-4 w-20" /></TableCell>
                          <TableCell className="py-3 px-3"><Skeleton className="ml-auto h-4 w-20" /></TableCell>
                          <TableCell className="py-3 px-3"><Skeleton className="ml-auto h-5 w-14" /></TableCell>
                          <TableCell className="hidden md:table-cell py-3 px-4"><Skeleton className="ml-auto h-4 w-16" /></TableCell>
                        </TableRow>
                      ))
                    ) : paginatedDelivery.length === 0 ? (
                      <TableRow className="border-b-0">
                        <TableCell colSpan={6} className="py-16 text-center text-sm text-muted-foreground">
                          No delivery records found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedDelivery.map((row) => (
                        <TableRow
                          key={`${row.symbol}-${row.date}`}
                          onClick={() => onSelectSymbol?.(row.symbol, row.symbol)}
                          className={cn(
                            'border-b border-border/40 last:border-b-0 text-[13px] transition-colors font-sans',
                            onSelectSymbol && 'cursor-pointer hover:bg-muted/40',
                          )}
                        >
                          <TableCell className="py-2.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <StockSymbolIcon symbol={row.symbol} size="sm" className="shrink-0" />
                              <span className="font-semibold text-foreground">{row.symbol}</span>
                            </div>
                          </TableCell>
                          <TableCell className="py-2.5 px-3 text-right font-medium tabular-nums text-foreground">
                            ₹{formatInr(row.close)}
                          </TableCell>
                          <TableCell className="hidden sm:table-cell py-2.5 px-3 text-right tabular-nums text-muted-foreground">
                            {formatVolume(row.tradedQty)}
                          </TableCell>
                          <TableCell className="py-2.5 px-3 text-right tabular-nums text-foreground">
                            {formatVolume(row.deliveryQty)}
                          </TableCell>
                          <TableCell className="py-2.5 px-3 text-right tabular-nums">
                            <Badge
                              variant={row.deliveryPct >= 60 ? 'success' : 'secondary'}
                              className="px-2 py-0.5 normal-case tabular-nums"
                            >
                              {row.deliveryPct.toFixed(2)}%
                            </Badge>
                          </TableCell>
                          <TableCell className="hidden md:table-cell py-2.5 px-4 text-right tabular-nums text-foreground">
                            {formatLakhs(row.turnoverLacs)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
              {filteredDeliveryRows.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-card px-4 py-2.5 text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    {(safeDeliveryPage - 1) * PAGE_SIZE + 1}–
                    {Math.min(safeDeliveryPage * PAGE_SIZE, filteredDeliveryRows.length)} of{' '}
                    {filteredDeliveryRows.length}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label="Previous delivery page"
                      disabled={safeDeliveryPage <= 1}
                      onClick={() => setDeliveryPage((p) => Math.max(1, p - 1))}
                      className="h-7 gap-1 px-2.5 text-xs cursor-pointer"
                    >
                      <ChevronLeft className="size-3.5" />
                      <span>Prev</span>
                    </Button>
                    <span className="px-2 tabular-nums font-medium text-foreground">
                      {safeDeliveryPage} / {deliveryTotalPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label="Next delivery page"
                      disabled={safeDeliveryPage >= deliveryTotalPages}
                      onClick={() => setDeliveryPage((p) => Math.min(deliveryTotalPages, p + 1))}
                      className="h-7 gap-1 px-2.5 text-xs cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight className="size-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="min-h-0 flex-1 overflow-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow className="border-b border-border/60 hover:bg-transparent">
                    <TableHead className="h-10 px-4 text-xs font-medium text-muted-foreground">Participant</TableHead>
                    <TableHead className="h-10 px-3 text-right text-xs font-medium text-muted-foreground">Fut Idx Long</TableHead>
                    <TableHead className="h-10 px-3 text-right text-xs font-medium text-muted-foreground">Fut Idx Short</TableHead>
                    <TableHead className="hidden md:table-cell h-10 px-3 text-right text-xs font-medium text-muted-foreground">Fut Stk Long</TableHead>
                    <TableHead className="hidden md:table-cell h-10 px-3 text-right text-xs font-medium text-muted-foreground">Fut Stk Short</TableHead>
                    <TableHead className="hidden lg:table-cell h-10 px-3 text-right text-xs font-medium text-muted-foreground">Opt Idx Call L</TableHead>
                    <TableHead className="hidden lg:table-cell h-10 px-3 text-right text-xs font-medium text-muted-foreground">Opt Idx Put L</TableHead>
                    <TableHead className="h-10 px-3 text-right text-xs font-medium text-muted-foreground">Total Long</TableHead>
                    <TableHead className="h-10 px-4 text-right text-xs font-medium text-muted-foreground">Total Short</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {faoLoading && faoRows.length === 0 ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <TableRow key={`fao-skel-${i}`} className="border-b-0">
                        <TableCell className="py-3 px-4"><Skeleton className="h-4 w-20" /></TableCell>
                        <TableCell className="py-3 px-3"><Skeleton className="ml-auto h-4 w-16" /></TableCell>
                        <TableCell className="py-3 px-3"><Skeleton className="ml-auto h-4 w-16" /></TableCell>
                        <TableCell className="hidden md:table-cell py-3 px-3"><Skeleton className="ml-auto h-4 w-16" /></TableCell>
                        <TableCell className="hidden md:table-cell py-3 px-3"><Skeleton className="ml-auto h-4 w-16" /></TableCell>
                        <TableCell className="hidden lg:table-cell py-3 px-3"><Skeleton className="ml-auto h-4 w-16" /></TableCell>
                        <TableCell className="hidden lg:table-cell py-3 px-3"><Skeleton className="ml-auto h-4 w-16" /></TableCell>
                        <TableCell className="py-3 px-3"><Skeleton className="ml-auto h-4 w-20" /></TableCell>
                        <TableCell className="py-3 px-4"><Skeleton className="ml-auto h-4 w-20" /></TableCell>
                      </TableRow>
                    ))
                  ) : faoRows.length === 0 ? (
                    <TableRow className="border-b-0">
                      <TableCell colSpan={9} className="py-16 text-center text-sm text-muted-foreground">
                        No participant OI data found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    faoRows.map((row) => (
                      <TableRow
                        key={row.clientType}
                        className="border-b border-border/40 last:border-b-0 text-[13px] font-sans"
                      >
                        <TableCell className="py-3 px-4 font-semibold text-foreground">
                          {row.clientType}
                        </TableCell>
                        <TableCell className="py-3 px-3 text-right tabular-nums text-foreground">
                          {formatVolume(row.futureIndexLong)}
                        </TableCell>
                        <TableCell className="py-3 px-3 text-right tabular-nums text-muted-foreground">
                          {formatVolume(row.futureIndexShort)}
                        </TableCell>
                        <TableCell className="hidden md:table-cell py-3 px-3 text-right tabular-nums text-foreground">
                          {formatVolume(row.futureStockLong)}
                        </TableCell>
                        <TableCell className="hidden md:table-cell py-3 px-3 text-right tabular-nums text-muted-foreground">
                          {formatVolume(row.futureStockShort)}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell py-3 px-3 text-right tabular-nums text-foreground">
                          {formatVolume(row.optionIndexCallLong)}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell py-3 px-3 text-right tabular-nums text-muted-foreground">
                          {formatVolume(row.optionIndexPutLong)}
                        </TableCell>
                        <TableCell className="py-3 px-3 text-right font-medium tabular-nums text-foreground">
                          {formatVolume(row.totalLong)}
                        </TableCell>
                        <TableCell className="py-3 px-4 text-right font-medium tabular-nums text-muted-foreground">
                          {formatVolume(row.totalShort)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
