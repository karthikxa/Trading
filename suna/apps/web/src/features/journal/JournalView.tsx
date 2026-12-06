'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { CurrencyMode, JournalTrade } from './types';
import {
  getJournalTrades,
  saveJournalTrade,
  deleteJournalTrade,
  getLocalTrades,
  sortJournalTrades,
} from './storage';
import { syncDhanTradesToJournal } from './dhanSync';
import { TradingCalendar } from './TradingCalendar';
import { MonthlySummaryCard } from './MonthlySummaryCard';
import { WeeklyBreakdownCard } from './WeeklyBreakdownCard';
import { DayDetailsDrawer, RightPanelGlyph } from './DayDetailsDrawer';
import { AddTradeView } from './AddTradeView';
import { TradeDetailView } from './TradeDetailView';
import { Button } from '@kortix-components/button';
import { Card } from '@kortix-components/card';
import { Badge } from '@kortix-components/badge';
import { Calendar } from '@kortix-components/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@kortix-components/popover';
import { SidebarToggle } from '@kortix/ui/workspace';
import Hint from '@kortix-components/hint';
import { SidebarGlyph } from '@kortix/ui/icons';
import { formatIsoDate, parseIsoDate } from './JournalDateTimeFields';
import { cn } from '@kortix/ui/lib/utils';
import {
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  Plus,
} from 'lucide-react';

interface JournalViewProps {
  projectId?: string;
}

