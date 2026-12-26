'use client';

import React, { useEffect, useState } from 'react';
import type { Vela } from '@luxalgo/vela';

const REPLAY_SPEEDS = [
  { label: '10x', desc: '10 upd per 1 sec', ms: 100 },
  { label: '7x', desc: '7 upd per 1 sec', ms: 143 },
  { label: '5x', desc: '5 upd per 1 sec', ms: 200 },
  { label: '3x', desc: '3 upd per 1 sec', ms: 333 },
  { label: '1x', desc: '1 upd per 1 sec', ms: 1000 },
  { label: '0.5x', desc: '1 upd per 2 sec', ms: 2000 },
  { label: '0.3x', desc: '1 upd per 3 sec', ms: 3333 },
  { label: '0.2x', desc: '1 upd per 5 sec', ms: 5000 },
  { label: '0.1x', desc: '1 upd per 10 sec', ms: 10000 },
] as const;

const REPLAY_TF_OPTIONS = [
  { id: '1m', label: '1 minute' },
  { id: '3m', label: '3 minutes' },
  { id: '5m', label: '5 minutes' },
  { id: '10m', label: '10 minutes' },
  { id: '15m', label: '15 minutes' },
  { id: '30m', label: '30 minutes' },
  { id: '1h', label: '1 hour' },
  { id: 'same', label: 'Same as chart' },
] as const;

interface TvReplayBarProps {
  open: boolean;
  timeframeLabel: string;
  getChart: () => Vela | null;
  onClose: () => void;
}

