'use client';

import React, { useEffect, useState } from 'react';
import TvSymbolIcon from './TvSymbolIcon';
import { cn } from '@/lib/utils';

interface SavedAlert {
  symbol: string;
  condition: string;
  operator?: string;
  value: number;
  message: string;
  active?: boolean;
  createdAt?: number;
}

interface TvAlertsPanelProps {
  open: boolean;
  onCreateAlert: () => void;
}

type SortKey =
  | 'sym_asc' | 'sym_desc'
  | 'name_asc' | 'name_desc'
  | 'msg_asc' | 'msg_desc'
  | 'date_asc' | 'date_desc'
  | 'trig_asc' | 'trig_desc';

const ASC_SVG = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="none" className="shrink-0">
    <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" d="M19.5 18.5h-3M21.5 13.5h-5M23.5 8.5h-7M8.5 20.5V7M12.5 11l-4-4-4 4" />
  </svg>
);

const DESC_SVG = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="none" className="shrink-0">
    <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" d="M19.5 18.5h-3M21.5 13.5h-5M23.5 8.5h-7M8.5 7v13.5M4.5 16.5l4 4 4-4" />
  </svg>
);

const CHECK_SVG = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 11 9" width="11" height="9" fill="none">
    <path stroke="currentColor" strokeWidth="2" d="M0.999878 4L3.99988 7L9.99988 1" />
  </svg>
);

const SECTION_CHEV = (open: boolean) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 8" width="11" height="6" className={cn('shrink-0 transition-transform', open && 'rotate-180')}>
    <path fill="currentColor" d="M0 1.475l7.396 6.04.596.485.593-.49L16 1.39 14.807 0 7.393 6.122 8.58 6.12 1.186.08z" />
  </svg>
);

