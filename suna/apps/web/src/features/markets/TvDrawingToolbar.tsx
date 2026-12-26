'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Vela } from '@luxalgo/vela';
import { TV_FLYOUT_ICONS, TV_TOOLBAR_ICONS } from './tvToolbarIcons';
import TvEmojiPicker from './TvEmojiPicker';
import { cn } from '@/lib/utils';

interface ToolItem {
  id: string;
  label: string;
  shortcut?: string;
}

interface ToolGroup {
  key: string;
  iconKey: string;
  title: string;
  defaultTool: string | null;
  sections?: Array<{ header: string; items: ToolItem[] }>;
}

const TOOL_GROUPS: ToolGroup[] = [
  {
    key: 'cursor',
    iconKey: 'cross',
    title: 'Cross',
    defaultTool: null,
    sections: [
      {
        header: '',
        items: [
          { id: 'cross', label: 'Cross' },
          { id: 'hcursor', label: 'Horizontal cursor' },
          { id: 'vcursor', label: 'Vertical cursor' },
          { id: 'dot', label: 'Dot' },
          { id: 'pointer', label: 'Arrow' },
          { id: 'demo', label: 'Demonstration' },
          { id: 'eraser', label: 'Eraser' },
        ],
      },
    ],
  },
  {
    key: 'lines',
    iconKey: 'trendline',
    title: 'Trendline',
    defaultTool: 'trendline',
    sections: [
      {
        header: 'LINES',
        items: [
          { id: 'trendline', label: 'Trendline', shortcut: 'Alt + T' },
          { id: 'ray', label: 'Ray' },
          { id: 'infoline', label: 'Info line' },
          { id: 'extendedline', label: 'Extended line' },
          { id: 'trendangle', label: 'Trend angle' },
          { id: 'hline', label: 'Horizontal line', shortcut: 'Alt + H' },
          { id: 'hray', label: 'Horizontal ray', shortcut: 'Alt + J' },
          { id: 'vline', label: 'Vertical line', shortcut: 'Alt + V' },
          { id: 'crossline', label: 'Crossline', shortcut: 'Alt + C' },
        ],
      },
      {
        header: 'CHANNELS',
        items: [
          { id: 'parallelchannel', label: 'Parallel channel' },
          { id: 'regressionchannel', label: 'Regression trend' },
          { id: 'flattopbottom', label: 'Flat top/bottom' },
          { id: 'disjointchannel', label: 'Disjoint channel' },
        ],
      },
      {
        header: 'PITCHFORKS',
        items: [
          { id: 'pitchfork', label: 'Pitchfork' },
          { id: 'schiffpitchfork', label: 'Schiff pitchfork' },
          { id: 'modifiedschiffpitchfork', label: 'Modified Schiff pitchfork' },
          { id: 'insidepitchfork', label: 'Inside pitchfork' },
        ],
      },
    ],
  },
  {
    key: 'fib',
    iconKey: 'fib',
    title: 'Fib retracement',
    defaultTool: 'fibretracement',
    sections: [
      {
        header: 'FIBONACCI',
        items: [
          { id: 'fibretracement', label: 'Fib retracement' },
          { id: 'fibextension', label: 'Fib extension' },
          { id: 'fibchannel', label: 'Fib channel' },
          { id: 'fibfan', label: 'Fib fan' },
          { id: 'fibtimezones', label: 'Fib time zones' },
        ],
      },
      {
        header: 'GANN',
        items: [
          { id: 'gannbox', label: 'Gann box' },
          { id: 'gannfan', label: 'Gann fan' },
          { id: 'gannsquare', label: 'Gann square' },
        ],
      },
    ],
  },
  {
    key: 'patterns',
    iconKey: 'pattern',
    title: 'Patterns & SMC',
    defaultTool: 'orderblock',
    sections: [
      {
        header: 'SMC & LIQUIDITY',
        items: [
          { id: 'orderblock', label: 'Order Block' },
          { id: 'fairvaluegap', label: 'Fair Value Gap (FVG)' },
          { id: 'liquidity', label: 'Liquidity' },
        ],
      },
      {
        header: 'PATTERNS',
        items: [
          { id: 'xabcd', label: 'XABCD pattern' },
          { id: 'abcd', label: 'ABCD pattern' },
          { id: 'elliottimpulse', label: 'Elliott Impulse Wave' },
          { id: 'headshoulders', label: 'Head and Shoulders' },
        ],
      },
    ],
  },
  {
    key: 'position',
    iconKey: 'position',
    title: 'Long / Short position',
    defaultTool: 'position',
    sections: [
      {
        header: 'PROJECTION',
        items: [
          { id: 'position', label: 'Long Position' },
          { id: 'shortposition', label: 'Short Position' },
          { id: 'datepricerange', label: 'Date & Price Range' },
        ],
      },
    ],
  },
  {
    key: 'shapes',
    iconKey: 'brush',
    title: 'Brush',
    defaultTool: 'box',
    sections: [
      {
        header: 'SHAPES',
        items: [
          { id: 'box', label: 'Rectangle' },
          { id: 'rotatedrect', label: 'Rotated rectangle' },
          { id: 'circle', label: 'Circle' },
          { id: 'ellipse', label: 'Ellipse' },
          { id: 'triangle', label: 'Triangle' },
          { id: 'freehand', label: 'Brush' },
          { id: 'highlighter', label: 'Highlighter' },
          { id: 'arrow', label: 'Arrow' },
        ],
      },
    ],
  },
  {
    key: 'text',
    iconKey: 'text',
    title: 'Text',
    defaultTool: 'text',
    sections: [
      {
        header: 'ANNOTATIONS',
        items: [
          { id: 'text', label: 'Text' },
          { id: 'callout', label: 'Callout' },
          { id: 'pricelabel', label: 'Price label' },
          { id: 'note', label: 'Note' },
        ],
      },
    ],
  },
  {
    key: 'icons',
    iconKey: 'icon',
    title: 'Icon',
    defaultTool: 'arrowmarkup',
    sections: [
      {
        header: 'MARKERS',
        items: [
          { id: 'arrowmarkup', label: 'Arrow Mark Up' },
          { id: 'arrowmarkdown', label: 'Arrow Mark Down' },
          { id: 'flagmark', label: 'Flag Mark' },
        ],
      },
    ],
  },
];

