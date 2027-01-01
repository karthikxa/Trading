'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Vela } from '@luxalgo/vela';

export interface PineLogEntry {
  time: string;
  level: 'info' | 'warn' | 'error';
  text: string;
}

const LOGS_KEY_PREFIX = 'tv_pine_logs_v1_';

function loadScriptLogs(id: string | null): PineLogEntry[] {
  if (!id) return [];
  try {
    const raw = window.localStorage.getItem(LOGS_KEY_PREFIX + id);
    return raw ? (JSON.parse(raw) as PineLogEntry[]) : [];
  } catch {
    return [];
  }
}

function saveScriptLogs(id: string | null, entries: PineLogEntry[]): void {
  if (!id) return;
  try {
    window.localStorage.setItem(LOGS_KEY_PREFIX + id, JSON.stringify(entries.slice(-80)));
  } catch {
    // ignore quota errors
  }
}

export interface SavedPineScript {
  id: string;
  name: string;
  code: string;
  updatedAt: number;
  active?: boolean;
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
    void fetch('/api/charts/supabase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId: 'trading', scripts: list }),
    }).catch(() => {});
  } catch {
    // Ignore quota errors
  }
}

export async function syncScriptsFromDb(): Promise<SavedPineScript[]> {
  const local = loadSavedScripts();
  try {
    const res = await fetch('/api/charts/supabase?projectId=trading', { cache: 'no-store' });
    if (!res.ok) return local;
    const data = (await res.json()) as { ok?: boolean; scripts?: SavedPineScript[] };
    if (!data?.ok || !Array.isArray(data.scripts)) return local;
    // Merge by id keeping newest updatedAt
    const byId = new Map<string, SavedPineScript>();
    for (const s of data.scripts) byId.set(s.id, s);
    for (const s of local) {
      const prev = byId.get(s.id);
      if (!prev || s.updatedAt > prev.updatedAt) byId.set(s.id, s);
    }
    const merged = [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
    window.localStorage.setItem(PINE_SCRIPTS_KEY, JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent('tv-scripts-updated', { detail: merged }));
    return merged;
  } catch {
    return local;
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
  const KEYWORDS = new Set(['if', 'else', 'for', 'while', 'switch', 'and', 'or', 'not', 'var', 'varip', 'import', 'export', 'return', 'to', 'by', 'in']);
  const TYPES = new Set(['bool', 'float', 'int', 'string', 'color', 'label', 'line', 'box', 'table', 'array']);
  const BUILTINS = new Set(['close', 'open', 'high', 'low', 'volume', 'hl2', 'hlc3', 'ohlc4', 'bar_index', 'time', 'time_close', 'true', 'false', 'na', 'strategy', 'barstate', 'syminfo', 'timeframe']);
  const FUNCS = new Set(['indicator', 'study', 'library', 'plot', 'plotshape', 'plotcandle', 'hline', 'fill', 'input', 'ta', 'math', 'str', 'request', 'runtime', 'timestamp', 'nz', 'fixnan']);
  return code
    .split('\n')
    .map((line) => {
      if (/^\s*\/\/@version\s*=\s*\d+/.test(line)) {
        return `<span style="color:#787b86;text-decoration:wavy underline #f59e0b;text-underline-offset:3px">${esc(line)}</span>`;
      }
      const cIdx = line.indexOf('//');
      const codePart = cIdx >= 0 ? line.slice(0, cIdx) : line;
      const commentPart = cIdx >= 0 ? line.slice(cIdx) : '';
      const out = codePart.replace(/("[^"]*"|'[^']*'|\b\d+(?:\.\d+)?\b|\b[a-zA-Z_]\w*(?:\.[a-zA-Z_]\w*)?\b)/g, (tok) => {
        if (tok.startsWith('"') || tok.startsWith("'")) return `<span style="color:#2e7d32">${esc(tok)}</span>`;
        if (/^\d/.test(tok)) return `<span style="color:#e65100">${esc(tok)}</span>`;
        if (TYPES.has(tok)) return `<span style="color:#00796b;font-weight:600">${esc(tok)}</span>`;
        if (tok.includes('.')) {
          const ns = tok.split('.')[0];
          if (FUNCS.has(ns)) return `<span style="color:#1976d2">${esc(tok)}</span>`;
          if (BUILTINS.has(ns)) return `<span style="color:#d93025">${esc(tok)}</span>`;
        }
        if (KEYWORDS.has(tok)) return `<span style="color:#1976d2;font-weight:500">${esc(tok)}</span>`;
        if (BUILTINS.has(tok)) return `<span style="color:#d93025">${esc(tok)}</span>`;
        if (FUNCS.has(tok)) return `<span style="color:#1976d2">${esc(tok)}</span>`;
        return esc(tok);
      });
      return (out + (commentPart ? `<span style="color:#787b86">${esc(commentPart)}</span>` : '')) || ' ';
    })
    .join('\n');
}

export default function TvPineEditor({ open, initialScript, getChart, onClose }: TvPineEditorProps) {
  const [scriptId, setScriptId] = useState<string | null>(null);
  const [name, setName] = useState('Untitled script');
  const [code, setCode] = useState(DEFAULT_CODE);
  const [savedList, setSavedList] = useState<SavedPineScript[]>([]);
  const [logs, setLogs] = useState<PineLogEntry[]>([]);
  const [consoleOpen, setConsoleOpen] = useState(true);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const consoleEndRef = useRef<HTMLDivElement | null>(null);
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [selRange, setSelRange] = useState<{ startLine: number; endLine: number } | null>(null);
  const [menuOpen, setMenuOpen] = useState<'script' | 'more' | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [profiler, setProfiler] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [dockPos, setDockPos] = useState<'bottom' | 'right'>('bottom');
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  const pushLog = (text: string, level: PineLogEntry['level'] = 'info', forceId?: string | null) => {
    const entry: PineLogEntry = { time: nowTime(), level, text };
    setLogs((prev) => {
      const next = [...prev.slice(-79), entry];
      saveScriptLogs(forceId ?? scriptId, next);
      return next;
    });
  };

  useEffect(() => {
    setDirty(false);
  }, [scriptId, open]);

  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent('tv-pine-editor-open', { detail: { open: !minimized && dockPos === 'right', width: dockPos === 'right' ? 640 : 0 } }));
    return () => {
      window.dispatchEvent(new CustomEvent('tv-pine-editor-open', { detail: { open: false, width: 0 } }));
    };
  }, [open, minimized, dockPos]);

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
      setLastSavedAt(initialScript.updatedAt || null);
      const prevLogs = loadScriptLogs(initialScript.id);
      const opened: PineLogEntry = { time: nowTime(), level: 'info', text: `"${initialScript.name}" opened` };
      const merged = [...prevLogs.slice(-79), opened];
      setLogs(merged);
      saveScriptLogs(initialScript.id, merged);
    } else {
      setScriptId(null);
      setName('Untitled script');
      setCode(DEFAULT_CODE);
      setLastSavedAt(null);
      setLogs([{ time: nowTime(), level: 'info', text: '"Untitled script" opened' }]);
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

  // Auto-save edits/renames after 600ms so scripts never disappear on refresh
  useEffect(() => {
    if (!open || !dirty) return;
    const t = window.setTimeout(() => {
      const m = code.match(/^\s*(?:indicator|strategy|study)\s*\(\s*(?:title\s*=\s*)?["']([^"']+)["']/m);
      const autoName = (name.trim() === 'Untitled script' || !name.trim()) ? m?.[1]?.trim() : null;
      const finalName = (autoName ?? name).trim() || 'Untitled script';
      const id = scriptId ?? `script-${Date.now()}`;
      const now = Date.now();
      const prev = loadSavedScripts();
      const existing = prev.find((s) => s.id === id);
      const entry: SavedPineScript = { id, name: finalName, code, updatedAt: now, active: existing?.active ?? true };
      const next = [entry, ...prev.filter((s) => s.id !== id)];
      saveScripts(next);
      setSavedList(next);
      setScriptId(id);
      setName(finalName);
      setLastSavedAt(now);
      setDirty(false);
    }, 600);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dirty, code, name, scriptId]);

  if (!open) return null;

  const detectTitleFromCode = (src: string): string | null => {
    const m = src.match(/^\s*(?:indicator|strategy|study)\s*\(\s*(?:title\s*=\s*)?["']([^"']+)["']/m);
    return m?.[1]?.trim() || null;
  };

  const handleSave = (forceName?: string) => {
    const autoName = !forceName && (name.trim() === 'Untitled script' || !name.trim()) ? detectTitleFromCode(code) : null;
    const finalName = (forceName ?? autoName ?? name).trim() || 'Untitled script';
    const id = scriptId ?? `script-${Date.now()}`;
    const now = Date.now();
    const prev = loadSavedScripts();
    const existing = prev.find((s) => s.id === id);
    const entry: SavedPineScript = { id, name: finalName, code, updatedAt: now, active: existing?.active ?? true };
    const next = [entry, ...prev.filter((s) => s.id !== id)];
    saveScripts(next);
    setSavedList(next);
    setScriptId(id);
    setName(finalName);
    setLastSavedAt(now);
    setDirty(false);
    pushLog('Compiling...', 'info', id);
    if (!/^\s*\/\/@version\s*=\s*\d+/m.test(code)) {
      pushLog("The Pine version of this script is unspecified, so it will compile as Pine v1. To use another version of Pine, add '//@version={versionNumber}' to the top of the script. E.g., '//@version=5' for Pine v5.", 'warn', id);
    }
    pushLog(`"${finalName}" saved.`, 'info', id);
  };

  const handleRun = async () => {
    const ch = getChart() as unknown as {
      runScript?: (src: string) => Promise<unknown> | unknown;
    } | null;
    const autoName = name.trim() === 'Untitled script' || !name.trim() ? detectTitleFromCode(code) : null;
    const finalName = (autoName ?? name).trim() || 'Untitled script';
    const id = scriptId ?? `script-${Date.now()}`;
    const now = Date.now();
    const entry: SavedPineScript = { id, name: finalName, code, updatedAt: now, active: true };
    const next = [entry, ...loadSavedScripts().filter((s) => s.id !== id)];
    saveScripts(next);
    setSavedList(next);
    setScriptId(id);
    setName(finalName);
    setLastSavedAt(now);
    setDirty(false);
    setConsoleOpen(true);
    pushLog('Compiling...', 'info', id);
    if (!/^\s*\/\/@version\s*=\s*\d+/m.test(code)) {
      pushLog("The Pine version of this script is unspecified, so it will compile as Pine v1. To use another version of Pine, add '//@version={versionNumber}' to the top of the script. E.g., '//@version=5' for Pine v5.", 'warn', id);
    }
    if (!ch?.runScript) {
      pushLog('Chart engine is not ready yet.', 'error', id);
      return;
    }
    try {
      await ch.runScript(code);
      pushLog('Compiled.', 'info', id);
      pushLog('Added to chart.', 'info', id);
    } catch (err) {
      pushLog(err instanceof Error ? err.message : String(err), 'error', id);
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
    const s = el.selectionStart ?? 0;
    const e = el.selectionEnd ?? s;
    const before = el.value.slice(0, s);
    const lines = before.split('\n');
    setCursor({ line: lines.length, col: lines[lines.length - 1].length + 1 });
    if (e > s) {
      const endLine = el.value.slice(0, e).split('\n').length;
      setSelRange({ startLine: lines.length, endLine });
    } else {
      setSelRange(null);
    }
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
        fontFamily: '"Trebuchet MS", Arial, sans-serif',
        textTransform: 'none',
        fontVariant: 'normal',
        fontVariantCaps: 'normal',
        fontFeatureSettings: '"smcp" 0, "c2sc" 0',
      }}
      className={
        dockPos === 'bottom'
          ? `pointer-events-auto fixed bottom-0 left-[52px] right-[48px] z-[200] flex flex-col overflow-hidden border-t border-l border-r border-[#e0e3eb] bg-white shadow-[0_-4px_16px_rgba(19,23,34,0.08)] rounded-t-[8px] ${
              minimized ? 'h-[44px]' : maximized ? 'top-[46px]' : 'h-[min(520px,54vh)]'
            }`
          : `pointer-events-auto fixed right-0 z-[200] flex w-[min(700px,48vw)] flex-col overflow-hidden border-l border-[#e0e3eb] bg-white ${
              minimized ? 'bottom-0 h-[44px] rounded-tl-[8px] border-t shadow-[-2px_0_12px_rgba(19,23,34,0.08)]' : 'top-0 bottom-0'
            }`
      }
    >
      {/* Header (docked, non-draggable) */}
      <div className="flex h-[44px] shrink-0 items-center justify-between border-b border-[#ebebeb] px-4 select-none">
        <div className="flex items-center gap-1.5">
          <span className="inline-flex h-[32px] items-center gap-1.5 rounded-[6px] bg-[#f2f2f2] px-2.5 text-[14px] font-medium text-[#131722]">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M3 13c2.5-4.5 5.5-4.5 9 0s6.5 4.5 9 0" strokeLinecap="round" />
            </svg>
            <span>Script</span>
          </span>
          <span className="max-w-[240px] truncate px-1 text-[13px] text-[#787b86]">{name}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title={minimized ? 'Expand' : 'Minimize'}
            onClick={() => {
              setMinimized((m) => !m);
              if (minimized) setMaximized(false);
            }}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] hover:bg-[#f0f3fa] text-[#131722] cursor-pointer"
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
              <path d="M3 11.5h10" strokeLinecap="round" />
            </svg>
          </button>
          {dockPos === 'bottom' && (
            <button
              type="button"
              title={maximized ? 'Restore panel' : 'Maximize panel'}
              onClick={() => {
                setMaximized((v) => !v);
                setMinimized(false);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-[6px] hover:bg-[#f0f3fa] text-[#131722] cursor-pointer"
            >
              <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
                <path fill="currentColor" d="M4.5 12A1.5 1.5 0 0 1 3 10.5V9H2v1.5A2.5 2.5 0 0 0 4.5 13h6a2.5 2.5 0 0 0 2.5-2.5V9h-1v1.5c0 .83-.67 1.5-1.5 1.5h-6z" />
                <path fill="currentColor" d="M4.5 3C3.67 3 3 3.67 3 4.5V6H2V4.5A2.5 2.5 0 0 1 4.5 2h6A2.5 2.5 0 0 1 13 4.5V6h-1V4.5c0-.83-.67-1.5-1.5-1.5h-6z" />
              </svg>
            </button>
          )}
          <button
            type="button"
            title="Close"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] hover:bg-[#f0f3fa] text-[#131722] cursor-pointer"
          >
            <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4">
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
                title="Update on chart"
                onClick={() => void handleRun()}
                className={`flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[8px] border border-[#e0e3eb] cursor-pointer ${dirty ? 'text-[#131722] hover:bg-[#f0f3fa]' : 'text-[#b2b5be] hover:bg-[#f5f5f5]'}`}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12a9 9 0 0 1-15.5 6.3L3 16" />
                  <path d="M3 12a9 9 0 0 1 15.5-6.3L21 8" />
                  <path d="M3 20v-4h4" />
                  <path d="M21 4v4h-4" />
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
                  <button
                    type="button"
                    onClick={() => {
                      setDockPos((p) => (p === 'bottom' ? 'right' : 'bottom'));
                      setMaximized(false);
                      setMenuOpen(null);
                    }}
                    className="flex w-full items-center gap-3 px-4 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                      <rect x="4" y="4" width="16" height="16" rx="2" />
                      <path d="M12 8v7m0 0-3-3m3 3 3-3M7 18h10" />
                    </svg>
                    <span>{dockPos === 'bottom' ? 'Move script to right' : 'Move script to bottom'}</span>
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

            <div className="relative flex shrink-0 items-center gap-2" data-pine-menu="1">
              <button
                type="button"
                title="Add to chart"
                onClick={() => void handleRun()}
                className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] border border-[#e0e3eb] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
                  <path d="M12 3l9 16H3L12 3z" />
                  <path d="M12 10.5v5.5M9.25 13.25h5.5" strokeLinecap="round" />
                </svg>
              </button>

              <button
                type="button"
                title="More"
                onClick={() => setMenuOpen((m) => (m === 'more' ? null : 'more'))}
                className={`relative flex h-[36px] w-[36px] items-center justify-center rounded-[8px] border border-[#e0e3eb] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer ${menuOpen === 'more' ? 'bg-[#e8e8e8]' : ''}`}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="6" cy="12" r="1.6" />
                  <circle cx="12" cy="12" r="1.6" />
                  <circle cx="18" cy="12" r="1.6" />
                </svg>
                {dirty && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[#f23645] ring-2 ring-white" />}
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

          {/* Code Editor with live Pine syntax highlighting (1:1 synced pre + textarea inside single scroll box) */}
          <div className="flex flex-1 min-h-0 bg-white font-mono text-[13px] leading-[21px]">
            <div className="flex flex-1 min-w-0 overflow-auto bg-white">
              <div className="w-[46px] shrink-0 select-none bg-white py-3 pr-2.5 text-right text-[#9598a1]">
                {Array.from({ length: lineCount }, (_, i) => (
                  <div key={i + 1} className="h-[21px] leading-[21px]">{i + 1}</div>
                ))}
              </div>
              <div
                style={{ height: `${lineCount * 21 + 24}px` }}
                className="relative flex-1 min-w-max"
              >
                {/* Active cursor line highlight band */}
                <div
                  aria-hidden="true"
                  style={{ top: `${12 + (cursor.line - 1) * 21}px` }}
                  className="pointer-events-none absolute left-0 right-0 h-[21px] bg-[#2962ff]/[0.10]"
                />
                <pre
                  aria-hidden="true"
                  style={{ tabSize: 4, letterSpacing: '0px', fontVariantLigatures: 'none', height: `${lineCount * 21 + 24}px` }}
                  className="pointer-events-none relative m-0 whitespace-pre py-3 pr-6 font-mono text-[13px] leading-[21px] text-[#131722]"
                  dangerouslySetInnerHTML={{ __html: highlightPine(code) + '\n' }}
                />
                <textarea
                  ref={taRef}
                  value={code}
                  spellCheck={false}
                  wrap="off"
                  style={{ tabSize: 4, letterSpacing: '0px', fontVariantLigatures: 'none', height: `${lineCount * 21 + 24}px`, overflow: 'hidden' }}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setDirty(true);
                    updateCursor();
                  }}
                  onClick={updateCursor}
                  onSelect={updateCursor}
                  onMouseUp={updateCursor}
                  onKeyUp={updateCursor}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                      e.preventDefault();
                      e.stopPropagation();
                      handleSave();
                    }
                  }}
                  className="absolute inset-0 m-0 w-full resize-none whitespace-pre border-0 bg-transparent py-3 pr-6 font-mono text-[13px] leading-[21px] text-transparent caret-[#131722] outline-none selection:bg-[#2962ff]/20"
                />
              </div>
            </div>
            {/* Right-side TradingView real code minimap with live blue selection band */}
            <div aria-hidden="true" className="relative w-[60px] shrink-0 select-none overflow-hidden border-l border-[#f0f3fa] bg-white px-1 py-2">
              {selRange && (
                <div
                  style={{
                    top: `${8 + (selRange.startLine - 1) * 3.4}px`,
                    height: `${Math.max(4, (selRange.endLine - selRange.startLine + 1) * 3.4)}px`,
                  }}
                  className="pointer-events-none absolute left-0 right-0 bg-[#2962ff]/25"
                />
              )}
              <pre
                className="relative m-0 origin-top-left whitespace-pre font-mono"
                style={{
                  fontSize: '2.4px',
                  lineHeight: '3.4px',
                  maxWidth: '100%',
                  overflow: 'hidden',
                }}
                dangerouslySetInnerHTML={{ __html: highlightPine(code) }}
              />
              <div
                className="pointer-events-none absolute right-0.5 top-2 h-1.5 w-1.5 rounded-[1px]"
                style={{ background: /^\s*\/\/@version\s*=\s*\d+/m.test(code) ? '#f59e0b' : '#f23645' }}
              />
            </div>
          </div>

          {/* Real timestamped Pine Console Log (TradingView style) */}
          {consoleOpen && (
            <div className="max-h-[170px] min-h-[76px] overflow-y-auto border-t border-[#ebebeb] bg-white px-4 py-2 font-mono text-[12px] leading-[19px]">
              {logs.map((l, idx) => (
                <div key={idx} className="flex gap-3">
                  <span className="shrink-0 text-[#9598a1] tabular-nums">{l.time}</span>
                  <span
                    className={
                      l.level === 'error'
                        ? 'text-[#f23645]'
                        : l.level === 'warn'
                          ? 'text-[#f57c00]'
                          : 'text-[#787b86]'
                    }
                  >
                    {l.text}
                  </span>
                </div>
              ))}
              <div ref={consoleEndRef} />
            </div>
          )}

          {/* Footer status bar with real Console toggle */}
          <div className="flex h-[32px] items-center justify-between border-t border-[#ebebeb] bg-white px-4 text-[12px] text-[#5d606b]">
            <button
              type="button"
              title={consoleOpen ? 'Hide console' : 'Show console'}
              onClick={() => setConsoleOpen((o) => !o)}
              className={`inline-flex h-6 w-6 items-center justify-center rounded-[5px] cursor-pointer transition-colors ${consoleOpen ? 'bg-[#f0f3fa] text-[#131722]' : 'text-[#5d606b] hover:bg-[#f0f3fa] hover:text-[#131722]'}`}
            >
              <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2.5" y="3.5" width="15" height="13" rx="3" />
                <path d="M6.5 7.5l3 2.5-3 2.5" />
                <path d="M11 12.5h2.5" />
              </svg>
            </button>
            <div className="flex items-center gap-4 tabular-nums">
              {lastSavedAt && (
                <span>
                  {logs.length} · {new Date(lastSavedAt).toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
              <span>Line {cursor.line}, Col {cursor.col}</span>
              <span>Pine Script® v{code.match(/\/\/@version\s*=\s*(\d+)/)?.[1] ?? '5'}</span>
            </div>
          </div>
        </>
      )}

      {/* TradingView-style Rename script dialog (portaled to body so it ALWAYS centers over the full screen with NO side blur!) */}
      {renameOpen && typeof document !== 'undefined' && createPortal(
        <div
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setRenameOpen(false);
          }}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-transparent p-4"
        >
          <div
            style={{
              fontFamily: '"Trebuchet MS", Arial, sans-serif',
              boxShadow: '0 12px 40px rgba(19,23,34,0.22)',
              textTransform: 'none',
              fontVariant: 'normal',
              fontVariantCaps: 'normal',
              fontFeatureSettings: '"smcp" 0, "c2sc" 0',
            }}
            className="w-[420px] max-w-[90vw] rounded-[14px] border border-[#e0e3eb] bg-white p-6"
          >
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
        </div>,
        document.body,
      )}
    </div>
  );
}