export default function TvAlertsPanel({ open, onCreateAlert }: TvAlertsPanelProps) {
  const [subTab, setSubTab] = useState<'alerts' | 'log'>('alerts');
  const [alerts, setAlerts] = useState<SavedAlert[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('date_desc');
  const [menu, setMenu] = useState<'sort' | 'more' | 'logMore' | null>(null);
  const [showFilter, setShowFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [secOpen, setSecOpen] = useState({ show: true, filter: true, type: true, list: true });
  const [filterOpts, setFilterOpts] = useState({ symbol: false, interval: false });
  const [typeOpts, setTypeOpts] = useState({ price: false, technicals: false, watchlist: false });
  const [listOpts, setListOpts] = useState({ name: true, message: true, source: true, logo: true, triggered: true });
  const [logListOpts, setLogListOpts] = useState({ name: true, message: true, logo: true, webhook: true });
  const [btnTip, setBtnTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const showBtnTip = (e: React.MouseEvent, text: string) => {
    const r = e.currentTarget.getBoundingClientRect();
    setBtnTip({ x: r.left + r.width / 2, y: r.top, text });
  };
  const hideBtnTip = () => setBtnTip(null);
  const [hoverTip, setHoverTip] = useState<{ y: number; alert: SavedAlert } | null>(null);

  const reload = () => {
    try {
      const raw = window.localStorage.getItem('tv_alerts_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setAlerts(parsed);
      }
    } catch { /* ignore */ }
  };

  useEffect(() => {
    if (open) reload();
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'tv_alerts_v1') reload();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('tv-alerts-updated', reload);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('tv-alerts-updated', reload);
    };
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const visible = alerts
    .filter((a) => (showFilter === 'active' ? a.active !== false : showFilter === 'inactive' ? a.active === false : true))
    .filter((a) => (!q ? true : `${a.symbol} ${a.message} ${a.condition}`.toLowerCase().includes(q)))
    .slice()
    .sort((a, b) => {
      if (sortKey === 'sym_asc') return a.symbol.localeCompare(b.symbol);
      if (sortKey === 'sym_desc') return b.symbol.localeCompare(a.symbol);
      if (sortKey === 'msg_asc' || sortKey === 'name_asc') return a.message.localeCompare(b.message);
      if (sortKey === 'msg_desc' || sortKey === 'name_desc') return b.message.localeCompare(a.message);
      if (sortKey === 'date_asc' || sortKey === 'trig_asc') return (a.createdAt ?? 0) - (b.createdAt ?? 0);
      return (b.createdAt ?? 0) - (a.createdAt ?? 0);
    });

  const removeAt = (target: SavedAlert) => {
    const next = alerts.filter((a) => !(a.createdAt === target.createdAt && a.symbol === target.symbol && a.value === target.value));
    setAlerts(next);
    setHoverTip(null);
    try { window.localStorage.setItem('tv_alerts_v1', JSON.stringify(next)); } catch { /* ignore */ }
  };

  const toggleActive = (target: SavedAlert) => {
    const next = alerts.map((a) =>
      a.createdAt === target.createdAt && a.symbol === target.symbol && a.value === target.value
        ? { ...a, active: a.active === false ? true : false }
        : a,
    );
    setAlerts(next);
    try { window.localStorage.setItem('tv_alerts_v1', JSON.stringify(next)); } catch { /* ignore */ }
  };

  const fmtCreated = (ts?: number) => {
    if (!ts) return '—';
    const d = new Date(ts);
    const day = d.toLocaleDateString('en-US', { weekday: 'short', day: '2-digit', month: 'short' });
    const yr = String(d.getFullYear()).slice(-2);
    const tm = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    return `${day} '${yr}  ${tm}`;
  };

  const activeCount = alerts.filter((a) => a.active !== false).length;
  const inactiveCount = alerts.filter((a) => a.active === false).length;

  const sortGroups: Array<Array<{ key: SortKey; label: string; asc: boolean }>> = [
    [
      { key: 'sym_asc', label: 'Symbol (A to Z)', asc: true },
      { key: 'sym_desc', label: 'Symbol (Z to A)', asc: false },
    ],
    [
      { key: 'name_asc', label: 'Name (A to Z)', asc: true },
      { key: 'name_desc', label: 'Name (Z to A)', asc: false },
    ],
    [
      { key: 'msg_asc', label: 'Message (A to Z)', asc: true },
      { key: 'msg_desc', label: 'Message (Z to A)', asc: false },
    ],
    [
      { key: 'date_asc', label: 'Date created (oldest first)', asc: true },
      { key: 'date_desc', label: 'Date created (newest first)', asc: false },
    ],
    [
      { key: 'trig_asc', label: 'Time triggering (oldest first)', asc: true },
      { key: 'trig_desc', label: 'Time triggering (newest first)', asc: false },
    ],
  ];

  return (
    <aside
      style={{ fontFamily: '"Trebuchet MS", Arial, sans-serif' }}
      className="relative flex h-full w-[300px] shrink-0 flex-col border-l border-[#ebebeb] bg-white text-[#000000]"
    >
      {/* Backdrop to dismiss open Sort/More popovers */}
      {menu && <div className="fixed inset-0 z-30" onClick={() => setMenu(null)} />}

      {/* Segmented tabs: Alerts | Log */}
      <div className="px-3 pt-2.5 pb-1.5">
        <div className="grid h-[34px] grid-cols-2 gap-[3px] rounded-[8px] bg-[#f2f2f2] p-[3px]">
          {(['alerts', 'log'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => { setSubTab(t); setMenu(null); setSearchOpen(false); }}
              className={cn(
                'flex h-[28px] items-center justify-center rounded-[5px] px-[12px] text-[14px] font-medium leading-[18px] transition-colors cursor-pointer',
                subTab === t
                  ? 'bg-white text-[#000000] shadow-[0_0_2px_0_#dbdbdb]'
                  : 'bg-transparent text-[#464646] hover:text-[#000000]',
              )}
            >
              {t === 'alerts' ? 'Alerts' : 'Log'}
            </button>
          ))}
        </div>
      </div>

      {/* Toolbar row */}
      {subTab === 'alerts' ? (
        searchOpen ? (
          <div className="flex h-[42px] items-center border-b border-[#ebebeb] px-2.5">
            <div className="flex h-[34px] w-full items-center gap-1.5 rounded-[8px] border border-[#dbdbdb] px-2 focus-within:border-[#000000]">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18" fill="none" className="shrink-0 text-[#a8a8a8]">
                <path stroke="currentColor" d="M11.85 11.93A5.48 5.48 0 0 0 8 2.5a5.5 5.5 0 1 0 3.85 9.43zm0 0L16 16" />
              </svg>
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search"
                className="h-[30px] min-w-0 flex-1 bg-transparent px-[2px] text-[14px] font-normal leading-[18px] text-[#000000] outline-none placeholder:text-[#8c8c8c]"
              />
              <button
                type="button"
                title="Close search"
                onClick={() => { setQuery(''); setSearchOpen(false); }}
                className="flex h-6 w-6 items-center justify-center rounded text-[#707070] hover:bg-[#f2f2f2] cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18">
                  <path fill="currentColor" d="M9.707 9l4.647-4.646-.707-.708L9 8.293 4.354 3.646l-.708.708L8.293 9l-4.647 4.646.708.708L9 9.707l4.646 4.647.708-.707L9.707 9z" />
                </svg>
              </button>
            </div>
          </div>
        ) : (
          <div className="relative flex h-[42px] items-center justify-between border-b border-[#ebebeb] px-1">
            <button
              type="button"
              title="Create alert"
              onClick={onCreateAlert}
              className="flex h-[38px] w-[38px] items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28">
                <path fill="currentColor" d="M13.9 14.1V22h1.2v-7.9H23v-1.2h-7.9V5h-1.2v7.9H6v1.2h7.9Z" />
              </svg>
            </button>
            <div className="flex items-center">
              <button
                type="button"
                title="Search alerts"
                onClick={() => { setSearchOpen(true); setMenu(null); }}
                className="flex h-[38px] w-[38px] items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none">
                  <path stroke="currentColor" d="M17.4 17.5a7 7 0 1 0-4.9 2c1.9 0 3.64-.76 4.9-2zm0 0l5.1 5" />
                </svg>
              </button>
              <button
                type="button"
                title="Sort alerts"
                onClick={() => setMenu((m) => (m === 'sort' ? null : 'sort'))}
                className={cn('flex h-[38px] w-[38px] items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer', menu === 'sort' && 'bg-[#f2f2f2]')}
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none">
                  <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" d="M19.5 18.5h-3M21.5 13.5h-5M23.5 8.5h-7M8.5 7v13.5M4.5 16.5l4 4 4-4" />
                </svg>
              </button>
              <button
                type="button"
                title="Options"
                onClick={() => setMenu((m) => (m === 'more' ? null : 'more'))}
                className={cn('flex h-[38px] w-[38px] items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer', menu === 'more' && 'bg-[#f2f2f2]')}
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none">
                  <path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M7.5 13a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0zm9.5-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0zm9.5-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM19 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0z" />
                </svg>
              </button>
            </div>

            {/* Sort popover */}
            {menu === 'sort' && (
              <div className="absolute right-2 top-[44px] z-40 w-[262px] rounded-[6px] border border-[#ebebeb] bg-white py-[6px] shadow-[0_6px_20px_rgba(0,0,0,0.14)]">
                {sortGroups.map((grp, gi) => (
                  <React.Fragment key={gi}>
                    {gi > 0 && <div className="my-[4px] h-px bg-[#ebebeb]" />}
                    {grp.map((it) => {
                      const active = sortKey === it.key;
                      return (
                        <button
                          key={it.key}
                          type="button"
                          onClick={() => { setSortKey(it.key); setMenu(null); }}
                          className={cn(
                            'flex h-[32px] w-full items-center gap-2 px-2 text-left text-[14px] font-normal cursor-pointer',
                            active ? 'bg-[#222222] text-white' : 'text-[#000000] hover:bg-[#f2f2f2]',
                          )}
                        >
                          {it.asc ? ASC_SVG : DESC_SVG}
                          <span className="truncate">{it.label}</span>
                        </button>
                      );
                    })}
                  </React.Fragment>
                ))}
              </div>
            )}

            {/* More options popover */}
            {menu === 'more' && (
              <div className="tv-thin-scroll absolute right-2 top-[44px] z-40 max-h-[78vh] w-[244px] overflow-y-auto rounded-[6px] border border-[#ebebeb] bg-white py-[6px] shadow-[0_6px_20px_rgba(0,0,0,0.14)]">
                <button
                  type="button"
                  disabled={inactiveCount === 0}
                  onClick={() => {
                    const next = alerts.map((a) => ({ ...a, active: true }));
                    setAlerts(next);
                    try { window.localStorage.setItem('tv_alerts_v1', JSON.stringify(next)); } catch { /* ignore */ }
                    setMenu(null);
                  }}
                  className="flex h-[32px] w-full items-center gap-2 px-2 text-[14px] text-[#000000] hover:bg-[#f2f2f2] disabled:opacity-40 cursor-pointer disabled:cursor-default"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" className="shrink-0"><path fill="currentColor" fillRule="evenodd" d="M23 14.5a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0zm1 0a10.5 10.5 0 1 1-21 0 10.5 10.5 0 0 1 21 0zM11.3 9.6l-.8-.6v11l.8-.6 6-4.5.53-.4-.53-.4-6-4.5zm4.87 4.9L11.5 18v-7l4.67 3.5z" /></svg>
                  <span>Restart all inactive</span>
                </button>
                <button
                  type="button"
                  disabled={activeCount === 0}
                  onClick={() => {
                    const next = alerts.map((a) => ({ ...a, active: false }));
                    setAlerts(next);
                    try { window.localStorage.setItem('tv_alerts_v1', JSON.stringify(next)); } catch { /* ignore */ }
                    setMenu(null);
                  }}
                  className="flex h-[32px] w-full items-center gap-2 px-2 text-[14px] text-[#000000] hover:bg-[#f2f2f2] disabled:opacity-40 cursor-pointer disabled:cursor-default"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" className="shrink-0"><path fill="currentColor" fillRule="evenodd" d="M13.5 24a9.5 9.5 0 1 0 0-19 9.5 9.5 0 0 0 0 19zm0 1a10.5 10.5 0 1 0 0-21 10.5 10.5 0 0 0 0 21zM11 10h1v9h-1v-9zm5 0h-1v9h1v-9z" /></svg>
                  <span>Pause all</span>
                </button>
                <button
                  type="button"
                  disabled={inactiveCount === 0}
                  onClick={() => {
                    const next = alerts.filter((a) => a.active !== false);
                    setAlerts(next);
                    try { window.localStorage.setItem('tv_alerts_v1', JSON.stringify(next)); } catch { /* ignore */ }
                    setMenu(null);
                  }}
                  className="flex h-[32px] w-full items-center gap-2 px-2 text-[14px] text-[#000000] hover:bg-[#f2f2f2] disabled:opacity-40 cursor-pointer disabled:cursor-default"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" className="shrink-0"><path fill="currentColor" d="M18 7h5v1h-2.01l-1.33 14.64a1.5 1.5 0 0 1-1.5 1.36H9.84a1.5 1.5 0 0 1-1.49-1.36L7.01 8H5V7h5V6c0-1.1.9-2 2-2h4a2 2 0 0 1 2 2v1Zm-6-2a1 1 0 0 0-1 1v1h6V6a1 1 0 0 0-1-1h-4ZM8.02 8l1.32 14.54a.5.5 0 0 0 .5.46h8.33a.5.5 0 0 0 .5-.46L19.99 8H8.02Z" /></svg>
                  <span>Delete all inactive</span>
                </button>

                <div className="my-1 h-px bg-[#ebebeb]" />
                <button type="button" onClick={() => setSecOpen((s) => ({ ...s, show: !s.show }))} className="flex h-[24px] w-full items-center justify-between px-3 text-[11px] uppercase tracking-wide text-[#808080] cursor-pointer">
                  <span>Show alerts</span>
                  {SECTION_CHEV(secOpen.show)}
                </button>
                {secOpen.show && ([
                  ['all', 'All', alerts.length],
                  ['active', 'Active only', activeCount],
                  ['inactive', 'Inactive only', inactiveCount],
                ] as const).map(([id, lbl, cnt]) => (
                  <button key={id} type="button" onClick={() => setShowFilter(id)} className={cn('flex h-[32px] w-full items-center justify-between px-3 text-[14px] hover:bg-[#f2f2f2] cursor-pointer', showFilter === id && 'font-medium')}>
                    <span>{lbl}</span>
                    <span className="text-[12px] text-[#808080]">{cnt}</span>
                  </button>
                ))}

                <div className="my-1 h-px bg-[#ebebeb]" />
                <button type="button" onClick={() => setSecOpen((s) => ({ ...s, filter: !s.filter }))} className="flex h-[24px] w-full items-center justify-between px-3 text-[11px] uppercase tracking-wide text-[#808080] cursor-pointer">
                  <span>Filter alerts</span>
                  {SECTION_CHEV(secOpen.filter)}
                </button>
                {secOpen.filter && ([
                  ['symbol', 'Current symbol'],
                  ['interval', 'Current time interval'],
                ] as const).map(([k, lbl]) => (
                  <button key={k} type="button" onClick={() => setFilterOpts((p) => ({ ...p, [k]: !p[k] }))} className="flex h-[32px] w-full items-center gap-2.5 px-3 text-[14px] hover:bg-[#f2f2f2] cursor-pointer">
                    <span className={cn('flex h-4 w-4 items-center justify-center rounded-[3px] border', filterOpts[k] ? 'border-[#222222] bg-[#222222] text-white' : 'border-[#b2b5be]')}>
                      {filterOpts[k] && CHECK_SVG}
                    </span>
                    <span>{lbl}</span>
                  </button>
                ))}

                <div className="my-1 h-px bg-[#ebebeb]" />
                <button type="button" onClick={() => setSecOpen((s) => ({ ...s, type: !s.type }))} className="flex h-[24px] w-full items-center justify-between px-3 text-[11px] uppercase tracking-wide text-[#808080] cursor-pointer">
                  <span>Show alerts by type</span>
                  {SECTION_CHEV(secOpen.type)}
                </button>
                {secOpen.type && ([
                  ['price', 'Price', `${alerts.length}/${alerts.length}`],
                  ['technicals', 'Technicals', '0/0'],
                  ['watchlist', 'Watchlist', '0/0'],
                ] as const).map(([k, lbl, cnt]) => (
                  <button key={k} type="button" onClick={() => setTypeOpts((p) => ({ ...p, [k]: !p[k] }))} className="flex h-[32px] w-full items-center justify-between px-3 text-[14px] hover:bg-[#f2f2f2] cursor-pointer">
                    <span className="flex items-center gap-2.5">
                      <span className={cn('flex h-4 w-4 items-center justify-center rounded-[3px] border', typeOpts[k] ? 'border-[#222222] bg-[#222222] text-white' : 'border-[#b2b5be]')}>
                        {typeOpts[k] && CHECK_SVG}
                      </span>
                      <span>{lbl}</span>
                    </span>
                    <span className="text-[12px] text-[#808080]">{cnt}</span>
                  </button>
                ))}

                <div className="my-1 h-px bg-[#ebebeb]" />
                <button type="button" onClick={() => setSecOpen((s) => ({ ...s, list: !s.list }))} className="flex h-[24px] w-full items-center justify-between px-3 text-[11px] uppercase tracking-wide text-[#808080] cursor-pointer">
                  <span>Customize list</span>
                  {SECTION_CHEV(secOpen.list)}
                </button>
                {secOpen.list && ([
                  ['name', 'Name'],
                  ['message', 'Message'],
                  ['source', 'Source icon'],
                  ['logo', 'Instrument logo'],
                  ['triggered', 'Last triggered'],
                ] as const).map(([k, lbl]) => (
                  <button key={k} type="button" onClick={() => setListOpts((p) => ({ ...p, [k]: !p[k] }))} className="flex h-[32px] w-full items-center gap-2.5 px-3 text-[14px] hover:bg-[#f2f2f2] cursor-pointer">
                    <span className={cn('flex h-4 w-4 items-center justify-center rounded-[3px] border', listOpts[k] ? 'border-[#222222] bg-[#222222] text-white' : 'border-[#b2b5be]')}>
                      {listOpts[k] && CHECK_SVG}
                    </span>
                    <span>{lbl}</span>
                  </button>
                ))}

                <div className="my-1 h-px bg-[#ebebeb]" />
                <button type="button" onClick={() => setMenu(null)} className="flex h-[32px] w-full items-center gap-2 px-2 text-[14px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0">
                    <path fillRule="evenodd" d="M18 14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                    <path fillRule="evenodd" d="M8.5 5h11l5 9-5 9h-11l-5-9 5-9Zm-3.86 9L9.1 6h9.82l4.45 8-4.45 8H9.1l-4.45-8Z" />
                  </svg>
                  <span>Alerts settings…</span>
                </button>
              </div>
            )}
          </div>
        )
      ) : (
        /* Log tab toolbar */
        <div className="relative flex h-[42px] items-center justify-end border-b border-[#ebebeb] px-1">
          <button
            type="button"
            disabled
            onMouseEnter={(e) => showBtnTip(e, 'Clear log')}
            onMouseLeave={hideBtnTip}
            className="flex h-[38px] w-[38px] items-center justify-center rounded-[6px] text-[#000000] opacity-40"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none">
              <path stroke="currentColor" d="M5.5 16.5c1 3 7 7 11 7 2-4 2-8.5 2-8.5s-1-3.5-2-4-4.5.5-4.5.5-3 3.5-6.5 5z" />
              <path stroke="currentColor" d="M15.5 11l3-6s.5-1 1.5-.5.5 1.5.5 1.5l-3 6M12 11.5l6.5 3.5M7.5 19c2-.5 4-2.5 4-2.5m0 5.5c2-1 3-3.5 3-3.5" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setMenu((m) => (m === 'logMore' ? null : 'logMore'))}
            onMouseEnter={(e) => showBtnTip(e, 'Options')}
            onMouseLeave={hideBtnTip}
            className={cn('flex h-[38px] w-[38px] items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer', menu === 'logMore' && 'bg-[#f2f2f2]')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none">
              <path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M7.5 13a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0zm9.5-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0zm9.5-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM19 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0z" />
            </svg>
          </button>
          {menu === 'logMore' && (
            <div className="absolute right-2 top-[44px] z-40 w-[256px] rounded-[8px] border border-[#ebebeb] bg-white py-[6px] shadow-[0_6px_20px_rgba(0,0,0,0.14)]">
              <button
                type="button"
                onClick={() => {
                  const csv = 'Symbol,Condition,Value,Message,Status\n' + alerts.map((a) => `${a.symbol},${a.condition},${a.value},"${a.message}",${a.active === false ? 'Stopped' : 'Active'}`).join('\n');
                  const blob = new Blob([csv], { type: 'text/csv' });
                  const el = document.createElement('a');
                  el.href = URL.createObjectURL(blob);
                  el.download = 'alerts-log.csv';
                  el.click();
                  setMenu(null);
                }}
                className="flex h-[34px] w-full items-center gap-2.5 px-3 text-[14px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
              >
                <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3v8.5m0 0-3-3m3 3 3-3M3.5 12.5V14a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-1.5" /></svg>
                <span>Download log as CSV</span>
              </button>
              <div className="my-1 h-px bg-[#ebebeb]" />
              <div className="flex h-[24px] items-center justify-between px-3 text-[11px] uppercase tracking-wide text-[#808080]"><span>Filter events</span>{SECTION_CHEV(true)}</div>
              {(['symbol', 'interval'] as const).map((k) => (
                <button key={k} type="button" onClick={() => setFilterOpts((p) => ({ ...p, [k]: !p[k] }))} className="flex h-[32px] w-full items-center gap-2.5 px-3 text-[14px] hover:bg-[#f2f2f2] cursor-pointer">
                  <span className={cn('flex h-4 w-4 items-center justify-center rounded-[3px] border', filterOpts[k] ? 'border-[#222222] bg-[#222222] text-white' : 'border-[#b2b5be]')}>{filterOpts[k] && CHECK_SVG}</span>
                  <span>{k === 'symbol' ? 'Current symbol' : 'Current time interval'}</span>
                </button>
              ))}
              <div className="my-1 h-px bg-[#ebebeb]" />
              <div className="flex h-[24px] items-center justify-between px-3 text-[11px] uppercase tracking-wide text-[#808080]"><span>Show events by type</span>{SECTION_CHEV(true)}</div>
              {(['price', 'technicals', 'watchlist'] as const).map((k) => (
                <button key={k} type="button" onClick={() => setTypeOpts((p) => ({ ...p, [k]: !p[k] }))} className="flex h-[32px] w-full items-center gap-2.5 px-3 text-[14px] hover:bg-[#f2f2f2] cursor-pointer">
                  <span className={cn('flex h-4 w-4 items-center justify-center rounded-[3px] border', typeOpts[k] ? 'border-[#222222] bg-[#222222] text-white' : 'border-[#b2b5be]')}>{typeOpts[k] && CHECK_SVG}</span>
                  <span>{k === 'price' ? 'Price' : k === 'technicals' ? 'Technicals' : 'Watchlist'}</span>
                </button>
              ))}
              <div className="my-1 h-px bg-[#ebebeb]" />
              <div className="flex h-[24px] items-center justify-between px-3 text-[11px] uppercase tracking-wide text-[#808080]"><span>Customize list</span>{SECTION_CHEV(true)}</div>
              {([['name', 'Name'], ['message', 'Message'], ['logo', 'Instrument logo'], ['webhook', 'Webhook status']] as const).map(([k, lbl]) => (
                <button key={k} type="button" onClick={() => setLogListOpts((p) => ({ ...p, [k]: !p[k] }))} className="flex h-[32px] w-full items-center gap-2.5 px-3 text-[14px] hover:bg-[#f2f2f2] cursor-pointer">
                  <span className={cn('flex h-4 w-4 items-center justify-center rounded-[3px] border', logListOpts[k] ? 'border-[#222222] bg-[#222222] text-white' : 'border-[#b2b5be]')}>{logListOpts[k] && CHECK_SVG}</span>
                  <span>{lbl}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Body */}
      {subTab === 'log' ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <svg width="120" height="120" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" className="mb-3 shrink-0">
            <path fillRule="evenodd" d="M64 79a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-4 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" fill="#131722" />
            <path d="M38 81a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM48 39a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM55 63a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" fill="#131722" />
            <path fillRule="evenodd" d="M51.9 20.06 59 22l-4 6v5.76L67 52h-4.9L75 71h-7.28l3.53 5.33a5.99 5.99 0 0 1 8.75-.8A6 6 0 0 1 89.66 82H93v13h4v10h10v4H16v-4h24V91H14l13.28-20H20l12.9-19H28l12-18.24V28l-4-6 7.1-1.94L47.5 14l4.4 6.06ZM82 80v2h2a2 2 0 1 0-2-2Zm-4 6h-7v9h7v-9Zm-3.3-4.47-.6-.93A2 2 0 1 1 78 80v2h-2a2 2 0 0 1-1.3-.47ZM82 86h7v9h-7v-9ZM32.09 71 21.46 87H67v-5h3.22l-7.3-11H45.65a6 6 0 0 1-11.32 0H32.1ZM67 91H55v14h7V95h5v-4Zm-23 0v14h7V91h-7Zm3.5-57.3 3.35 1.03L59.58 48h-4.92a6 6 0 0 0-11.32 0h-7.92l8.73-13.27 3.35-1.03ZM49 56a6 6 0 0 0 5.66-4h2.61l10.18 15h-21.8a6 6 0 0 0-11.3 0h-6.8l10.18-15h5.61A6 6 0 0 0 49 56Zm3.6-31.6L51 26.79v3.8l-3.5-1.07-3.5 1.07v-3.8l-1.6-2.4 3.1-.84 2-2.75 2 2.75 3.1.85ZM93 99v6h-8v-6h8Zm-12 0v6H66v-6h15ZM40 71a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11-21a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" fill="#131722" />
          </svg>
          <p className="max-w-[244px] text-[16px] font-normal leading-[24px] text-[#000000]">
            No alerts triggered yet! You will see a list here when they do.
          </p>
        </div>
      ) : visible.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <svg width="120" height="120" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" className="mb-3 shrink-0">
            <path d="M37.34 17 16 36.02 18.66 39 40 20 37.34 17ZM25 64a35 35 0 1 1 70 0h4a39 39 0 1 0-39 39v-4a35 35 0 0 1-35-35ZM104 36.02 82.66 17 80 19.99 101.34 39l2.66-2.98Z" fill="#131722" />
            <path d="M62 43v25H43v-4h15V43h4ZM84 107V91H68v-4h16V71h4v16h16v4H88v16h-4Z" fill="#131722" />
          </svg>
          <p className="max-w-[238px] text-[16px] font-normal leading-[24px] text-[#000000]">
            Alerts notify you instantly when your conditions are met. Create one to get started.
          </p>
          <button
            type="button"
            onClick={onCreateAlert}
            className="mt-5 flex h-[34px] items-center justify-center rounded-[8px] border border-[#222222] bg-[#222222] px-[11px] text-[14px] font-normal text-white hover:bg-[#333333] cursor-pointer"
          >
            Create alert
          </button>
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="border-b border-[#f0f3fa] px-3 py-2 text-[13px] text-[#707070]">
            {visible.length} alert{visible.length === 1 ? '' : 's'}
          </div>
          <div className="tv-thin-scroll flex-1 overflow-y-auto divide-y divide-[#f0f3fa]">
            {visible.map((a, idx) => {
              const isAct = a.active !== false;
              return (
                <div
                  key={`${a.symbol}-${a.createdAt ?? idx}`}
                  onMouseEnter={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setHoverTip({ y: r.top + r.height / 2, alert: a });
                  }}
                  onMouseLeave={() => setHoverTip(null)}
                  className="group flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-[#f2f2f2] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    {listOpts.message && (
                      <div className={cn('truncate text-[14px] font-medium leading-[18px]', isAct ? 'text-[#000000]' : 'text-[#707070]')}>
                        {a.message || `${a.symbol} ${a.operator || a.condition} ${a.value}`}
                      </div>
                    )}
                    <div className="mt-1 flex items-center gap-1.5 text-[12.5px]">
                      {listOpts.logo && <TvSymbolIcon symbol={a.symbol} size={16} />}
                      {listOpts.name && <span className={isAct ? 'text-[#000000]' : 'text-[#707070]'}>{a.symbol}</span>}
                      <span className="text-[#b2b5be]">•</span>
                      <span className={isAct ? 'text-[#089981]' : 'text-[#707070]'}>
                        {isAct ? 'Active' : 'Stopped manually'}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => toggleActive(a)}
                      onMouseEnter={(e) => { setHoverTip(null); showBtnTip(e, isAct ? 'Pause' : 'Restart'); }}
                      onMouseLeave={hideBtnTip}
                      className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[#000000] hover:bg-[#e5e7eb] cursor-pointer"
                    >
                      {isAct ? (
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="20" height="20"><path fill="currentColor" fillRule="evenodd" d="M13.5 24a9.5 9.5 0 1 0 0-19 9.5 9.5 0 0 0 0 19zm0 1a10.5 10.5 0 1 0 0-21 10.5 10.5 0 0 0 0 21zM11 10h1v9h-1v-9zm5 0h-1v9h1v-9z" /></svg>
                      ) : (
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="20" height="20"><path fill="currentColor" fillRule="evenodd" d="M23 14.5a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0zm1 0a10.5 10.5 0 1 1-21 0 10.5 10.5 0 0 1 21 0zM11.3 9.6l-.8-.6v11l.8-.6 6-4.5.53-.4-.53-.4-6-4.5zm4.87 4.9L11.5 18v-7l4.67 3.5z" /></svg>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('tv-open-alert-modal', { detail: { editAlert: a } }))}
                      onMouseEnter={(e) => { setHoverTip(null); showBtnTip(e, 'Edit'); }}
                      onMouseLeave={hideBtnTip}
                      className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[#000000] hover:bg-[#e5e7eb] cursor-pointer"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="20" height="20" fill="currentColor">
                        <path fillRule="evenodd" d="M18 14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                        <path fillRule="evenodd" d="M8.5 5h11l5 9-5 9h-11l-5-9 5-9Zm-3.86 9L9.1 6h9.82l4.45 8-4.45 8H9.1l-4.45-8Z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeAt(a)}
                      onMouseEnter={(e) => { setHoverTip(null); showBtnTip(e, 'Delete'); }}
                      onMouseLeave={hideBtnTip}
                      className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[#000000] hover:bg-[#e5e7eb] cursor-pointer"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="20" height="20"><path fill="currentColor" d="M18 7h5v1h-2.01l-1.33 14.64a1.5 1.5 0 0 1-1.5 1.36H9.84a1.5 1.5 0 0 1-1.49-1.36L7.01 8H5V7h5V6c0-1.1.9-2 2-2h4a2 2 0 0 1 2 2v1Zm-6-2a1 1 0 0 0-1 1v1h6V6a1 1 0 0 0-1-1h-4ZM8.02 8l1.32 14.54a.5.5 0 0 0 .5.46h8.33a.5.5 0 0 0 .5-.46L19.99 8H8.02Z" /></svg>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {hoverTip && (
            <div
              style={{ top: hoverTip.y, right: 356, transform: 'translateY(-50%)' }}
              className="pointer-events-none fixed z-[9999] w-[240px] rounded-[8px] bg-[#262626] px-3 py-2 text-[12.5px] leading-snug text-white shadow-[0_6px_18px_rgba(0,0,0,0.28)]"
            >
              <div>
                <span className="font-semibold">{hoverTip.alert.symbol}</span>{' '}
                <span className="text-[#f59e0b]">{hoverTip.alert.operator || hoverTip.alert.condition}</span>{' '}
                <span className="tabular-nums">{hoverTip.alert.value}</span>
              </div>
              <div className="mt-0.5">
                <span className="text-white/90">{hoverTip.alert.symbol}</span>
                <span className="mx-1 text-white/50">•</span>
                <span className={hoverTip.alert.active === false ? 'text-white/70' : 'text-[#089981]'}>
                  {hoverTip.alert.active === false ? 'Stopped' : 'Active'}
                </span>
              </div>
              <div className="mt-0.5 text-[11.5px] text-white/75 tabular-nums">
                Created: {fmtCreated(hoverTip.alert.createdAt)}
              </div>
              <span className="absolute -right-[5px] top-1/2 -translate-y-1/2 border-y-[6px] border-l-[6px] border-y-transparent border-l-[#262626]" />
            </div>
          )}
        </div>
      )}
      {btnTip && (
        <div
          style={{ left: btnTip.x, top: btnTip.y - 8, transform: 'translate(-50%, -100%)' }}
          className="pointer-events-none fixed z-[10000] whitespace-nowrap rounded-[6px] bg-[#262626] px-2.5 py-1 text-[12px] font-medium text-white shadow-[0_4px_12px_rgba(0,0,0,0.28)]"
        >
          {btnTip.text}
          <span className="absolute left-1/2 -bottom-[4px] -translate-x-1/2 border-x-[5px] border-t-[5px] border-x-transparent border-t-[#262626]" />
        </div>
      )}
    </aside>
  );
}
