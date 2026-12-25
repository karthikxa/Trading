'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { Vela } from '@luxalgo/vela';
import { cn } from '@/lib/utils';

interface IndicatorItem {
  type: string;
  title: string;
  supported: boolean;
  present: boolean;
  beta?: boolean;
}

const FAV_KEY = 'vela-tv-fav-indicators';

export interface TvIndicatorsModalProps {
  open: boolean;
  getChart: () => Vela | null;
  onClose: () => void;
}

export default function TvIndicatorsModal({
  open,
  getChart,
  onClose,
}: TvIndicatorsModalProps) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'favorites' | 'active' | 'technicals'>('technicals');
  const [items, setItems] = useState<IndicatorItem[]>([]);
  const [favs, setFavs] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(FAV_KEY);
      if (saved) setFavs(JSON.parse(saved));
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const ch = getChart();
    if (!ch) return;
    ch.availableNativeIndicators()
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        setItems(
          list.map((i) => ({
            type: i.type,
            title: i.title || i.type,
            supported: i.supported !== false,
            present: Boolean(i.present),
            beta: Boolean(i.beta),
          })),
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, getChart]);

  const toggleFav = (type: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavs((prev) => {
      const next = prev.includes(type) ? prev.filter((x) => x !== type) : [...prev, type];
      try {
        window.localStorage.setItem(FAV_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const handleAdd = (item: IndicatorItem) => {
    const ch = getChart();
    if (!ch) return;
    try {
      ch.addNativeIndicator(item.type);
      setItems((prev) =>
        prev.map((x) => (x.type === item.type ? { ...x, present: true } : x)),
      );
      setNotice(`Added ${item.title}`);
      window.setTimeout(() => setNotice(null), 1800);
    } catch {
      setNotice(`Could not add ${item.title}`);
      window.setTimeout(() => setNotice(null), 1800);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((item) => {
        if (tab === 'favorites') return favs.includes(item.type);
        if (tab === 'active') return item.present;
        return true;
      })
      .filter(
        (item) =>
          !q ||
          item.title.toLowerCase().includes(q) ||
          item.type.toLowerCase().includes(q),
      );
  }, [items, tab, favs, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-transparent"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Indicators, metrics, and strategies"
        style={{
          fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
          textTransform: 'none',
          fontVariant: 'normal',
          fontVariantCaps: 'normal',
          fontFeatureSettings: '"smcp" 0, "c2sc" 0',
        }}
        className="flex h-[640px] max-h-[88vh] w-[840px] max-w-[94vw] flex-col overflow-hidden rounded-[20px] border border-[#ebebeb] dark:border-[#2a2e39] bg-white dark:bg-[#1e222d] text-[#131722] dark:text-[#d1d4dc] shadow-[0_12px_40px_rgba(0,0,0,0.12)] select-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <h2 className="text-[20px] font-semibold tracking-tight">
            Indicators, metrics, and strategies
          </h2>
          <div className="flex items-center gap-3">
            {notice && (
              <span className="rounded-full bg-[#131722] px-3 py-1 text-[12px] font-medium text-white dark:bg-white dark:text-[#131722]">
                {notice}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="px-6 pb-3.5 border-b border-[#ebebeb] dark:border-[#2a2e39]">
          <div className="flex h-10 items-center gap-2.5 rounded-[8px] border border-[#e0e3eb] dark:border-[#363a45] bg-white dark:bg-[#131722] px-3.5 focus-within:border-[#b2b5be]">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-[#787b86] shrink-0">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
            </svg>
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') onClose();
              }}
              placeholder="Search"
              className="w-full bg-transparent text-[14px] outline-none placeholder:text-[#8c8f99]"
            />
          </div>
        </div>

        {/* Two-column Body */}
        <div className="flex flex-1 min-h-0">
          {/* Sidebar */}
          <nav className="w-[220px] shrink-0 border-r border-[#ebebeb] dark:border-[#2a2e39] px-3 py-4 space-y-5 overflow-y-auto">
            <div>
              <div className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#787b86]">
                Personal
              </div>
              <button
                type="button"
                onClick={() => setTab('favorites')}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-[14px] font-medium transition-colors cursor-pointer',
                  tab === 'favorites'
                    ? 'bg-[#f0f0f0] text-[#000000] dark:bg-[#2a2e39] dark:text-white'
                    : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f5f5f5] dark:hover:bg-[#262b38]',
                )}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3 6.2 20.4l1.1-6.5-4.7-4.6 6.5-.9L12 2.5z" strokeLinejoin="round" />
                </svg>
                <span>Favorites</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('active')}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-[14px] font-medium transition-colors cursor-pointer',
                  tab === 'active'
                    ? 'bg-[#f0f0f0] text-[#000000] dark:bg-[#2a2e39] dark:text-white'
                    : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f5f5f5] dark:hover:bg-[#262b38]',
                )}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M4 17l5-5 4 4 7-8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>On chart</span>
              </button>
            </div>

            <div>
              <div className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#787b86]">
                Built-in
              </div>
              <button
                type="button"
                onClick={() => setTab('technicals')}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-[14px] font-medium transition-colors cursor-pointer',
                  tab === 'technicals'
                    ? 'bg-[#f0f0f0] text-[#000000] dark:bg-[#2a2e39] dark:text-white'
                    : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f5f5f5] dark:hover:bg-[#262b38]',
                )}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M3 17h18M6 17V9m4 8V5m4 12v-6m4 6v-4" strokeLinecap="round" />
                </svg>
                <span>Technicals</span>
              </button>
            </div>
          </nav>

          {/* List */}
          <div className="flex-1 overflow-y-auto px-3 py-3">
            <div className="flex items-center justify-between px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#787b86]">
              <span>Name</span>
              <span>Source</span>
            </div>

            {filtered.map((item) => {
              const isFav = favs.includes(item.type);
              return (
                <button
                  key={item.type}
                  type="button"
                  disabled={!item.supported}
                  onClick={() => handleAdd(item)}
                  className="flex w-full items-center justify-between rounded-[8px] px-3 py-2.5 text-left text-[14px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] disabled:opacity-40 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => toggleFav(item.type, e)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') toggleFav(item.type, e as unknown as React.MouseEvent);
                      }}
                      title={isFav ? 'Remove favorite' : 'Add to favorites'}
                      className="flex h-5 w-5 items-center justify-center text-[#131722] dark:text-white opacity-80 hover:opacity-100"
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill={isFav ? 'currentColor' : 'none'}
                        stroke="currentColor"
                        strokeWidth="1.8"
                      >
                        <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3 6.2 20.4l1.1-6.5-4.7-4.6 6.5-.9L12 2.5z" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span className="truncate font-medium">{item.title}</span>
                    {item.present && (
                      <span className="rounded bg-[#089981]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#089981]">
                        ACTIVE
                      </span>
                    )}
                    {item.beta && (
                      <span className="rounded bg-[#f0f3fa] px-1.5 py-0.5 text-[10px] font-semibold text-[#787b86]">
                        BETA
                      </span>
                    )}
                  </div>
                  <span className="text-[12px] text-[#2962ff] shrink-0">Vela Built-in</span>
                </button>
              );
            })}

            {filtered.length === 0 && (
              <div className="py-14 text-center text-[13px] text-[#787b86]">
                {tab === 'favorites'
                  ? 'Star any indicator in Technicals to save it here.'
                  : tab === 'active'
                    ? 'No indicators on chart yet.'
                    : 'No matching indicators.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