export default function JournalView({ projectId }: JournalViewProps) {
  const [trades, setTrades] = useState<JournalTrade[]>(() =>
    sortJournalTrades(getLocalTrades())
  );

  // Calendar Date: Default to current date for production daily use
  const [currentYear, setCurrentYear] = useState(() => new Date().getFullYear());
  const [currentMonth, setCurrentMonth] = useState(() => new Date().getMonth());

  // Selected date for side drawer: formatted YYYY-MM-DD (defaults to today in IST)
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);

  // View state: 'calendar' | 'add' | 'detail'
  const [viewMode, setViewMode] = useState<'calendar' | 'add' | 'detail'>('calendar');
  const [activeTrade, setActiveTrade] = useState<JournalTrade | null>(null);
  // Trade being edited (pre-fills AddTradeView)
  const [editingTrade, setEditingTrade] = useState<JournalTrade | null>(null);

  // Currency Mode: '₹' | '%' | 'R'
  const [currencyMode, setCurrencyMode] = useState<CurrencyMode>('₹');

  const [isSyncingDhan, setIsSyncingDhan] = useState(false);

  const handledDeepLinkRef = useRef(false);

  const syncCalendarToDate = useCallback((dateStr?: string) => {
    if (!dateStr) return;
    const parts = dateStr.split('-');
    if (parts.length !== 3) return;
    const yr = Number(parts[0]);
    const mo = Number(parts[1]) - 1;
    if (Number.isFinite(yr) && Number.isFinite(mo) && mo >= 0 && mo <= 11) {
      setCurrentYear(yr);
      setCurrentMonth(mo);
    }
  }, []);

  const syncTradeUrlParam = useCallback((tradeId: string | null) => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (tradeId) {
        url.searchParams.set('trade', tradeId);
      } else {
        url.searchParams.delete('trade');
      }
      window.history.replaceState(null, '', url.toString());
    } catch {
      // Ignore history errors in restricted environments
    }
  }, []);

  const handleSyncDhan = useCallback(async (isBackground = false) => {
    if (!isBackground) setIsSyncingDhan(true);
    try {
      const res = await syncDhanTradesToJournal(projectId, !isBackground);
      if (res && Array.isArray(res.trades) && res.trades.length > 0) {
        const latest = sortJournalTrades(getLocalTrades());
        setTrades((prev) => {
          if (prev.length === latest.length && JSON.stringify(prev) === JSON.stringify(latest)) {
            return prev;
          }
          return latest;
        });
      }
    } catch (err) {
      console.error('Failed to sync Dhan trades:', err);
    } finally {
      if (!isBackground) setIsSyncingDhan(false);
    }
  }, [projectId]);

  // Load trades on mount & listen to live updates with zero flicker
  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      try {
        const loaded = await getJournalTrades(projectId);
        if (isMounted && Array.isArray(loaded) && loaded.length > 0) {
          setTrades(sortJournalTrades(loaded));
        }
        // Always sync latest Dhan executions on mount (safe: dhanSync preserves Supabase/local trades if Dhan is disconnected or returns 0)
        const synced = await syncDhanTradesToJournal(projectId, true);
        if (isMounted && Array.isArray(synced.trades) && synced.trades.length > 0) {
          setTrades(sortJournalTrades(getLocalTrades().length > 0 ? getLocalTrades() : synced.trades));
        }
      } catch (err) {
        console.error('Failed to load journal trades:', err);
      }
    }
    loadData();

    const onJournalUpdated = (e: Event) => {
      // Use the event's detail directly — avoids a re-read from localStorage
      // that could race with an in-progress write and return stale/empty data.
      const incoming = (e as CustomEvent<JournalTrade[]>).detail;
      const fresh = Array.isArray(incoming) && incoming.length > 0
        ? incoming
        : getLocalTrades();
      // Never blank the calendar with an empty update
      if (fresh.length === 0) return;
      setTrades((prev) => {
        const sorted = sortJournalTrades(fresh);
        if (prev.length === sorted.length && JSON.stringify(prev) === JSON.stringify(sorted)) {
          return prev;
        }
        return sorted;
      });
    };
    window.addEventListener('trading-journal-updated', onJournalUpdated);
    const onDhanRecordsUpdated = () => {
      const fresh = getLocalTrades();
      if (fresh.length > 0) setTrades(sortJournalTrades(fresh));
    };
    window.addEventListener('dhan-records-updated', onDhanRecordsUpdated);
    const onDhanTokenUpdated = (e: Event) => {
      const detail = e instanceof CustomEvent ? e.detail : undefined;
      if (detail && detail.connected === false) return;
      void handleSyncDhan(false);
    };
    window.addEventListener('dhan-token-updated', onDhanTokenUpdated);

    const onDhanOrderPlaced = () => {
      void handleSyncDhan(false);
    };
    window.addEventListener('dhan-order-placed', onDhanOrderPlaced);

    // Background sync every 60s when tab is visible
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncDhanTradesToJournal(projectId, true).then((res) => {
          if (isMounted && res?.trades?.length) {
            const latest = sortJournalTrades(getLocalTrades());
            if (latest.length > 0) setTrades(latest);
          }
        });
      }
    }, 60000);

    return () => {
      isMounted = false;
      window.removeEventListener('trading-journal-updated', onJournalUpdated);
      window.removeEventListener('dhan-records-updated', onDhanRecordsUpdated);
      window.removeEventListener('dhan-token-updated', onDhanTokenUpdated);
      window.removeEventListener('dhan-order-placed', onDhanOrderPlaced);
      clearInterval(interval);
    };
  }, [projectId, handleSyncDhan]);

  // Open ?trade=<id> deep-link if present once trades are available
  useEffect(() => {
    if (handledDeepLinkRef.current || typeof window === 'undefined') return;
    const targetId = new URLSearchParams(window.location.search).get('trade');
    if (!targetId) {
      handledDeepLinkRef.current = true;
      return;
    }
    const found = trades.find((t) => t.id === targetId);
    if (found) {
      handledDeepLinkRef.current = true;
      setActiveTrade(found);
      if (found.entryDate) {
        setSelectedDate(found.entryDate);
        syncCalendarToDate(found.entryDate);
      }
      setViewMode('detail');
    }
  }, [trades, syncCalendarToDate]);

  // Handlers for month navigation
  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const handleJumpThisMonth = () => {
    const now = new Date();
    setCurrentYear(now.getFullYear());
    setCurrentMonth(now.getMonth());
    const yr = now.getFullYear();
    const mo = String(now.getMonth() + 1).padStart(2, '0');
    const da = String(now.getDate()).padStart(2, '0');
    setSelectedDate(`${yr}-${mo}-${da}`);
  };

  const handleSelectYearMonth = (year: number, month: number) => {
    setCurrentYear(year);
    setCurrentMonth(month);
  };

  // Day selection from Calendar
  const handleSelectDate = (dateStr: string) => {
    setSelectedDate(dateStr);
    setDrawerOpen(true);
  };

  // Click on a trade in Drawer or Calendar
  const handleOpenTradeDetail = (trade: JournalTrade) => {
    setActiveTrade(trade);
    setViewMode('detail');
    syncTradeUrlParam(trade.id);
  };

  // Open "Add Manual Trade" form
  const handleOpenAddTrade = (dateStr?: string) => {
    if (dateStr) setSelectedDate(dateStr);
    setEditingTrade(null);
    setViewMode('add');
    syncTradeUrlParam(null);
  };

  // Save Trade handler
  const handleSaveTrade = async (tradeData: Partial<JournalTrade>) => {
    const saved = await saveJournalTrade(tradeData, projectId);
    setTrades((prev) => {
      const idx = prev.findIndex((t) => t.id === saved.id);
      const next = idx >= 0 ? prev.map((t, i) => (i === idx ? saved : t)) : [saved, ...prev];
      return sortJournalTrades(next);
    });
    if (saved.entryDate) {
      setSelectedDate(saved.entryDate);
      syncCalendarToDate(saved.entryDate);
    }
    // If we were editing an existing trade, go back to its detail view
    if (editingTrade) {
      setActiveTrade(saved);
      setEditingTrade(null);
      setViewMode('detail');
      syncTradeUrlParam(saved.id);
    } else {
      setActiveTrade(null);
      setViewMode('calendar');
      syncTradeUrlParam(null);
    }
  };

  // Delete Trade handler
  const handleDeleteTrade = async (tradeId: string) => {
    await deleteJournalTrade(tradeId);
    setTrades((prev) => prev.filter((t) => t.id !== tradeId));
    setActiveTrade(null);
    setEditingTrade(null);
    setViewMode('calendar');
    syncTradeUrlParam(null);
  };

  // Selected date trades
  const selectedDateTrades = useMemo(
    () => trades.filter((t) => t.entryDate === selectedDate),
    [trades, selectedDate]
  );

  // Active month trades and label for MonthlySummary & WeeklyBreakdown
  const monthLabel = useMemo(
    () =>
      new Date(currentYear, currentMonth, 1).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      }),
    [currentYear, currentMonth]
  );

  const monthTrades = useMemo(() => {
    const prefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-`;
    return trades.filter((t) => t.entryDate?.startsWith(prefix));
  }, [trades, currentYear, currentMonth]);

  return (
    <div className="relative flex flex-col h-full w-full overflow-hidden bg-background text-foreground font-sans">
      {/* ========================================================================= */}
      {/* BODY CONTENT (CALENDAR | ADD | DETAIL)                                    */}
      {/* ========================================================================= */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {viewMode === 'add' ? (
          /* ==================== VIEW 2: ADD TRADE ==================== */
          <main className="flex-1 overflow-y-auto px-6 py-6 sm:px-8 sm:py-8 min-w-0 w-full">
            <AddTradeView
              key={editingTrade ? editingTrade.id : 'new'}
              onBack={() => {
                // If editing, go back to detail view; else back to calendar
                if (editingTrade && activeTrade) {
                  setEditingTrade(null);
                  setViewMode('detail');
                  syncTradeUrlParam(activeTrade.id);
                } else {
                  setEditingTrade(null);
                  setViewMode('calendar');
                  syncTradeUrlParam(null);
                }
              }}
              onSave={handleSaveTrade}
              initialDate={selectedDate}
              editTrade={editingTrade}
            />
          </main>
        ) : viewMode === 'detail' && activeTrade ? (
          /* ==================== VIEW 4 & 5: TRADE DETAIL ==================== */
          <main className="flex-1 overflow-y-auto px-6 py-6 sm:px-8 sm:py-8 min-w-0 w-full">
            <TradeDetailView
              trade={activeTrade}
              allTrades={trades}
              onBack={() => {
                setViewMode('calendar');
                syncTradeUrlParam(null);
              }}
              onDelete={handleDeleteTrade}
              onEdit={(t) => {
                setActiveTrade(t);
                setEditingTrade(t);
                setViewMode('add');
                syncTradeUrlParam(null);
              }}
              onNavigateTrade={(next) => {
                setActiveTrade(next);
                if (next.entryDate) {
                  setSelectedDate(next.entryDate);
                  syncCalendarToDate(next.entryDate);
                }
                syncTradeUrlParam(next.id);
              }}
            />
          </main>
        ) : (
          /* ==================== VIEW 1: BIG CALENDAR & SIDEBAR (LOAD AT SAME TIME) ==================== */
          <>
            <main className="flex-1 overflow-y-auto px-4 pt-4 pb-20 sm:px-6 sm:pt-6 sm:pb-12 lg:px-6 lg:pt-6 lg:pb-12 min-w-0 w-full [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
              <div className="flex flex-col gap-4 sm:gap-6 w-full max-w-full">
                {/* Top-left header with Journal heading + Calendar controls */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <SidebarToggle className="-ml-2" />
                    <h1 className="text-xl font-semibold tracking-tight text-foreground font-sans">Journal</h1>
                    <div className="flex items-center gap-1 ml-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={handlePrevMonth}
                        className="h-7 w-7 sm:h-8 sm:w-8 p-0 rounded-lg text-zinc-600 hover:text-zinc-950 border-zinc-200 shrink-0 cursor-pointer"
                        title="Previous month"
                      >
                        <ChevronLeft className="size-3.5 sm:size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={handleNextMonth}
                        className="h-7 w-7 sm:h-8 sm:w-8 p-0 rounded-lg text-zinc-600 hover:text-zinc-950 border-zinc-200 shrink-0 cursor-pointer"
                        title="Next month"
                      >
                        <ChevronRight className="size-3.5 sm:size-4" />
                      </Button>

                      <Popover open={monthPickerOpen} onOpenChange={setMonthPickerOpen}>
                        <PopoverTrigger
                          render={
                            <button
                              type="button"
                              aria-label="Open calendar date picker"
                              className="inline-flex h-7 sm:h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-background px-2 sm:px-2.5 text-xs sm:text-sm font-semibold text-zinc-950 tracking-tight hover:bg-zinc-100/90 transition-colors cursor-pointer min-w-0 truncate"
                            >
                              <CalendarIcon className="size-3.5 text-zinc-500 shrink-0" />
                              <span className="truncate">{monthLabel}</span>
                              <ChevronDown className="size-3 text-zinc-400 shrink-0" />
                            </button>
                          }
                        />
                        <PopoverContent align="start" sideOffset={8} className="p-2.5 w-auto">
                          <Calendar
                            mode="single"
                            captionLayout="dropdown-buttons"
                            month={new Date(currentYear, currentMonth, 1)}
                            onMonthChange={(nextMonth) => {
                              handleSelectYearMonth(nextMonth.getFullYear(), nextMonth.getMonth());
                            }}
                            selected={parseIsoDate(selectedDate)}
                            onSelect={(day) => {
                              if (day) {
                                handleSelectYearMonth(day.getFullYear(), day.getMonth());
                                handleSelectDate(formatIsoDate(day));
                                setMonthPickerOpen(false);
                              }
                            }}
                            initialFocus
                          />
                          <div className="mt-1.5 pt-2 border-t border-zinc-100 flex items-center justify-between px-1">
                            <button
                              type="button"
                              onClick={() => {
                                handleJumpThisMonth();
                                setMonthPickerOpen(false);
                              }}
                              className="text-[11px] font-semibold text-zinc-600 hover:text-zinc-950 px-2 py-1 rounded-md hover:bg-zinc-100 transition-colors cursor-pointer"
                            >
                              Today
                            </button>
                            <span className="text-[11px] text-zinc-400">Pick month or date</span>
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <Popover>
                      <PopoverTrigger
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-card px-2.5 sm:px-3 py-1 text-xs font-medium text-foreground shadow-2xs hover:bg-muted/50 transition-colors cursor-pointer font-sans h-7 sm:h-8 shrink-0"
                      >
                        <Filter className="size-3.5 text-muted-foreground" />
                        <span className="hidden xs:inline">Filter</span>
                      </PopoverTrigger>
                      <PopoverContent align="end" className="w-56 p-3 flex flex-col gap-2.5 border border-border/80 bg-card shadow-xl rounded-xl font-sans z-50">
                        <span className="text-xs font-semibold text-foreground">Return / Currency Filter</span>
                        <div className="flex flex-col gap-1">
                          {[
                            { mode: '₹' as CurrencyMode, label: 'Currency (₹ / RS)', desc: 'Show absolute net rupee profit and loss' },
                            { mode: '%' as CurrencyMode, label: 'Perc (%)', desc: 'Show percentage return on trading capital' },
                            { mode: 'R' as CurrencyMode, label: 'Ratio (R)', desc: 'Show risk-multiple return relative to R' },
                          ].map((item) => (
                            <button
                              key={item.mode}
                              type="button"
                              onClick={() => setCurrencyMode(item.mode)}
                              className={cn(
                                'flex flex-col text-left px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer',
                                (currencyMode === item.mode || (item.mode === '₹' && currencyMode === '$'))
                                  ? 'bg-primary/10 text-primary font-semibold'
                                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                              )}
                            >
                              <span className="text-xs font-medium">{item.label}</span>
                              <span className="text-[10px] text-muted-foreground font-normal">{item.desc}</span>
                            </button>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>

                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      onClick={() => handleOpenAddTrade(selectedDate)}
                      className="bg-zinc-950 hover:bg-zinc-800 text-white font-medium shadow-xs gap-1.5 h-7 sm:h-8 px-2.5 sm:px-3 rounded-lg cursor-pointer shrink-0 text-xs sm:text-sm"
                    >
                      <Plus className="size-3.5" />
                      <span>Add</span>
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setDrawerOpen((prev) => !prev)}
                      aria-label={drawerOpen ? 'Close side panel' : 'Open side panel'}
                      title={drawerOpen ? 'Close side panel' : 'Open side panel'}
                      className="size-7 sm:size-8 rounded-lg text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 cursor-pointer shrink-0 flex items-center justify-center"
                    >
                      <RightPanelGlyph className="size-4" />
                    </Button>
                  </div>
                </div>

                {/* Big Monthly Calendar with Boxes */}
                <TradingCalendar
                  currentYear={currentYear}
                  currentMonth={currentMonth}
                  trades={trades}
                  selectedDate={selectedDate}
                  currencyMode={currencyMode}
                  drawerOpen={drawerOpen}
                  onSelectDate={handleSelectDate}
                  onPrevMonth={handlePrevMonth}
                  onNextMonth={handleNextMonth}
                  onJumpThisMonth={handleJumpThisMonth}
                  onSelectYearMonth={handleSelectYearMonth}
                  onCurrencyModeChange={setCurrencyMode}
                  onAddTrade={() => handleOpenAddTrade(selectedDate)}
                  onToggleDrawer={() => setDrawerOpen((prev) => !prev)}
                />

                {/* Bottom Cards: Monthly Summary & Weekly Breakdown */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-7">
                    <MonthlySummaryCard trades={monthTrades} monthLabel={monthLabel} />
                  </div>
                  <div className="lg:col-span-5">
                    <WeeklyBreakdownCard
                      trades={monthTrades}
                      currentYear={currentYear}
                      currentMonth={currentMonth}
                    />
                  </div>
                </div>
              </div>
            </main>

            {/* Sidebar drawer loads in tandem with calendar (Kortix docked sidebar style) */}
            {drawerOpen && (
              <DayDetailsDrawer
                date={selectedDate}
                trades={selectedDateTrades}
                onClose={() => setDrawerOpen(false)}
                onSelectTrade={handleOpenTradeDetail}
                onChangeDate={(newDate) => {
                  setSelectedDate(newDate);
                  syncCalendarToDate(newDate);
                }}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
