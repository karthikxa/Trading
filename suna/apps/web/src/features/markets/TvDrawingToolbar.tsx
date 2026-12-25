'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Vela } from '@luxalgo/vela';
import { TV_FLYOUT_ICONS, TV_TOOLBAR_ICONS } from './tvToolbarIcons';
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
          { id: 'position', label: 'Long / Short Position' },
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
  'Long / Short Position': 'Long position',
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
      className="absolute -right-[2px] top-1/2 -translate-y-1/2 flex h-7 w-[11px] items-center justify-center rounded-r text-[#131722] dark:text-[#d1d4dc] opacity-0 group-hover:opacity-100 hover:bg-[#e0e3eb]/70 dark:hover:bg-[#2a2e39] transition-opacity cursor-pointer"
    >
      <svg width="7" height="10" viewBox="0 0 7 10" fill="none" aria-hidden="true">
        <path
          d="M1.5 1.5L5 5L1.5 8.5"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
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
    chart.drawings.setTool(toolId as never);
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

  const clearAll = () => {
    const chart = getChart();
    if (!chart) return;
    chart.drawings.clear();
    onClearAi?.();
  };

  return (
    <div
      ref={rootRef}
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
              {openMenuKey === group.key && group.sections && (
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
            className="relative flex items-center w-full justify-center"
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
                  ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                  : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
              )}
            >
              <span
                className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
                dangerouslySetInnerHTML={{ __html: TV_TOOLBAR_ICONS[btn.icon] || '' }}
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
            className="relative flex items-center w-full justify-center"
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
                  ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                  : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]',
              )}
            >
              <span
                className="flex items-center justify-center [&_svg]:w-[28px] [&_svg]:h-[28px]"
                dangerouslySetInnerHTML={{ __html: TV_TOOLBAR_ICONS[btn.icon] || '' }}
              />
            </button>
            <TvTooltip label={btn.label} show={hoveredKey === btn.key} />
          </div>
        ))}
      </div>

      <div className="my-2 w-7 border-t border-[#e0e3eb] dark:border-[#2a2e39]" />

      {/* Remove Objects */}
      <div
        className="relative flex items-center w-full justify-center px-1"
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
        <TvTooltip label="Remove Objects" show={hoveredKey === 'remove'} />
      </div>
    </div>
  );
}
