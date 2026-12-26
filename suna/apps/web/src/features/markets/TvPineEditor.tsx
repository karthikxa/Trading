'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Vela } from '@luxalgo/vela';

export interface SavedPineScript {
  id: string;
  name: string;
  code: string;
  updatedAt: number;
}

export const PINE_SCRIPTS_KEY = 'tv_my_scripts_v1';

const DEFAULT_CODE = `// This Pine Script® code is subject to the terms of the Mozilla Public License 2.0
// © Zed

//@version=6
indicator("My script")
plot(close)
`;

export function loadSavedScripts(): SavedPineScript[] {
  try {
    const raw = window.localStorage.getItem(PINE_SCRIPTS_KEY);
    return raw ? (JSON.parse(raw) as SavedPineScript[]) : [];
  } catch {
    return [];
  }
}

export function saveScripts(list: SavedPineScript[]): void {
  try {
    window.localStorage.setItem(PINE_SCRIPTS_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent('tv-scripts-updated', { detail: list }));
  } catch {
    // Ignore quota errors
  }
}

interface TvPineEditorProps {
  open: boolean;
  initialScript?: SavedPineScript | null;
  getChart: () => Vela | null;
  onClose: () => void;
}

function nowTime(): string {
  return new Date().toLocaleTimeString('en-US', { hour12: true, hour: 'numeric', minute: '2-digit', second: '2-digit' });
}

function highlightPine(code: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const BLUE = new Set(['indicator','strategy','study','library','plot','plotshape','plotcandle','hline','fill','if','else','for','while','and','or','not','var','varip','true','false','na','import','export','input','ta','math','str','color','syminfo','timeframe','barstate','request','runtime','timestamp','hour','minute']);
  const RED = new Set(['close','open','high','low','volume','hl2','hlc3','ohlc4','bar_index','time','time_close']);
  return code
    .split('\n')
    .map((line) => {
      const cIdx = line.indexOf('//');
      const codePart = cIdx >= 0 ? line.slice(0, cIdx) : line;
      const commentPart = cIdx >= 0 ? line.slice(cIdx) : '';
      const out = codePart.replace(/("[^"]*"|'[^']*'|\b\d+(?:\.\d+)?\b|\b[a-zA-Z_]\w*\b)/g, (tok) => {
        if (tok.startsWith('"') || tok.startsWith("'")) return `<span style="color:#1a8c45">${esc(tok)}</span>`;
        if (/^\d/.test(tok)) return `<span style="color:#f57c00">${esc(tok)}</span>`;
        if (BLUE.has(tok)) return `<span style="color:#2962ff">${esc(tok)}</span>`;
        if (RED.has(tok)) return `<span style="color:#d93025">${esc(tok)}</span>`;
        return esc(tok);
      });
      return (out + (commentPart ? `<span style="color:#8c8f99">${esc(commentPart)}</span>` : '')) || ' ';
    })
    .join('\n');
}

