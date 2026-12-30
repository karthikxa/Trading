'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { Vela } from '@luxalgo/vela';
import { cn } from '@/lib/utils';
import TvPineEditor, { loadSavedScripts, saveScripts, syncScriptsFromDb, type SavedPineScript } from './TvPineEditor';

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
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragRef = React.useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    if (open) setOffset({ x: 0, y: 0 });
  }, [open]);

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: offset.x, oy: offset.y };
    setDragging(true);
    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      setOffset({ x: d.ox + (ev.clientX - d.sx), y: d.oy + (ev.clientY - d.sy) });
    };
    const onUp = () => {
      dragRef.current = null;
      setDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };
  const [tab, setTab] = useState<'favorites' | 'myscripts' | 'active' | 'technicals'>('technicals');
  const [savedScripts, setSavedScripts] = useState<SavedPineScript[]>([]);
  const [pineOpen, setPineOpen] = useState(false);
  const [editingScript, setEditingScript] = useState<SavedPineScript | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SavedPineScript | null>(null);

  useEffect(() => {
    setSavedScripts(loadSavedScripts());
    void syncScriptsFromDb().then(setSavedScripts);
    const onUpdated = () => setSavedScripts(loadSavedScripts());
    const onOpenPine = (e: Event) => {
      const detail = (e as CustomEvent<{ id?: string; title?: string }>).detail;
      const list = loadSavedScripts();
      const match =
        list.find((s) => s.id === detail?.id) ||
        list.find((s) => detail?.title && s.name.toLowerCase() === detail.title.toLowerCase()) ||
        list.find((s) => s.active) ||
        list[0] ||
        null;
      setEditingScript(match);
      setPineOpen(true);
    };
    window.addEventListener('tv-scripts-updated', onUpdated);
    window.addEventListener('tv-open-pine-editor', onOpenPine);
    return () => {
      window.removeEventListener('tv-scripts-updated', onUpdated);
      window.removeEventListener('tv-open-pine-editor', onOpenPine);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setSavedScripts(loadSavedScripts());
    void syncScriptsFromDb().then(setSavedScripts);
  }, [open, tab]);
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

  const openPine = (sc: SavedPineScript | null) => {
    setEditingScript(sc);
    setPineOpen(true);
    onClose();
  };

  if (!open) {
    return (
      <TvPineEditor
        open={pineOpen}
        initialScript={editingScript}
        getChart={getChart}
        onClose={() => setPineOpen(false)}
      />
    );
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-transparent pointer-events-none pl-[260px] pr-[24px]"
    >
      <div
        role="dialog"
        aria-label="Indicators, metrics, and strategies"
        style={{
          fontFamily: '"Trebuchet MS", Arial, sans-serif',
          textTransform: 'none',
          fontVariant: 'normal',
          fontVariantCaps: 'normal',
          fontFeatureSettings: '"smcp" 0, "c2sc" 0',
          transform: `translate(${offset.x}px, ${offset.y}px)`,
        }}
        className="pointer-events-auto flex h-[680px] max-h-[88vh] w-[840px] max-w-full flex-col overflow-hidden rounded-[20px] border border-[#ebebeb] dark:border-[#2a2e39] bg-white dark:bg-[#1e222d] text-[#131722] dark:text-[#d1d4dc] shadow-[0_12px_40px_rgba(0,0,0,0.12)] select-none"
      >
        {/* Draggable Header */}
        <div
          onPointerDown={startDrag}
          style={{ cursor: dragging ? 'grabbing' : 'grab' }}
          className="flex items-center justify-between px-6 pt-5 pb-3"
        >
          <h2 className="text-[20px] font-semibold tracking-tight">
            Indicators, metrics, and strategies
          </h2>
          <div className="flex items-center gap-3">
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
          <div className="flex h-11 items-center gap-2.5 rounded-[10px] border border-[#d8dbe2] dark:border-[#363a45] bg-white dark:bg-[#131722] px-3.5 focus-within:border-[#b2b5be]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="text-[#787b86] shrink-0">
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
              className="w-full border-0 bg-transparent text-[15px] outline-none focus:outline-none focus:ring-0 placeholder:text-[#8c8f99]"
            />
          </div>
        </div>

        {/* Two-column Body */}
        <div className="flex flex-1 min-h-0">
          {/* Sidebar */}
          <nav className="w-[240px] shrink-0 border-r border-[#ebebeb] dark:border-[#2a2e39] px-3.5 py-4 space-y-5 overflow-y-auto">
            <div>
              <div className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#787b86]">
                Personal
              </div>
              <button
                type="button"
                onClick={() => setTab('favorites')}
                className={cn(
                  'flex w-full items-center gap-3 rounded-[8px] px-3 py-2.5 text-[15px] font-medium transition-colors cursor-pointer',
                  tab === 'favorites'
                    ? 'bg-[#f0f0f0] text-[#000000] dark:bg-[#2a2e39] dark:text-white'
                    : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f5f5f5] dark:hover:bg-[#262b38]',
                )}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3 6.2 20.4l1.1-6.5-4.7-4.6 6.5-.9L12 2.5z" strokeLinejoin="round" />
                </svg>
                <span>Favorites</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('myscripts')}
                className={cn(
                  'flex w-full items-center gap-3 rounded-[8px] px-3 py-2.5 text-[15px] font-medium transition-colors cursor-pointer',
                  tab === 'myscripts'
                    ? 'bg-[#f0f0f0] text-[#000000] dark:bg-[#2a2e39] dark:text-white'
                    : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f5f5f5] dark:hover:bg-[#262b38]',
                )}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <circle cx="12" cy="8" r="3.6" />
                  <path d="M5 20c0-3.6 3.2-6 7-6s7 2.4 7 6" strokeLinecap="round" />
                </svg>
                <span>My scripts</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('active')}
                className={cn(
                  'flex w-full items-center gap-3 rounded-[8px] px-3 py-2.5 text-[15px] font-medium transition-colors cursor-pointer',
                  tab === 'active'
                    ? 'bg-[#f0f0f0] text-[#000000] dark:bg-[#2a2e39] dark:text-white'
                    : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f5f5f5] dark:hover:bg-[#262b38]',
                )}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M4 17l5-5 4 4 7-8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>On chart</span>
              </button>
            </div>

            <div>
              <div className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#787b86]">
                Built-in
              </div>
              <button
                type="button"
                onClick={() => setTab('technicals')}
                className={cn(
                  'flex w-full items-center gap-3 rounded-[8px] px-3 py-2.5 text-[15px] font-medium transition-colors cursor-pointer',
                  tab === 'technicals'
                    ? 'bg-[#f0f0f0] text-[#000000] dark:bg-[#2a2e39] dark:text-white'
                    : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f5f5f5] dark:hover:bg-[#262b38]',
                )}
              >
                <svg width="22" height="22" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 13l4-4 5 4 6-6" />
                  <path d="M5 21v-2m4 2v-5m4 5v-3m4 3v-6m4 6v-4" />
                </svg>
                <span>Technicals</span>
              </button>
            </div>
          </nav>

          {/* List */}
          {tab === 'myscripts' ? (
            <div className="flex-1 overflow-y-auto px-6 py-4">
              {savedScripts.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center py-12">
                  <svg width="76" height="64" viewBox="0 0 76 64" fill="none" stroke="#131722" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" className="mb-5">
                    <path d="M10 52 L38 8 L66 52 Z" />
                    <path d="M16 42 L31 28 L43 38 L56 26" />
                  </svg>
                  <div className="text-[20px] font-semibold text-[#131722]">No personal scripts, yet</div>
                  <p className="mt-2 max-w-[360px] text-[14px] leading-[21px] text-[#5d606b]">
                    Start creating your own indicators and strategies with Pine Script®, or remix an existing one to make it yours.
                  </p>
                  <button
                    type="button"
                    onClick={() => openPine(null)}
                    className="mt-5 rounded-[8px] bg-[#1f1f1f] px-5 py-2.5 text-[14px] font-medium text-white hover:bg-[#000000] cursor-pointer"
                  >
                    Create script
                  </button>
                </div>
              ) : (
                <div>
                  <div className="mb-2 flex items-center justify-between px-3">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-[#787b86]">Script name</span>
                    <button
                      type="button"
                      onClick={() => openPine(null)}
                      style={{ fontFamily: '"Trebuchet MS", Arial, sans-serif' }}
                      className="rounded-[8px] bg-[#1f1f1f] px-3.5 py-1.5 text-[13.5px] font-medium tracking-normal text-white hover:bg-[#000000] cursor-pointer"
                    >
                      + Create script
                    </button>
                  </div>
                  <div className="space-y-1">
                    {savedScripts.map((sc) => (
                      <div key={sc.id} className="group flex items-center justify-between rounded-[8px] px-3 py-2.5 hover:bg-[#e8f0fe] transition-colors">
                        <button
                          type="button"
                          onClick={async () => {
                            const ch = getChart() as unknown as { runScript?: (src: string) => Promise<unknown> | unknown } | null;
                            if (ch?.runScript) {
                              try {
                                await ch.runScript(sc.code);
                                saveScripts(savedScripts.map((x) => (x.id === sc.id ? { ...x, active: true } : x)));
                                setNotice(`Added ${sc.name}`);
                                window.setTimeout(() => setNotice(null), 1600);
                              } catch {
                                openPine(sc);
                              }
                            } else {
                              openPine(sc);
                            }
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left text-[14px] font-medium text-[#131722] truncate cursor-pointer"
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="shrink-0 text-[#787b86] opacity-0 group-hover:opacity-100 transition-opacity">
                            <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3 6.2 20.4l1.1-6.5-4.7-4.6 6.5-.9L12 2.5z" strokeLinejoin="round" />
                          </svg>
                          <span className="truncate">{sc.name}</span>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#131722" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                            <path d="M3 12c2.5-3.2 5.5-3.2 9 0s6.5 3.2 9 0" />
                            <path d="M7.5 2.5v4.5m-2-2 2 2 2-2" />
                            <path d="M16.5 21.5V17m-2 2 2-2 2 2" />
                          </svg>
                        </button>
                        <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                          <div className="relative group/src">
                            <button
                              type="button"
                              aria-label="Source code"
                              onClick={() => openPine(sc)}
                              className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#5d606b] hover:bg-[#bbdefb] hover:text-[#131722] cursor-pointer"
                            >
                              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M9 4H8a2 2 0 0 0-2 2v3.5A2.5 2.5 0 0 1 3.5 12 2.5 2.5 0 0 1 6 14.5V18a2 2 0 0 0 2 2h1" />
                                <path d="M15 4h1a2 2 0 0 1 2 2v3.5a2.5 2.5 0 0 0 2.5 2.5 2.5 2.5 0 0 0-2.5 2.5V18a2 2 0 0 1-2 2h-1" />
                              </svg>
                            </button>
                            <div className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-[6px] bg-[#1f1f1f] px-2.5 py-1 text-[12px] font-medium text-white opacity-0 shadow-md transition-opacity group-hover/src:opacity-100">
                              Source code
                              <span className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-[#1f1f1f]" />
                            </div>
                          </div>
                          <div className="relative group/del">
                            <button
                              type="button"
                              aria-label="Delete"
                              onClick={() => setPendingDelete(sc)}
                              className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#5d606b] hover:bg-[#f23645]/15 hover:text-[#f23645] cursor-pointer"
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                                <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            </button>
                            <div className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-[6px] bg-[#1f1f1f] px-2.5 py-1 text-[12px] font-medium text-white opacity-0 shadow-md transition-opacity group-hover/del:opacity-100">
                              Delete
                              <span className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-[#1f1f1f]" />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
          <div className="flex-1 overflow-y-auto px-3 py-3">
            <div className="flex items-center justify-between px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#787b86]">
              <span>Script name</span>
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
          )}
        </div>
      </div>
      <TvPineEditor
        open={pineOpen}
        initialScript={editingScript}
        getChart={getChart}
        onClose={() => setPineOpen(false)}
      />

      {pendingDelete && (
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPendingDelete(null);
          }}
          className="pointer-events-auto fixed inset-0 z-[260] flex items-center justify-center bg-transparent p-4"
        >
          <div
            style={{
              fontFamily: '"Trebuchet MS", Arial, sans-serif',
              boxShadow: '0 12px 40px rgba(19, 23, 34, 0.2)',
            }}
            className="pointer-events-auto relative w-[420px] max-w-full rounded-[16px] border border-[#e0e3eb] bg-white p-6 text-[#131722]"
          >
            <button
              type="button"
              aria-label="Close"
              onClick={() => setPendingDelete(null)}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
            >
              <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M4 4l10 10M14 4L4 14" strokeLinecap="round" />
              </svg>
            </button>
            <h3 className="pr-6 text-[19px] font-semibold text-[#000000]">Delete this script?</h3>
            <p className="mt-3 text-[14px] leading-[21px] text-[#131722]">
              Doing this will permanently delete your &ldquo;{pendingDelete.name}&rdquo; script. You will lose access to its source code forever.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="h-[36px] rounded-[8px] border border-[#e0e3eb] px-4 text-[14px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = savedScripts.filter((x) => x.id !== pendingDelete.id);
                  saveScripts(next);
                  setSavedScripts(next);
                  setPendingDelete(null);
                }}
                className="h-[36px] rounded-[8px] bg-[#f23645] px-5 text-[14px] font-medium text-white hover:bg-[#d92d3b] cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
      {notice && (
        <div
          style={{ fontFamily: '"Trebuchet MS", Arial, sans-serif' }}
          className="pointer-events-none fixed bottom-6 left-1/2 z-[100010] flex -translate-x-1/2 items-center gap-2.5 rounded-[12px] bg-[#1f1f1f] px-4 py-2.5 text-[14px] font-medium text-white shadow-[0_10px_28px_rgba(0,0,0,0.28)]"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#089981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
            <path d="M3 8.5l3.2 3.2L13 4.8" />
          </svg>
          <span>{notice}</span>
        </div>
      )}
    </div>
  );
}