export default function TvReplayBar({ open, timeframeLabel, getChart, onClose }: TvReplayBarProps) {
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(5); // default 0.5x
  const [openPop, setOpenPop] = useState<'timing' | 'speed' | 'tf' | 'date' | null>(null);
  const [replayTf, setReplayTf] = useState<string>('same');
  const [selectMode, setSelectMode] = useState(false);
  const [dateDraft, setDateDraft] = useState(() => new Date().toISOString().slice(0, 10));
  const [scissorX, setScissorX] = useState<number | null>(null);
  const [scissorDate, setScissorDate] = useState('');

  useEffect(() => {
    if (!open) {
      setPlaying(false);
      setOpenPop(null);
      setSelectMode(false);
      setScissorX(null);
    } else {
      setSelectMode(true);
    }
  }, [open]);

  // Close popovers on outside click
  useEffect(() => {
    if (!openPop) return;
    const onDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('[data-tv-replay-bar="1"]')) return;
      setOpenPop(null);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [openPop]);

  // Interactive blue vertical scissor line when "Select bar" is active
  useEffect(() => {
    if (!open || !selectMode) return;
    const resolveTimeAtX = (clientX: number): number | null => {
      const ch = getChart();
      if (!ch) return null;
      const plotEl =
        document.querySelector<HTMLElement>('.vela-cell[data-active="1"]') ??
        document.querySelector<HTMLElement>('.vela-ws-grid') ??
        document.querySelector<HTMLElement>('canvas');
      const rect = plotEl?.getBoundingClientRect();
      const plotLeft = rect?.left ?? 52;
      const plotW = Math.max(1, (rect?.width ?? window.innerWidth - 116) - 64);
      const ratio = Math.max(0, Math.min(1, (clientX - plotLeft) / plotW));
      const vr = ch.getVisibleRange?.();
      if (vr && vr.to > vr.from) {
        return Math.round(vr.from + (vr.to - vr.from) * ratio);
      }
      const b = ch.replay?.bounds;
      if (b) {
        return b.first + Math.floor((b.last - b.first) * ratio);
      }
      return null;
    };
    const onMove = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('[data-tv-replay-bar="1"]')) {
        setScissorX(null);
        return;
      }
      setScissorX(e.clientX);
      const ts = resolveTimeAtX(e.clientX);
      if (ts != null) {
        setScissorDate(
          new Date(ts).toLocaleString('en-GB', {
            weekday: 'short',
            day: '2-digit',
            month: 'short',
            year: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          }),
        );
      }
    };
    const onClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('[data-tv-replay-bar="1"]')) return;
      const ch = getChart();
      const from = resolveTimeAtX(e.clientX);
      if (ch && from != null) {
        e.preventDefault();
        e.stopPropagation();
        try {
          ch.replay.pause();
          void ch.replay.start({ from });
        } catch { /* ignore */ }
      }
      setPlaying(false);
      setSelectMode(false);
      setScissorX(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('click', onClick, true);
    };
  }, [open, selectMode, getChart]);

  if (!open) return null;

  const speed = REPLAY_SPEEDS[speedIdx] ?? REPLAY_SPEEDS[4];

  const jumpTo = (from: number) => {
    const ch = getChart();
    if (!ch) return;
    try {
      ch.replay.pause();
      setPlaying(false);
      setSelectMode(false);
      setScissorX(null);
      void ch.replay.start({ from });
    } catch { /* ignore */ }
  };

  const togglePlay = () => {
    const ch = getChart();
    if (!ch) return;
    try {
      if (playing) {
        ch.replay.pause();
        setPlaying(false);
      } else {
        ch.replay.play(speed.ms);
        setPlaying(true);
      }
    } catch {
      setPlaying(false);
    }
  };

  const handleStep = () => {
    const ch = getChart();
    if (!ch) return;
    try {
      ch.replay.pause();
      setPlaying(false);
      ch.replay.step();
    } catch { /* ignore */ }
  };

  const handleSpeedPick = (idx: number) => {
    setSpeedIdx(idx);
    setOpenPop(null);
    const ch = getChart();
    if (ch && playing) {
      try {
        ch.replay.pause();
        ch.replay.play(REPLAY_SPEEDS[idx].ms);
      } catch { /* ignore */ }
    }
  };

  const handleExit = () => {
    try {
      const ch = getChart();
      ch?.replay.pause();
      ch?.replay.stop();
    } catch { /* ignore */ }
    setPlaying(false);
    onClose();
  };

  const activeTfText = replayTf === 'same' ? timeframeLabel : replayTf;

  return (
    <>
      {/* Vertical blue scissor selector line + right-side future veil */}
      {selectMode && scissorX != null && (
        <div className="pointer-events-none fixed inset-0 z-[120]">
          <div
            style={{ left: `${scissorX}px` }}
            className="absolute inset-y-0 right-0 flex items-center justify-center bg-white/70"
          >
            <div className="flex items-center gap-3 text-[#131722]/10 select-none">
              <svg width="54" height="54" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="12" cy="12" r="10" />
                <path d="M13 8l-4 4 4 4v-8zm4 0l-4 4 4 4v-8z" fill="#ffffff" />
              </svg>
              <span className="text-[64px] font-semibold tracking-tight">Replay</span>
            </div>
          </div>
          <div className="absolute inset-y-0 w-[1.5px] bg-[#2962ff]" style={{ left: `${scissorX}px` }}>
            <div
              style={{ top: '48%' }}
              className="absolute -left-[10px] flex h-[22px] w-[22px] items-center justify-center rounded-full bg-white text-[#131722] shadow-sm"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="6" cy="6" r="3" />
                <circle cx="6" cy="18" r="3" />
                <path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12" />
              </svg>
            </div>
            {scissorDate && (
              <div className="absolute bottom-[36px] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[4px] bg-[#2962ff] px-2.5 py-0.5 text-[12px] font-medium text-white shadow">
                Re: {scissorDate}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating TradingView Replay Toolbar */}
      <div
        data-tv-replay-bar="1"
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
          textTransform: 'none',
          fontVariant: 'normal',
          fontVariantCaps: 'normal',
          fontFeatureSettings: '"smcp" 0, "c2sc" 0',
        }}
        className="pointer-events-auto fixed bottom-[44px] left-1/2 z-[130] flex h-[44px] -translate-x-1/2 items-center gap-0.5 rounded-[10px] border border-[#e0e3eb] bg-white px-2 shadow-[0_4px_20px_rgba(19,23,34,0.12)]"
      >
        {/* Select bar split button + REPLAY TIMING menu */}
        <div className="relative flex items-center">
          <button
            type="button"
            onClick={() => {
              setOpenPop(null);
              setSelectMode((s) => !s);
            }}
            className={`flex h-[32px] items-center gap-1.5 rounded-l-[6px] px-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
              selectMode ? 'bg-[#e8e8e8] text-[#131722]' : 'bg-[#f0f0f0] text-[#131722] hover:bg-[#e5e5e5]'
            }`}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 4v16M9 4v16M19 12H9m0 0 3.5-3.5M9 12l3.5 3.5" />
            </svg>
            <span>Select bar</span>
          </button>
          <button
            type="button"
            title="Replay timing"
            onClick={() => setOpenPop((p) => (p === 'timing' ? null : 'timing'))}
            className="flex h-[32px] w-[22px] items-center justify-center rounded-r-[6px] border-l border-white/60 bg-[#f0f0f0] text-[#5d606b] hover:bg-[#e5e5e5] cursor-pointer"
          >
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M2.5 4.5L6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          {openPop === 'timing' && (
            <div className="absolute bottom-[44px] left-0 min-w-[260px] overflow-hidden rounded-[10px] border border-[#e0e3eb] bg-white py-1.5 shadow-[0_6px_24px_rgba(19,23,34,0.14)]">
              <div className="px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-[#787b86]">
                Replay timing
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpenPop(null);
                  setSelectMode(true);
                }}
                className="flex w-full items-center gap-3 bg-[#1f1f1f] px-3.5 py-2 text-[14px] text-white cursor-pointer"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 4v16M9 4v16M19 12H9m0 0 3.5-3.5M9 12l3.5 3.5" />
                </svg>
                <span>Select bar</span>
              </button>
              <button
                type="button"
                onClick={() => setOpenPop('date')}
                className="flex w-full items-center gap-3 px-3.5 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M16 3v4M8 3v4M3 10h18M15 15h-6m0 0 2.5-2.5M9 15l2.5 2.5" />
                </svg>
                <span>Select date...</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenPop(null);
                  const b = getChart()?.replay?.bounds;
                  if (b) jumpTo(b.first);
                }}
                className="flex w-full items-center gap-3 px-3.5 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 20V5m0 0h11l-2 4 2 4H5M5 20h14" />
                </svg>
                <span>Select the first available date</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenPop(null);
                  const b = getChart()?.replay?.bounds;
                  if (b) jumpTo(b.first + Math.floor(Math.random() * (b.last - b.first)));
                }}
                className="flex w-full items-center gap-3 px-3.5 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="4" y="6" width="14" height="14" rx="2.5" />
                  <circle cx="8.5" cy="10.5" r="1" fill="currentColor" />
                  <circle cx="13.5" cy="15.5" r="1" fill="currentColor" />
                  <circle cx="11" cy="13" r="1" fill="currentColor" />
                  <path d="M18 3l.8 2.2L21 6l-2.2.8L18 9l-.8-2.2L15 6l2.2-.8L18 3z" />
                </svg>
                <span>Random bar</span>
              </button>
            </div>
          )}

          {openPop === 'date' && (
            <div className="absolute bottom-[44px] left-0 flex flex-col gap-2.5 rounded-[10px] border border-[#e0e3eb] bg-white p-3.5 shadow-[0_6px_24px_rgba(19,23,34,0.14)]">
              <div className="text-[13px] font-medium text-[#131722]">Select replay start date</div>
              <input
                type="date"
                value={dateDraft}
                onChange={(e) => setDateDraft(e.target.value)}
                className="rounded-[6px] border border-[#d1d4dc] px-2.5 py-1.5 text-[14px] text-[#131722] outline-none"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setOpenPop(null)} className="rounded-[6px] border border-[#e0e3eb] px-3 py-1 text-[13px] cursor-pointer">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ts = Date.parse(dateDraft);
                    setOpenPop(null);
                    if (Number.isFinite(ts)) jumpTo(ts);
                  }}
                  className="rounded-[6px] bg-[#1f1f1f] px-3 py-1 text-[13px] font-medium text-white cursor-pointer"
                >
                  Select
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="mx-1 h-5 w-px bg-[#e0e3eb]" />

        {/* Play / Pause */}
        <button
          type="button"
          title={playing ? 'Pause' : 'Play'}
          onClick={togglePlay}
          className="flex h-[32px] w-[32px] items-center justify-center rounded-[6px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          {playing ? (
            <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor">
              <rect x="3.5" y="2.5" width="3" height="11" rx="0.8" />
              <rect x="9.5" y="2.5" width="3" height="11" rx="0.8" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
              <path d="M4.5 3l8 5-8 5V3z" />
            </svg>
          )}
        </button>

        {/* Step forward */}
        <button
          type="button"
          title="Forward"
          onClick={handleStep}
          className="flex h-[32px] w-[32px] items-center justify-center rounded-[6px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
            <path d="M3.5 3l6.5 5-6.5 5V3z" />
            <path d="M12.5 3v10" strokeLinecap="round" />
          </svg>
        </button>

        {/* Speed dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenPop((p) => (p === 'speed' ? null : 'speed'))}
            className={`flex h-[32px] min-w-[46px] items-center justify-center rounded-[6px] px-2 text-[14px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer ${
              openPop === 'speed' ? 'bg-[#f0f0f0]' : ''
            }`}
          >
            {speed.label}
          </button>

          {openPop === 'speed' && (
            <div className="absolute bottom-[44px] left-0 min-w-[205px] overflow-hidden rounded-[10px] border border-[#e0e3eb] bg-white py-1.5 shadow-[0_6px_24px_rgba(19,23,34,0.14)]">
              <div className="px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-[#787b86]">
                Replay speed
              </div>
              {REPLAY_SPEEDS.map((sp, idx) => (
                <button
                  key={sp.label}
                  type="button"
                  onClick={() => handleSpeedPick(idx)}
                  className={`flex w-full items-center justify-between px-3.5 py-1.5 text-[14px] cursor-pointer ${
                    idx === speedIdx
                      ? 'bg-[#1f1f1f] text-white'
                      : 'text-[#131722] hover:bg-[#f0f3fa]'
                  }`}
                >
                  <span className="font-medium">{sp.label}</span>
                  <span className={idx === speedIdx ? 'text-white/90' : 'text-[#5d606b]'}>{sp.desc}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Replay Timeframe radio dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenPop((p) => (p === 'tf' ? null : 'tf'))}
            className={`flex h-[32px] items-center justify-center rounded-[6px] px-2 text-[14px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer ${
              openPop === 'tf' ? 'bg-[#f0f0f0]' : ''
            }`}
          >
            {activeTfText}
          </button>

          {openPop === 'tf' && (
            <div className="absolute bottom-[44px] left-0 min-w-[215px] overflow-hidden rounded-[12px] border border-[#e0e3eb] bg-white py-2 shadow-[0_6px_24px_rgba(19,23,34,0.14)]">
              {REPLAY_TF_OPTIONS.map((opt) => {
                const selected = replayTf === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setReplayTf(opt.id);
                      setOpenPop(null);
                    }}
                    className="flex w-full items-center gap-3 px-4 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                  >
                    <span
                      className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border ${
                        selected ? 'border-[#131722] bg-[#131722]' : 'border-[#9598a1] bg-white'
                      }`}
                    >
                      {selected && <span className="h-[6px] w-[6px] rounded-full bg-white" />}
                    </span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
              <div className="my-1.5 h-px bg-[#ebebeb]" />
              <div className="flex items-center justify-between px-4 py-1.5 text-[14px] text-[#131722]">
                <span>More info</span>
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#5d606b] text-[11px] font-medium text-[#5d606b]">?</span>
              </div>
            </div>
          )}
        </div>

        <div className="mx-1 h-5 w-px bg-[#e0e3eb]" />

        {/* Jump to real-time */}
        <button
          type="button"
          title="Jump to real-time chart"
          onClick={handleExit}
          className="flex h-[32px] w-[32px] items-center justify-center rounded-[6px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
            <path d="M2.5 3l6.5 5-6.5 5V3z" />
            <path d="M10.5 3v10M13 3v10" strokeLinecap="round" />
          </svg>
        </button>

        {/* Close Replay */}
        <button
          type="button"
          title="Close replay"
          onClick={handleExit}
          className="flex h-[32px] w-[32px] items-center justify-center rounded-[6px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </>
  );
}