export default function TvPineEditor({ open, initialScript, getChart, onClose }: TvPineEditorProps) {
  const [scriptId, setScriptId] = useState<string | null>(null);
  const [name, setName] = useState('Untitled script');
  const [code, setCode] = useState(DEFAULT_CODE);
  const [savedList, setSavedList] = useState<SavedPineScript[]>([]);
  const [logs, setLogs] = useState<string[]>([]);
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [menuOpen, setMenuOpen] = useState<'script' | 'more' | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [profiler, setProfiler] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  const pushLog = (msg: string) => setLogs((prev) => [...prev.slice(-19), `${nowTime()} ${msg}`]);

  useEffect(() => {
    if (!open) return;
    setMinimized(false);
    setMenuOpen(null);
    setOffset({ x: 0, y: 0 });
    setSavedList(loadSavedScripts());
    const initCode = initialScript ? initialScript.code : DEFAULT_CODE;
    const initLines = initCode.split('\n');
    setCursor({ line: initLines.length, col: initLines[initLines.length - 1].length + 1 });
    if (initialScript) {
      setScriptId(initialScript.id);
      setName(initialScript.name);
      setCode(initialScript.code);
      setLogs([`${nowTime()} "${initialScript.name}" opened`]);
    } else {
      setScriptId(null);
      setName('Untitled script');
      setCode(DEFAULT_CODE);
      setLogs([`${nowTime()} "Untitled script" opened`]);
    }
  }, [open, initialScript]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('[data-pine-menu="1"]')) return;
      setMenuOpen(null);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  if (!open) return null;

  const handleSave = (forceName?: string) => {
    const finalName = (forceName ?? name).trim() || 'Untitled script';
    const id = scriptId ?? `script-${Date.now()}`;
    const entry: SavedPineScript = { id, name: finalName, code, updatedAt: Date.now() };
    const prev = loadSavedScripts();
    const next = [entry, ...prev.filter((s) => s.id !== id)];
    saveScripts(next);
    setSavedList(next);
    setScriptId(id);
    setName(finalName);
    pushLog(`"${finalName}" saved`);
  };

  const handleRun = async () => {
    const ch = getChart() as unknown as {
      runScript?: (src: string) => Promise<unknown> | unknown;
    } | null;
    handleSave();
    if (!ch?.runScript) {
      pushLog(`Saved "${name}". Chart is not ready yet.`);
      return;
    }
    pushLog(`Compiling "${name}"...`);
    try {
      await ch.runScript(code);
      pushLog(`Added "${name}" to chart`);
    } catch (err) {
      pushLog(`Compile error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleRename = () => {
    setMenuOpen(null);
    setRenameDraft(name);
    setRenameOpen(true);
  };

  const confirmRename = () => {
    const trimmed = renameDraft.trim();
    if (trimmed) handleSave(trimmed);
    setRenameOpen(false);
  };

  const handleCopy = () => {
    setMenuOpen(null);
    const copyName = `${name} copy`;
    const id = `script-${Date.now()}`;
    const entry: SavedPineScript = { id, name: copyName, code, updatedAt: Date.now() };
    const next = [entry, ...loadSavedScripts()];
    saveScripts(next);
    setSavedList(next);
    setScriptId(id);
    setName(copyName);
    pushLog(`Copied to "${copyName}"`);
  };

  const handleNew = () => {
    setMenuOpen(null);
    setScriptId(null);
    setName('Untitled script');
    setCode(DEFAULT_CODE);
    pushLog('"Untitled script" created');
  };

  const updateCursor = () => {
    const el = taRef.current;
    if (!el) return;
    const before = el.value.slice(0, el.selectionStart ?? 0);
    const lines = before.split('\n');
    setCursor({ line: lines.length, col: lines[lines.length - 1].length + 1 });
  };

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

  const lineCount = Math.max(code.split('\n').length, 7);

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
      style={{
        fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
        textTransform: 'none',
        fontVariant: 'normal',
        fontVariantCaps: 'normal',
        fontFeatureSettings: '"smcp" 0, "c2sc" 0',
        transform: `translate(${offset.x}px, ${offset.y}px)`,
      }}
      className={`pointer-events-auto fixed right-0 z-[200] flex w-[min(700px,48vw)] flex-col overflow-hidden border-l border-[#e0e3eb] bg-white ${minimized ? 'bottom-0 h-[44px] rounded-tl-[8px] border-t shadow-[-2px_0_12px_rgba(19,23,34,0.08)]' : 'top-0 bottom-0'}`}
    >
      {/* Header */}
      <div
        onPointerDown={startDrag}
        style={{ cursor: dragging ? 'grabbing' : 'grab' }}
        className="flex h-[48px] items-center justify-between border-b border-[#ebebeb] px-5 select-none"
      >
        <span className="text-[15px] font-medium text-[#131722]">Pine Editor</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            title={minimized ? 'Expand' : 'Minimize'}
            onClick={() => setMinimized((m) => !m)}
            className="flex h-8 w-8 items-center justify-center rounded-[6px] hover:bg-[#f0f3fa] text-[#131722] cursor-pointer"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
              <path d="M3 11.5h10" strokeLinecap="round" />
            </svg>
          </button>
          <button
            type="button"
            title="Close"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-[6px] hover:bg-[#f0f3fa] text-[#131722] cursor-pointer"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4">
              <path d="M4 4l10 10M14 4L4 14" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>

      {!minimized && (
        <>
          {/* Toolbar */}
          <div className="relative flex h-[56px] items-center justify-between border-b border-[#ebebeb] px-5">
            <div className="flex items-center gap-2.5" data-pine-menu="1">
              <button
                type="button"
                onClick={() => setMenuOpen((m) => (m === 'script' ? null : 'script'))}
                className={`flex h-[38px] items-center gap-2.5 rounded-[8px] px-2.5 text-[20px] font-semibold tracking-[-0.01em] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer ${menuOpen === 'script' ? 'bg-[#f0f0f0]' : ''}`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M3 13c2.5-4.5 5.5-4.5 9 0s6.5 4.5 9 0" strokeLinecap="round" />
                </svg>
                <span className="max-w-[220px] truncate">{name}</span>
                <svg width="14" height="14" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" className={menuOpen === 'script' ? 'rotate-180 transition-transform' : 'transition-transform'}>
                  <path d="M2.5 4.5L6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>

              <button
                type="button"
                title="Add to chart"
                onClick={() => void handleRun()}
                className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] border border-[#e0e3eb] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
                  <path d="M4.5 3l8 5-8 5V3z" />
                </svg>
              </button>

              <button
                type="button"
                title="Save script (Ctrl+S)"
                onClick={() => handleSave()}
                className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#2962ff] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17.5 19H9a5 5 0 0 1-.8-9.93A6 6 0 0 1 19.7 11 4 4 0 0 1 17.5 19Z" />
                  <path d="M12 17v-6m0 0-2.5 2.5M12 11l2.5 2.5" />
                </svg>
              </button>

              {menuOpen === 'script' && (
                <div className="absolute left-4 top-[46px] z-30 min-w-[330px] rounded-[12px] border border-[#e0e3eb] bg-white py-2 shadow-[0_6px_28px_rgba(19,23,34,0.14)]">
                  <button type="button" onClick={() => { setMenuOpen(null); handleSave(); }} className="flex w-full items-center gap-3 px-4 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                      <path d="M17.5 19H9a5 5 0 0 1-.8-9.93A6 6 0 0 1 19.7 11 4 4 0 0 1 17.5 19Z" />
                      <path d="M12 17v-6m0 0-2.5 2.5M12 11l2.5 2.5" />
                    </svg>
                    <span>Save script</span>
                    <span className="ml-auto text-[12px] text-[#9598a1]">Ctrl + S</span>
                  </button>
                  <button type="button" onClick={handleCopy} className="flex w-full items-center gap-3 px-4 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="shrink-0">
                      <rect x="9" y="9" width="11" height="11" rx="2" />
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" strokeLinecap="round" />
                    </svg>
                    <span>Make a copy...</span>
                  </button>
                  <button type="button" onClick={handleRename} className="flex w-full items-center gap-3 px-4 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                      <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                    </svg>
                    <span>Rename...</span>
                  </button>
                  <div className="flex w-full items-center gap-3 px-4 py-2 text-[14px] text-[#9598a1] cursor-default">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                      <path d="M3 3v5h5M12 7v5l3 2" />
                    </svg>
                    <span>Version history...</span>
                  </div>
                  <button type="button" onClick={() => setMenuOpen(null)} className="flex w-full items-center gap-3 px-4 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                      <rect x="4" y="4" width="16" height="16" rx="2" />
                      <path d="M12 8v7m0 0-3-3m3 3 3-3M7 18h10" />
                    </svg>
                    <span>Move script to bottom</span>
                  </button>
                  <div className="my-1.5 h-px bg-[#ebebeb]" />
                  <button type="button" onClick={handleNew} className="flex w-full items-center gap-3 px-4 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="shrink-0">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                    <span>Create new</span>
                    <span className="ml-auto text-[#787b86]">›</span>
                  </button>
                  {savedList.length > 0 && (
                    <>
                      <div className="my-1.5 h-px bg-[#ebebeb]" />
                      <div className="px-4 py-1.5 text-[11px] font-medium uppercase tracking-wider text-[#787b86]">Recently used</div>
                      {savedList.slice(0, 5).map((sc) => (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => {
                            setScriptId(sc.id);
                            setName(sc.name);
                            setCode(sc.code);
                            setMenuOpen(null);
                            pushLog(`"${sc.name}" opened`);
                          }}
                          className="flex w-full items-center truncate px-4 py-2 text-left text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                        >
                          {sc.name}
                        </button>
                      ))}
                    </>
                  )}
                  <div className="my-1.5 h-px bg-[#ebebeb]" />
                  <button type="button" onClick={() => setMenuOpen(null)} className="flex w-full items-center gap-3 px-4 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
                    </svg>
                    <span>Open script...</span>
                    <span className="ml-auto text-[12px] text-[#9598a1]">Ctrl + O</span>
                  </button>
                </div>
              )}
            </div>

            <div className="relative flex items-center gap-2" data-pine-menu="1">
              <button
                type="button"
                onClick={() => {
                  handleSave();
                  pushLog(`"${name}" published locally to My scripts`);
                }}
                className="flex h-[36px] items-center gap-2 rounded-[8px] border border-[#e0e3eb] px-4 text-[15px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
                  <path d="M12 3l9 16H3L12 3z" />
                  <path d="M12 10.5v5.5M9.25 13.25h5.5" strokeLinecap="round" />
                </svg>
                <span>Publish script</span>
              </button>

              <button
                type="button"
                onClick={() => setMenuOpen((m) => (m === 'more' ? null : 'more'))}
                className={`relative flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer ${menuOpen === 'more' ? 'bg-[#e8e8e8]' : ''}`}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="6" cy="12" r="1.7" />
                  <circle cx="12" cy="12" r="1.7" />
                  <circle cx="18" cy="12" r="1.7" />
                </svg>
                <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#f23645]" />
              </button>

              {menuOpen === 'more' && (
                <div className="absolute right-0 top-[40px] z-30 min-w-[230px] rounded-[10px] border border-[#e0e3eb] bg-white py-1.5 shadow-[0_6px_24px_rgba(19,23,34,0.14)]">
                  <button type="button" onClick={() => setMenuOpen(null)} className="flex w-full items-center gap-2.5 px-3.5 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                    <svg width="16" height="16" viewBox="0 0 28 28" fill="currentColor" className="shrink-0">
                      <path fillRule="evenodd" d="M18 14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                      <path fillRule="evenodd" d="M8.5 5h11l5 9-5 9h-11l-5-9 5-9Zm-3.86 9L9.1 6h9.82l4.45 8-4.45 8H9.1l-4.45-8Z" />
                    </svg>
                    <span>Editor settings...</span>
                  </button>
                  <div className="my-1 h-px bg-[#ebebeb]" />
                  <div className="px-3.5 py-1 text-[11px] font-medium uppercase tracking-wider text-[#787b86]">Open editor</div>
                  <button type="button" onClick={() => setMenuOpen(null)} className="flex w-full items-center gap-2.5 px-3.5 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                      <path d="M11 19H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4" />
                      <path d="M3 9h18M17 14v6m-3-3h6" />
                    </svg>
                    <span>New window</span>
                  </button>
                  <button type="button" onClick={() => setMenuOpen(null)} className="flex w-full items-center gap-2.5 px-3.5 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                      <path d="M14 4h6v6m0-6-9 9" />
                      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
                    </svg>
                    <span>New tab</span>
                  </button>
                  <div className="my-1 h-px bg-[#ebebeb]" />
                  <div className="px-3.5 py-1 text-[11px] font-medium uppercase tracking-wider text-[#787b86]">Developer tools</div>
                  <button
                    type="button"
                    onClick={() => setProfiler((p) => !p)}
                    className="flex w-full items-center justify-between px-3.5 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <span>Profiler mode</span>
                      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#b2b5be]/60 text-[10px] font-bold text-white">?</span>
                    </span>
                    <span className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${profiler ? 'bg-[#2962ff]' : 'bg-[#b2b5be]'}`}>
                      <span className={`h-4 w-4 rounded-full bg-white transition-transform ${profiler ? 'translate-x-4' : ''}`} />
                    </span>
                  </button>
                  <button type="button" onClick={() => { setMenuOpen(null); pushLog('Pine logs ready'); }} className="flex w-full items-center gap-1.5 px-3.5 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                    <span>Pine logs</span>
                    <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#b2b5be]/60 text-[10px] font-bold text-white">?</span>
                  </button>
                  <button type="button" onClick={() => { setMenuOpen(null); pushLog('Command Palette (coming soon)'); }} className="flex w-full items-center gap-1.5 px-3.5 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                    <span>Command Palette</span>
                    <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#b2b5be]/60 text-[10px] font-bold text-white">?</span>
                  </button>
                  <div className="my-1 h-px bg-[#ebebeb]" />
                  <div className="flex items-center gap-2 px-3.5 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                    <span>Release notes</span>
                    <span className="h-1.5 w-1.5 rounded-full bg-[#f23645]" />
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                    <span>Help</span>
                    <span className="text-[#787b86]">›</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Code Editor with live Pine syntax highlighting (full height, single scrollbar) */}
          <div className="flex flex-1 min-h-0 bg-white font-mono text-[13px] leading-[21px]">
            <div className="w-[46px] shrink-0 select-none bg-white py-3 pr-2.5 text-right text-[#9598a1]">
              {Array.from({ length: lineCount }, (_, i) => (
                <div key={i + 1}>{i + 1}</div>
              ))}
            </div>
            <div className="relative flex-1 min-w-0 overflow-auto bg-white">
              {/* Active cursor line highlight band (TradingView style) */}
              <div
                aria-hidden="true"
                style={{ top: `${12 + (cursor.line - 1) * 21}px` }}
                className="pointer-events-none absolute left-0 right-0 h-[21px] bg-[#2962ff]/[0.10]"
              />
              <pre
                aria-hidden="true"
                className="pointer-events-none relative m-0 min-h-full whitespace-pre py-3 pr-4 font-mono text-[13px] leading-[21px] text-[#131722]"
                dangerouslySetInnerHTML={{ __html: highlightPine(code) + '\n' }}
              />
              <textarea
                ref={taRef}
                value={code}
                spellCheck={false}
                wrap="off"
                onChange={(e) => {
                  setCode(e.target.value);
                  updateCursor();
                }}
                onClick={updateCursor}
                onKeyUp={updateCursor}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                    e.preventDefault();
                    handleSave();
                  }
                }}
                className="absolute inset-0 h-full w-full resize-none overflow-hidden whitespace-pre bg-transparent py-3 pr-4 font-mono text-[13px] leading-[21px] text-transparent caret-[#131722] outline-none selection:bg-[#2962ff]/20"
              />
            </div>
            {/* Right-side TradingView code minimap */}
            <div aria-hidden="true" className="w-[46px] shrink-0 select-none border-l border-[#f0f3fa] bg-white px-1.5 py-3 overflow-hidden">
              <div className="space-y-[3px]">
                {code.split('\n').slice(0, 40).map((ln, idx) => (
                  <div
                    key={idx}
                    style={{ width: `${Math.min(100, Math.max(ln.trim() ? 18 : 0, ln.length * 1.8))}%` }}
                    className={`h-[2px] rounded-full ${
                      ln.trim().startsWith('//')
                        ? 'bg-[#b2b5be]/60'
                        : /\b(indicator|strategy|plot)\b/.test(ln)
                          ? 'bg-[#2962ff]/60'
                          : 'bg-[#787b86]/45'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Console Log */}
          <div className="max-h-[72px] overflow-y-auto border-t border-[#ebebeb] bg-[#fafafa] px-4 py-1.5 font-mono text-[12px] text-[#787b86]">
            {logs.map((l, idx) => (
              <div key={idx}>{l}</div>
            ))}
          </div>

          {/* Footer status bar */}
          <div className="flex h-[30px] items-center justify-between border-t border-[#ebebeb] bg-white px-4 text-[12px] text-[#5d606b]">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-[#f0f3fa] font-mono text-[11px]">&gt;_</span>
            <div className="flex items-center gap-4">
              <span>Line {cursor.line}, Col {cursor.col}</span>
              <span>Pine Script® v6</span>
            </div>
          </div>
        </>
      )}

      {/* TradingView-style Rename script dialog */}
      {renameOpen && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[220] flex items-center justify-center bg-black/25"
        >
          <div className="w-[420px] max-w-[90vw] rounded-[14px] bg-white p-6 shadow-[0_12px_40px_rgba(19,23,34,0.18)]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[20px] font-semibold text-[#131722]">Rename script</h3>
              <button
                type="button"
                onClick={() => setRenameOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M4 4l10 10M14 4L4 14" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <label className="mb-1.5 block text-[13px] text-[#787b86]">New script name</label>
            <input
              autoFocus
              type="text"
              value={renameDraft}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setRenameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') confirmRename();
                if (e.key === 'Escape') setRenameOpen(false);
              }}
              className="w-full rounded-[8px] border-2 border-[#2962ff] px-3 py-2 text-[15px] text-[#131722] outline-none"
            />
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRenameOpen(false)}
                className="rounded-[8px] border border-[#e0e3eb] px-4 py-2 text-[14px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmRename}
                className="rounded-[8px] bg-[#1f1f1f] px-4 py-2 text-[14px] font-medium text-white hover:bg-[#000000] cursor-pointer"
              >
                Rename
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