const FLYOUT_ICON_ALIASES: Record<string, string> = {
  'Fib extension': 'Trend-based fib extension',
  'Fib fan': 'Fib speed resistance fan',
  'Fib time zones': 'Fib time zone',
  'Order Block': 'Rectangle + R',
  'Fair Value Gap (FVG)': 'Parallel channel',
  'Liquidity': 'Horizontal ray',
  'Elliott Impulse Wave': 'Elliott impulse wave (1·2·3·4·5)',
  'Head and Shoulders': 'Head and shoulders',
  'Long Position': 'Long position',
  'Short Position': 'Short position',
  'Date & Price Range': 'Date and price range',
  'Rectangle': 'Rectangle + R',
  'Arrow Mark Up': 'Arrow mark up',
  'Arrow Mark Down': 'Arrow mark down',
  'Flag Mark': 'Flag mark',
};

function getFlyoutIcon(label: string): string | undefined {
  return TV_FLYOUT_ICONS[label] ?? TV_FLYOUT_ICONS[FLYOUT_ICON_ALIASES[label] ?? ''];
}

function findToolLabel(toolId: string | null): string | null {
  if (!toolId) return null;
  for (const g of TOOL_GROUPS) {
    if (!g.sections) continue;
    for (const s of g.sections) {
      for (const item of s.items) {
        if (item.id === toolId) return item.label;
      }
    }
  }
  return null;
}

function TvTooltip({ label, show }: { label: string; show: boolean }) {
  if (!show) return null;
  return (
    <div className="pointer-events-none absolute left-[52px] top-1/2 -translate-y-1/2 z-[60] flex items-center">
      {/* Left-pointing crisp triangle arrow matching TradingView */}
      <span
        className="w-0 h-0 border-y-[5px] border-y-transparent border-r-[6px] border-r-[#1f1f1f] -mr-[1px]"
        aria-hidden="true"
      />
      <div className="rounded-[4px] bg-[#1f1f1f] px-2.5 py-1 text-[12px] font-medium leading-tight text-white shadow-lg whitespace-nowrap">
        {label}
      </div>
    </div>
  );
}

function TvHoverChevron({
  onClick,
  ariaLabel,
}: {
  onClick: (e: React.MouseEvent) => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      className="absolute right-0 top-1/2 -translate-y-1/2 flex h-[34px] w-[11px] items-center justify-center rounded-l-[4px] bg-[#f0f3fa]/90 text-[#000000] dark:text-[#d1d4dc] opacity-0 group-hover:opacity-100 hover:bg-[#e0e3eb] dark:hover:bg-[#2a2e39] transition-opacity cursor-pointer"
    >
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 16" width="4" height="7" fill="currentColor" aria-hidden="true">
        <path d="M.6 1.4l1.4-1.4 8 8-8 8-1.4-1.4 6.389-6.532-6.389-6.668z" />
      </svg>
    </button>
  );
}

export interface TvDrawingToolbarProps {
  getChart: () => Vela | null;
  onClearAi?: () => void;
}

export default function TvDrawingToolbar({ getChart, onClearAi }: TvDrawingToolbarProps) {
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [measureOn, setMeasureOn] = useState(false);
  const [magnetOn, setMagnetOn] = useState(false);
  const [stayOn, setStayOn] = useState(false);
  const [lockedAll, setLockedAll] = useState(false);
  const [hiddenAll, setHiddenAll] = useState(false);
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [magnetMode, setMagnetMode] = useState<'off' | 'weak' | 'strong'>('off');
  const [snapIndicators, setSnapIndicators] = useState(false);
  const [alwaysRemoveLocked, setAlwaysRemoveLocked] = useState(false);
  const [dontAskLocked, setDontAskLocked] = useState(false);
  const [confirmLockedOpen, setConfirmLockedOpen] = useState(false);
  const [counts, setCounts] = useState({ drawings: 0, indicators: 0 });
  const [openUtilMenu, setOpenUtilMenu] = useState<'magnet' | 'lock' | 'hide' | 'remove' | null>(null);
  const [selectedByGroup, setSelectedByGroup] = useState<Record<string, string>>({});
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Sync bidirectional active state directly from Vela's real drawing events
  useEffect(() => {
    let attachedChart: Vela | null = null;
    const unsubs: Array<() => void> = [];

    const attach = (chart: Vela) => {
      attachedChart = chart;
      setActiveTool(chart.drawings.getTool());
      setMeasureOn(chart.drawings.getMode() === 'measure');
      setMagnetOn(chart.drawings.getSnapMode() !== 'off');
      setStayOn(chart.drawings.getStayMode());

      unsubs.push(
        chart.on('drawing:tool', ({ type }: { type: string | null }) => {
          setActiveTool(type);
          if (type) setMeasureOn(false);
        }),
        chart.on('drawing:mode', ({ mode }: { mode: string | null }) => {
          setMeasureOn(mode === 'measure');
          if (mode) setActiveTool(null);
        }),
        chart.on('drawing:snap', ({ mode }: { mode: string }) => {
          setMagnetOn(mode !== 'off');
        }),
        chart.on('drawing:stay', ({ on }: { on: boolean }) => {
          setStayOn(on);
        }),
        chart.on('drawing:created', (ev: { id?: string; drawing?: { id?: string; type?: string; entryPrice?: number; stopPrice?: number; targetPrice?: number; direction?: string } }) => {
          const w = window as unknown as { __tvPositionDir?: 'long' | 'short'; __tvPendingEmoji?: string };
          const id = ev?.id ?? ev?.drawing?.id;
          if (!id) return;
          const drApi = chart.drawings as unknown as {
            get?: (x: string) => { id?: string; type?: string; props?: Record<string, unknown>; entryPrice?: number; stopPrice?: number; targetPrice?: number; direction?: string } | null;
            list?: () => Array<{ id?: string; type?: string; props?: Record<string, unknown>; entryPrice?: number; stopPrice?: number; targetPrice?: number; direction?: string }>;
            export?: () => { drawings?: Array<{ id?: string; type?: string; props?: Record<string, unknown>; entryPrice?: number; stopPrice?: number; targetPrice?: number; direction?: string }> };
          };
          const d =
            ev?.drawing ??
            drApi.get?.(id) ??
            drApi.list?.().find((x) => x.id === id) ??
            drApi.export?.().drawings?.find((x) => x.id === id);
          if (w.__tvPendingEmoji) {
            const emoji = w.__tvPendingEmoji;
            w.__tvPendingEmoji = undefined;
            if (!d || d.type === 'iconstamp' || d.type === 'flagmark') {
              chart.drawings.update(id, { props: { glyph: emoji, size: 'huge' } } as never);
              return;
            }
            if (d.type === 'text') {
              chart.drawings.update(id, { 'text.value': emoji, 'text.size': 'huge' } as never);
              return;
            }
          }
          const dir = w.__tvPositionDir;
          if (dir === 'short' && d?.type === 'position' && d.direction !== 'short') {
            const props = (d.props ?? {}) as { direction?: string; entryPrice?: number; stopPrice?: number; targetPrice?: number };
            const ep = props.entryPrice ?? d.entryPrice ?? 0;
            const sp = props.stopPrice ?? d.stopPrice ?? 0;
            const tp = props.targetPrice ?? d.targetPrice ?? 0;
            if (ep > 0) {
              chart.drawings.update(id, {
                props: {
                  ...props,
                  direction: 'short',
                  stopPrice: ep + Math.abs(ep - sp),
                  targetPrice: ep - Math.abs(tp - ep),
                },
              } as never);
            }
          }
        }),
      );
    };

    const existing = getChart();
    let timer: number | null = null;
    if (existing) {
      attach(existing);
    } else {
      timer = window.setInterval(() => {
        const ch = getChart();
        if (ch && ch !== attachedChart) {
          attach(ch);
          if (timer !== null) window.clearInterval(timer);
        }
      }, 250);
    }

    return () => {
      if (timer !== null) window.clearInterval(timer);
      for (const off of unsubs) off();
    };
  }, [getChart]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenMenuKey(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const selectTool = (toolId: string | null, groupKey?: string) => {
    const chart = getChart();
    if (!chart) return;
    setMeasureOn(false);
    chart.drawings.setMode(null);
    const isShortPos = toolId === 'shortposition';
    const actualTool = isShortPos ? 'position' : toolId;
    (window as unknown as { __tvPositionDir?: 'long' | 'short' }).__tvPositionDir = isShortPos ? 'short' : 'long';
    chart.drawings.setTool(actualTool as never);
    setActiveTool(toolId);
    if (groupKey && toolId) {
      setSelectedByGroup((prev) => ({ ...prev, [groupKey]: toolId }));
    }
    setOpenMenuKey(null);
    setHoveredKey(null);
  };

  const toggleMeasure = () => {
    const chart = getChart();
    if (!chart) return;
    const next = !measureOn;
    setMeasureOn(next);
    setActiveTool(null);
    chart.drawings.setTool(null);
    chart.drawings.setMode(next ? 'measure' : null);
  };

  const toggleMagnet = () => {
    const chart = getChart();
    if (!chart) return;
    const next = !magnetOn;
    setMagnetOn(next);
    chart.drawings.setSnapMode(next ? 'strong' : 'off');
  };

  const toggleStay = () => {
    const chart = getChart();
    if (!chart) return;
    const next = !stayOn;
    setStayOn(next);
    chart.drawings.setStayMode(next);
  };

  const toggleLockAll = () => {
    const chart = getChart();
    if (!chart) return;
    const next = !lockedAll;
    setLockedAll(next);
    const all = chart.drawings.all();
    if (all.length > 0) {
      chart.drawings.updateMany(all.map((d) => ({ id: d.id, patch: { locked: next } })));
    }
  };

  const toggleHideAll = () => {
    const chart = getChart();
    if (!chart) return;
    const next = !hiddenAll;
    setHiddenAll(next);
    const all = chart.drawings.all();
    if (all.length > 0) {
      chart.drawings.updateMany(all.map((d) => ({ id: d.id, patch: { visible: !next } })));
    }
  };

  const refreshCounts = () => {
    const chart = getChart();
    if (!chart) return;
    const dCount = chart.drawings.all().length;
    let iCount = 0;
    try {
      const ch = chart as unknown as { listIndicators?: () => unknown[]; indicators?: () => unknown[] };
      const list = ch.listIndicators?.() ?? ch.indicators?.() ?? [];
      iCount = Array.isArray(list) ? list.length : 0;
    } catch { iCount = 0; }
    setCounts({ drawings: dCount, indicators: iCount });
  };

  const applyMagnet = (mode: 'off' | 'weak' | 'strong') => {
    const chart = getChart();
    if (!chart) return;
    setMagnetMode(mode);
    setMagnetOn(mode !== 'off');
    chart.drawings.setSnapMode(mode as never);
    setOpenUtilMenu(null);
  };

  const removeDrawings = (includeLocked: boolean) => {
    const chart = getChart();
    if (!chart) return;
    if (includeLocked) {
      chart.drawings.clear();
      onClearAi?.();
    } else {
      const all = chart.drawings.all();
      const locked = all.filter((d) => d.locked);
      if (locked.length > 0 && !alwaysRemoveLocked && !dontAskLocked) {
        setConfirmLockedOpen(true);
        return;
      }
      for (const d of all) {
        if (!d.locked || alwaysRemoveLocked) chart.drawings.remove(d.id);
      }
      if (all.length === all.filter((d) => !d.locked || alwaysRemoveLocked).length) onClearAi?.();
    }
    refreshCounts();
    setOpenUtilMenu(null);
  };

  const removeIndicators = () => {
    const chart = getChart();
    if (!chart) return;
    try {
      const ch = chart as unknown as {
        listIndicators?: () => Array<{ id?: string }>;
        indicators?: () => Array<{ id?: string }>;
        removeNativeIndicator?: (id: string) => void;
        removeIndicator?: (id: string) => void;
      };
      const list = ch.listIndicators?.() ?? ch.indicators?.() ?? [];
      for (const ind of list) {
        if (ind?.id) {
          ch.removeNativeIndicator?.(ind.id);
          ch.removeIndicator?.(ind.id);
        }
      }
    } catch { /* ignore */ }
    refreshCounts();
    setOpenUtilMenu(null);
  };

  const clearAll = () => {
    removeDrawings(false);
  };

  return (
    <div
      ref={rootRef}
      style={{
        fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
        textTransform: 'none',
        fontVariant: 'normal',
        fontVariantCaps: 'normal',
        fontFeatureSettings: '"smcp" 0, "c2sc" 0',
      }}
      className="relative z-30 flex w-[52px] shrink-0 flex-col items-center border-r-[4px] border-[#f0f3fa] dark:border-[#1e222d] bg-white dark:bg-[#131722] py-1.5 select-none"
    >
      {/* Primary Drawing Groups */}
      <div className="flex flex-col items-center gap-[3px] w-full px-1">
        {TOOL_GROUPS.map((group) => {
          const currentGroupTool = selectedByGroup[group.key] ?? group.defaultTool;
          const isGroupActive =
            group.key === 'cursor'
              ? activeTool === null && !measureOn
              : Boolean(
                  activeTool &&
                    group.sections?.some((sec) => sec.items.some((it) => it.id === activeTool)),
                );
          const tooltipText = findToolLabel(currentGroupTool) ?? group.title;

          return (
            <div
              key={group.key}
              className="relative flex items-center w-full justify-center group"
              onMouseEnter={() => setHoveredKey(group.key)}
              onMouseLeave={() => setHoveredKey((k) => (k === group.key ? null : k))}
            >
              <button
                type="button"
                aria-label={tooltipText}
                onClick={() => selectTool(currentGroupTool, group.key)}
                className={cn(
                  'relative flex h-[38px] w-[38px] items-center justify-center rounded-[4px] transition-colors cursor-pointer',
                  isGroupActive
                    ? group.key === 'cursor'
                      ? 'bg-[#f0f3fa] text-[#131722] dark:bg-[#2a2e39] dark:text-white'
                      : 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                    : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
                )}
              >
                <span
                  className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
                  dangerouslySetInnerHTML={{ __html: TV_TOOLBAR_ICONS[group.iconKey] || '' }}
                />
              </button>

              {group.sections && (
                <TvHoverChevron
                  ariaLabel={`${group.title} menu`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenuKey((prev) => (prev === group.key ? null : group.key));
                  }}
                />
              )}

              {/* TradingView Dark Arrow Tooltip on Hover */}
              <TvTooltip
                label={tooltipText}
                show={hoveredKey === group.key && openMenuKey !== group.key}
              />

              {/* TradingView-style Flyout Menu */}
              {openMenuKey === group.key && group.key === 'icons' && (
                <div className="absolute left-[calc(100%+6px)] top-[-260px] z-[90]">
                  <TvEmojiPicker
                    onPickEmoji={(char) => {
                      const ch = getChart();
                      if (ch) {
                        try {
                          const anyCh = ch as unknown as {
                            visibleBars?: () => Array<{ time: number; high: number; low: number; close: number }>;
                            drawings?: {
                              add?: (spec: Record<string, unknown>) => unknown;
                              list?: () => Array<{ id?: string }>;
                            };
                          };
                          const bars = anyCh.visibleBars?.() ?? [];
                          const mid = bars[Math.floor(bars.length * 0.5)] ?? bars[bars.length - 1];
                          const time = mid?.time ?? Date.now();
                          const price = mid ? (mid.high + mid.low) / 2 : 0;
                          if (anyCh.drawings?.add && price > 0) {
                            const created = (anyCh.drawings.add as unknown as (t: string, init: Record<string, unknown>) => { id?: string } | null)(
                              'iconstamp',
                              {
                                anchors: [{ time, price }],
                                props: { glyph: char, size: 'huge' },
                              },
                            );
                            if (created?.id) {
                              chart.drawings.update(created.id, { props: { glyph: char, size: 'huge' } } as never);
                            }
                            setOpenMenuKey(null);
                            return;
                          }
                        } catch { /* fall through to interactive placement */ }
                      }
                      (window as unknown as { __tvPendingEmoji?: string }).__tvPendingEmoji = char;
                      selectTool('iconstamp', group.key);
                    }}
                    onPickMarker={(id) => selectTool(id, group.key)}
                  />
                </div>
              )}

              {openMenuKey === group.key && group.key !== 'icons' && group.sections && (
                <div className="absolute left-[50px] top-0 z-50 min-w-[232px] max-h-[72vh] overflow-y-auto rounded-lg border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#1e222d] py-1.5 shadow-xl">
                  {group.sections.map((section, sIdx) => (
                    <div key={section.header}>
                      {sIdx > 0 && (
                        <div className="my-1 border-t border-[#e0e3eb] dark:border-[#2a2e39]" />
                      )}
                      <div className="px-3 py-1 text-[10px] font-semibold tracking-wider text-[#787b86] uppercase">
                        {section.header}
                      </div>
                      {section.items.map((item) => {
                        const active = activeTool === item.id;
                        const iconSvg = getFlyoutIcon(item.label);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => selectTool(item.id, group.key)}
                            className={cn(
                              'flex w-full items-center justify-between px-2.5 py-1.5 text-[13px] transition-colors cursor-pointer text-left',
                              active
                                ? 'bg-[#131722] text-white font-medium dark:bg-white dark:text-[#131722]'
                                : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f2f2f2] dark:hover:bg-[#2a2e39]',
                            )}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              {iconSvg ? (
                                <span
                                  className="flex w-[26px] h-[26px] shrink-0 items-center justify-center [&_svg]:w-[26px] [&_svg]:h-[26px]"
                                  dangerouslySetInnerHTML={{ __html: iconSvg }}
                                />
                              ) : (
                                <span className="w-[26px] h-[26px] shrink-0" aria-hidden="true" />
                              )}
                              <span className="truncate">{item.label}</span>
                            </span>
                            {item.shortcut && (
                              <span className="text-[11px] text-[#787b86] ml-4 font-sans shrink-0">
                                {item.shortcut}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                  {group.key === 'icons' && (
                    <div className="mt-1 border-t border-[#e0e3eb] pt-2 px-2 pb-1">
                      <div className="px-1 pb-1.5 text-[10px] font-semibold tracking-wider text-[#787b86] uppercase">
                        EMOJIS
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {['😀','😂','🤣','😍','😎','🤔','😭','🔥','🚀','📈','📉','💰','🎯','✅','❌','⚠️','⚡','💎','🏆','⭐','👍','👎','👀','❤️','🎉','🤯','😇','😤','🤩','🙌'].map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                              (window as unknown as { __tvPendingEmoji?: string }).__tvPendingEmoji = emoji;
                              selectTool('text', group.key);
                            }}
                            className="flex h-[32px] w-[32px] items-center justify-center rounded-[6px] text-[18px] hover:bg-[#f0f3fa] cursor-pointer"
                            title={emoji}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="my-2 w-7 border-t border-[#e0e3eb] dark:border-[#2a2e39]" />

      {/* Utility Group 1: Measure & Zoom */}
      <div className="flex flex-col items-center gap-[3px] w-full px-1">
        {[
          {
            key: 'measure',
            label: 'Measure',
            icon: 'measure',
            active: measureOn,
            darkActive: false,
            onClick: toggleMeasure,
          },
          {
            key: 'zoom',
            label: 'Zoom In',
            icon: 'zoom',
            active: activeTool === 'magnifier',
            darkActive: false,
            onClick: () => selectTool('magnifier'),
          },
        ].map((btn) => (
          <div
            key={btn.key}
            className="group relative flex items-center w-full justify-center"
            onMouseEnter={() => setHoveredKey(btn.key)}
            onMouseLeave={() => setHoveredKey((k) => (k === btn.key ? null : k))}
          >
            <button
              type="button"
              aria-label={btn.label}
              onClick={btn.onClick}
              className={cn(
                'flex h-[38px] w-[38px] items-center justify-center rounded-[4px] transition-colors cursor-pointer',
                btn.active
                  ? 'bg-[#1f1f1f] text-white dark:bg-white dark:text-[#131722]'
                  : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
              )}
            >
              <span
                className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
                dangerouslySetInnerHTML={{
                  __html:
                    btn.key === 'magnet' && magnetMode === 'strong'
                      ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="currentColor"><path fill-rule="evenodd" d="M14 9a2 2 0 0 0-2 2v8H7v-8c0-3.866 3.134-7 7-7s7 3.134 7 7v8h-5v-8a2 2 0 0 0-2-2Zm-3 2a3 3 0 0 1 6 0v7h3v-7c0-3.314-2.686-6-6-6s-6 2.686-6 6v7h3v-7ZM7.5 14h3.5v1H7.5v-1Zm9.5 0h3.5v1H17v-1Z"/><path d="M9.8 20.2 8.2 23h1.6l-.8 2.8 2.2-3.3H9.5l1.1-2.3H9.8Zm8.4 0-1.6 2.8h1.6l-.8 2.8 2.2-3.3h-1.7l1.1-2.3h-.8Z"/></svg>'
                      : btn.key === 'hide' && !hiddenAll
                        ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11.5s3.2-4.8 8.2-4.8 8.2 4.8 8.2 4.8-3.2 4.8-8.2 4.8S5 11.5 5 11.5Z"/><circle cx="13.2" cy="11.5" r="2.3"/><path d="M21 17.3l2.1-2.1M17.2 21.8c0-1.1.8-1.9 1.9-1.9.8 0 1.3.4 1.3 1.1 0 1.2-1.4 2.1-3.2 2.1v-1.3Z"/></svg>'
                        : TV_TOOLBAR_ICONS[btn.icon] || '',
                }}
              />
            </button>
            <TvTooltip label={btn.label} show={hoveredKey === btn.key} />
          </div>
        ))}
      </div>

      <div className="my-2 w-7 border-t border-[#e0e3eb] dark:border-[#2a2e39]" />

      {/* Utility Group 2: Magnet, Keep Drawing, Lock, Hide */}
      <div className="flex flex-col items-center gap-[3px] w-full px-1">
        {[
          {
            key: 'magnet',
            label: 'Magnet Mode',
            icon: 'magnet',
            active: magnetOn,
            darkActive: true,
            onClick: toggleMagnet,
          },
          {
            key: 'stay',
            label: 'Keep Drawing',
            icon: 'stay',
            active: stayOn,
            darkActive: true,
            onClick: toggleStay,
          },
          {
            key: 'lock',
            label: lockedAll ? 'Unlock All Drawings' : 'Lock All Drawings',
            icon: 'lock',
            active: lockedAll,
            darkActive: false,
            onClick: toggleLockAll,
          },
          {
            key: 'hide',
            label: hiddenAll ? 'Show All Drawings' : 'Hide All Drawings',
            icon: 'hide',
            active: hiddenAll,
            darkActive: false,
            onClick: toggleHideAll,
          },
        ].map((btn) => (
          <div
            key={btn.key}
            className="group relative flex items-center w-full justify-center"
            onMouseEnter={() => setHoveredKey(btn.key)}
            onMouseLeave={() => setHoveredKey((k) => (k === btn.key ? null : k))}
          >
            <button
              type="button"
              aria-label={btn.label}
              onClick={btn.onClick}
              className={cn(
                'flex h-[38px] w-[38px] items-center justify-center rounded-[4px] transition-colors cursor-pointer',
                btn.active
                  ? 'bg-[#1f1f1f] text-white dark:bg-white dark:text-[#131722]'
                  : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
              )}
            >
              <span
                className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
                dangerouslySetInnerHTML={{
                  __html:
                    btn.key === 'magnet' && magnetMode === 'strong'
                      ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="currentColor"><path fill-rule="evenodd" d="M14 9a2 2 0 0 0-2 2v8H7v-8c0-3.866 3.134-7 7-7s7 3.134 7 7v8h-5v-8a2 2 0 0 0-2-2Zm-3 2a3 3 0 0 1 6 0v7h3v-7c0-3.314-2.686-6-6-6s-6 2.686-6 6v7h3v-7ZM7.5 14h3.5v1H7.5v-1Zm9.5 0h3.5v1H17v-1Z"/><path d="M9.8 20.2 8.2 23h1.6l-.8 2.8 2.2-3.3H9.5l1.1-2.3H9.8Zm8.4 0-1.6 2.8h1.6l-.8 2.8 2.2-3.3h-1.7l1.1-2.3h-.8Z"/></svg>'
                      : btn.key === 'hide' && !hiddenAll
                        ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11.5s3.2-4.8 8.2-4.8 8.2 4.8 8.2 4.8-3.2 4.8-8.2 4.8S5 11.5 5 11.5Z"/><circle cx="13.2" cy="11.5" r="2.3"/><path d="M21 17.3l2.1-2.1M17.2 21.8c0-1.1.8-1.9 1.9-1.9.8 0 1.3.4 1.3 1.1 0 1.2-1.4 2.1-3.2 2.1v-1.3Z"/></svg>'
                        : TV_TOOLBAR_ICONS[btn.icon] || '',
                }}
              />
            </button>
            {(btn.key === 'magnet' || btn.key === 'lock' || btn.key === 'hide') && (
              <TvHoverChevron
                ariaLabel={`${btn.label} options`}
                onClick={(e) => {
                  e.stopPropagation();
                  refreshCounts();
                  setOpenUtilMenu((cur) => (cur === btn.key ? null : (btn.key as 'magnet' | 'lock' | 'hide')));
                }}
              />
            )}
            <TvTooltip label={btn.label} show={hoveredKey === btn.key && openUtilMenu !== btn.key} />

            {/* Magnet flyout */}
            {btn.key === 'magnet' && openUtilMenu === 'magnet' && (
              <div className="absolute left-[50px] top-0 z-50 min-w-[232px] rounded-[8px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.12)]">
                {(['weak', 'strong'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => applyMagnet(magnetMode === m ? 'off' : m)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-[6px] px-3 py-2 text-[14px] cursor-pointer text-left',
                      magnetMode === m ? 'bg-[#1f1f1f] text-white font-medium' : 'text-[#131722] hover:bg-[#f0f3fa]',
                    )}
                  >
                    {m === 'weak' ? (
                      <span className="flex size-6 shrink-0 items-center justify-center [&_svg]:w-6 [&_svg]:h-6" dangerouslySetInnerHTML={{ __html: TV_TOOLBAR_ICONS.magnet || '' }} />
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="24" height="24" fill="currentColor" className="shrink-0">
                        <path fillRule="evenodd" d="M14 9a2 2 0 0 0-2 2v8H7v-8c0-3.866 3.134-7 7-7s7 3.134 7 7v8h-5v-8a2 2 0 0 0-2-2Zm-3 2a3 3 0 0 1 6 0v7h3v-7c0-3.314-2.686-6-6-6s-6 2.686-6 6v7h3v-7ZM7.5 14h3.5v1H7.5v-1Zm9.5 0h3.5v1H17v-1Z" />
                        <path d="M9.8 20.2 8.2 23h1.6l-.8 2.8 2.2-3.3H9.5l1.1-2.3H9.8Zm8.4 0-1.6 2.8h1.6l-.8 2.8 2.2-3.3h-1.7l1.1-2.3h-.8Z" />
                      </svg>
                    )}
                    <span>{m === 'weak' ? 'Weak magnet' : 'Strong magnet'}</span>
                  </button>
                ))}
                <div className="my-1.5 h-px bg-[#ebebeb]" />
                <label className={cn('flex items-center justify-between px-3 py-1.5 text-[14px]', magnetMode === 'off' ? 'text-[#b2b5be] cursor-not-allowed' : 'text-[#131722] cursor-pointer')}>
                  <span>Snap to indicators</span>
                  <button
                    type="button"
                    role="switch"
                    disabled={magnetMode === 'off'}
                    aria-checked={snapIndicators}
                    onClick={() => { if (magnetMode !== 'off') setSnapIndicators((v) => !v); }}
                    className={cn('relative h-5 w-9 rounded-full transition-colors', magnetMode === 'off' ? 'bg-[#d1d4dc]' : snapIndicators ? 'bg-[#1f1f1f]' : 'bg-[#b2b5be]')}
                  >
                    <span className={cn('absolute top-0.5 size-4 rounded-full bg-white transition-all', snapIndicators && magnetMode !== 'off' ? 'left-4.5' : 'left-0.5')} />
                  </button>
                </label>
              </div>
            )}

            {/* Lock flyout */}
            {btn.key === 'lock' && openUtilMenu === 'lock' && (
              <div className="absolute left-[50px] top-0 z-50 min-w-[200px] rounded-[8px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.12)]">
                {[
                  { label: 'Lock drawings', active: lockedAll, onClick: () => { toggleLockAll(); setOpenUtilMenu(null); } },
                  { label: 'Lock indicators', active: false, onClick: () => setOpenUtilMenu(null) },
                  { label: 'Lock all', active: false, onClick: () => { toggleLockAll(); setOpenUtilMenu(null); } },
                ].map((it) => (
                  <button
                    key={it.label}
                    type="button"
                    onClick={it.onClick}
                    className={cn(
                      'flex w-full items-center rounded-[6px] px-3 py-2 text-[14px] cursor-pointer text-left',
                      it.active ? 'bg-[#1f1f1f] text-white font-medium' : 'text-[#131722] hover:bg-[#f0f3fa]',
                    )}
                  >
                    {it.label}
                  </button>
                ))}
              </div>
            )}

            {/* Hide flyout */}
            {btn.key === 'hide' && openUtilMenu === 'hide' && (
              <div className="absolute left-[50px] top-0 z-50 min-w-[220px] rounded-[8px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.12)]">
                {[
                  { label: hiddenAll ? 'Show drawings' : 'Hide drawings', active: hiddenAll, onClick: () => { toggleHideAll(); setOpenUtilMenu(null); } },
                  { label: 'Hide indicators', active: false, onClick: () => setOpenUtilMenu(null) },
                  { label: 'Hide positions and orders', active: false, onClick: () => setOpenUtilMenu(null) },
                  { label: hiddenAll ? 'Show all' : 'Hide all', active: hiddenAll, onClick: () => { toggleHideAll(); setOpenUtilMenu(null); } },
                ].map((it) => (
                  <button
                    key={it.label}
                    type="button"
                    onClick={it.onClick}
                    className={cn(
                      'flex w-full items-center rounded-[6px] px-3 py-2 text-[14px] cursor-pointer text-left',
                      it.active ? 'bg-[#1f1f1f] text-white font-medium' : 'text-[#131722] hover:bg-[#f0f3fa]',
                    )}
                  >
                    {it.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="my-2 w-7 border-t border-[#e0e3eb] dark:border-[#2a2e39]" />

      {/* Remove Objects */}
      <div
        className="group relative flex items-center w-full justify-center px-1"
        onMouseEnter={() => setHoveredKey('remove')}
        onMouseLeave={() => setHoveredKey((k) => (k === 'remove' ? null : k))}
      >
        <button
          type="button"
          aria-label="Remove Objects"
          onClick={clearAll}
          className="flex h-[38px] w-[38px] items-center justify-center rounded-[4px] text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] hover:text-rose-600 transition-colors cursor-pointer"
        >
          <span
            className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
            dangerouslySetInnerHTML={{ __html: TV_TOOLBAR_ICONS.remove || '' }}
          />
        </button>
        <TvHoverChevron
          ariaLabel="Remove options"
          onClick={(e) => {
            e.stopPropagation();
            refreshCounts();
            setOpenUtilMenu((cur) => (cur === 'remove' ? null : 'remove'));
          }}
        />
        <TvTooltip label="Remove Objects" show={hoveredKey === 'remove' && openUtilMenu !== 'remove'} />

        {openUtilMenu === 'remove' && (
          <div className="absolute left-[50px] bottom-0 z-50 min-w-[276px] rounded-[8px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.12)]">
            <button type="button" onClick={() => removeDrawings(false)} className="flex w-full items-center rounded-[6px] px-3 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer text-left">
              Remove {counts.drawings} drawing{counts.drawings === 1 ? '' : 's'}
            </button>
            <button type="button" onClick={removeIndicators} className="flex w-full items-center rounded-[6px] px-3 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer text-left">
              Remove {counts.indicators} indicator{counts.indicators === 1 ? '' : 's'}
            </button>
            <button
              type="button"
              onClick={() => { removeDrawings(false); removeIndicators(); }}
              className="flex w-full items-center rounded-[6px] px-3 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer text-left"
            >
              Remove {counts.drawings} drawing{counts.drawings === 1 ? '' : 's'} &amp; {counts.indicators} indicator{counts.indicators === 1 ? '' : 's'}
            </button>
            <div className="my-1.5 h-px bg-[#ebebeb]" />
            <label className="flex items-center justify-between px-3 py-1.5 text-[14px] text-[#131722] cursor-pointer">
              <span>Always remove locked drawings</span>
              <button
                type="button"
                role="switch"
                aria-checked={alwaysRemoveLocked}
                onClick={() => setAlwaysRemoveLocked((v) => !v)}
                className={cn('relative h-5 w-9 rounded-full transition-colors', alwaysRemoveLocked ? 'bg-[#1f1f1f]' : 'bg-[#b2b5be]')}
              >
                <span className={cn('absolute top-0.5 size-4 rounded-full bg-white transition-all', alwaysRemoveLocked ? 'left-4.5' : 'left-0.5')} />
              </button>
            </label>
          </div>
        )}
      </div>

      {/* Confirm to remove locked drawings modal */}
      {confirmLockedOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/15" onClick={() => setConfirmLockedOpen(false)}>
          <div className="w-[460px] max-w-[92vw] rounded-[16px] border border-[#e0e3eb] bg-white p-6 shadow-[0_12px_32px_rgba(0,0,0,0.16)]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <h3 className="text-[20px] font-semibold text-[#131722]">Confirm to remove locked drawings</h3>
              <button type="button" onClick={() => setConfirmLockedOpen(false)} className="text-[#787b86] hover:text-[#131722] text-xl leading-none cursor-pointer">×</button>
            </div>
            <p className="mt-3 text-[15px] leading-relaxed text-[#131722]">
              You have locked drawings on this symbol. Do you want to remove the locked drawings too?
            </p>
            <label className="mt-4 flex items-center gap-2.5 text-[14px] text-[#131722] cursor-pointer">
              <input type="checkbox" checked={dontAskLocked} onChange={(e) => setDontAskLocked(e.target.checked)} className="size-4 accent-[#131722]" />
              <span>Don&apos;t show again</span>
            </label>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button type="button" onClick={() => setConfirmLockedOpen(false)} className="h-[38px] rounded-[8px] border border-[#d1d4dc] bg-white px-4 text-[14px] font-medium text-[#131722] hover:bg-[#f5f5f5] cursor-pointer">
                No, keep them
              </button>
              <button
                type="button"
                onClick={() => { setConfirmLockedOpen(false); removeDrawings(true); }}
                className="h-[38px] rounded-[8px] bg-[#f23645] px-4 text-[14px] font-medium text-white hover:bg-[#dc2635] cursor-pointer"
              >
                Yes, remove them
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
