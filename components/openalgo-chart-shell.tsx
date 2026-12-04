'use client';

import * as React from 'react';
import { ArrowLeft, Check, Download } from 'lucide-react';
import { Button } from './button';
import { Badge } from './badge';
import { Separator } from './separator';
import { cn } from '../suna/packages/ui/src/lib/utils';

const KORTIX_OAC_TOKENS: Record<string, string> = {
  '--oac-bg': 'var(--background, #ffffff)',
  '--oac-panel': 'var(--card, #ffffff)',
  '--oac-elev': 'var(--popover, #ffffff)',
  '--oac-elev-2': 'var(--muted, #f4f4f5)',
  '--oac-bd': 'var(--border, #e4e4e7)',
  '--oac-bd-hover': 'var(--ring, #d4d4d8)',
  '--oac-bd-soft': 'var(--muted, #f4f4f5)',
  '--oac-tx': 'var(--foreground, #09090b)',
  '--oac-tx-strong': 'var(--foreground, #09090b)',
  '--oac-mut': 'var(--muted-foreground, #71717a)',
  '--oac-faint': 'var(--muted-foreground, #a1a1aa)',
  '--oac-acc': 'var(--action, #09090b)',
  '--oac-on-bg': 'var(--action-foreground, #ffffff)',
  '--oac-on-bd': 'var(--border, #e4e4e7)',
  '--oac-ring': 'rgba(9, 9, 11, 0.25)',
  '--oac-ring-soft': 'rgba(9, 9, 11, 0.08)',
  '--oac-group': 'var(--secondary, #f4f4f5)',
  '--oac-radius': 'var(--radius, 8px)',
  '--oac-up': '#09090b',
  '--oac-down': '#787b86',
  '--oac-shadow': '0 10px 30px -10px rgba(9, 9, 11, 0.14)',
  '--oac-sb-thumb': 'var(--border, #d4d4d8)',
  '--oac-sb-thumb-hover': 'var(--muted-foreground, #a1a1aa)',
};

export interface OpenAlgoChartShellProps {
  title: string;
  slotLabel?: string;
  canSave?: boolean;
  savedNotice?: boolean;
  onBack?: () => void;
  onDownload?: () => void;
  onSave?: () => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
  className?: string;
}

/**
 * Kortix-styled shell around an OpenAlgo Charts widget instance.
 * Uses Kortix's live Roobert font (`var(--font-sans)` / computed body font)
 * and Kortix semantic CSS tokens while keeping 100% of OpenAlgo logic.
 */
export function OpenAlgoChartShell({
  title,
  slotLabel,
  canSave,
  savedNotice,
  onBack,
  onDownload,
  onSave,
  containerRef,
  className,
}: OpenAlgoChartShellProps) {
  React.useEffect(() => {
    const host = containerRef.current;
    if (!host) return;

    const computedFont =
      typeof window !== 'undefined'
        ? getComputedStyle(document.body).fontFamily || 'var(--font-sans), sans-serif'
        : 'var(--font-sans), sans-serif';

    const applyKortixTokens = () => {
      const targets = [host, ...Array.from(host.querySelectorAll<HTMLElement>('[data-theme], .oac-root'))];
      for (const el of targets) {
        if (el.style.getPropertyValue('--oac-font') !== computedFont) {
          el.style.setProperty('--oac-font', computedFont);
        }
        for (const [k, v] of Object.entries(KORTIX_OAC_TOKENS)) {
          if (el.style.getPropertyValue(k) !== v) {
            el.style.setProperty(k, v);
          }
        }
      }
    };

    applyKortixTokens();
    const observer = new MutationObserver(() => applyKortixTokens());
    observer.observe(host, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-theme', 'style'],
    });
    return () => observer.disconnect();
  }, [containerRef]);

  return (
    <div className={cn('flex h-screen w-screen flex-col bg-background text-foreground font-sans overflow-hidden', className)}>
      <header className="flex items-center justify-between px-3 h-11 border-b border-border bg-card shrink-0">
        <div className="flex items-center gap-2.5">
          {onBack && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onBack}
              className="text-muted-foreground hover:text-foreground font-medium"
            >
              <ArrowLeft className="size-3.5" />
              <span>Back</span>
            </Button>
          )}
          <Separator orientation="vertical" className="h-4" />
          <span className="text-xs font-semibold text-foreground tracking-tight tabular-nums">
            {title}
          </span>
          {slotLabel && (
            <Badge variant="secondary" className="text-[11px] font-semibold px-2 py-0.5 rounded-md">
              {slotLabel}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          {onDownload && (
            <Button type="button" variant="outline" size="xs" onClick={onDownload} className="font-medium">
              <Download className="size-3.5" />
              <span>Export PNG</span>
            </Button>
          )}
          {canSave && onSave && (
            <Button type="button" variant="default" size="xs" onClick={onSave} className="font-semibold">
              <Check className="size-3.5" />
              <span>{savedNotice ? 'Saved to Trade!' : 'Save to Trade'}</span>
            </Button>
          )}
        </div>
      </header>

      <div
        ref={containerRef}
        className="kortix-openalgo-host flex-1 min-h-0 w-full bg-background"
      />

      <style jsx global>{`
        .kortix-openalgo-host,
        .kortix-openalgo-host * {
          font-family: var(--font-sans), ui-sans-serif, system-ui, -apple-system, sans-serif !important;
          font-variant-numeric: tabular-nums !important;
          letter-spacing: -0.01em !important;
        }
        .kortix-openalgo-host [data-theme] {
          background-color: var(--background, #ffffff) !important;
          color: var(--foreground, #09090b) !important;
        }
        .kortix-openalgo-host .oac-topbar,
        .kortix-openalgo-host .oac-bottombar,
        .kortix-openalgo-host .oac-drawbar,
        .kortix-openalgo-host .oac-panel,
        .kortix-openalgo-host .oac-panel-dock {
          background-color: var(--card, #ffffff) !important;
          border-color: var(--border, #e4e4e7) !important;
        }
        .kortix-openalgo-host .oac-btn,
        .kortix-openalgo-host button {
          border-radius: 6px !important;
          font-weight: 500 !important;
          font-size: 12px !important;
          color: var(--foreground, #09090b) !important;
          transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease !important;
        }
        .kortix-openalgo-host .oac-btn:hover,
        .kortix-openalgo-host button:hover {
          background-color: rgba(9, 9, 11, 0.06) !important;
        }
        .kortix-openalgo-host .oac-btn[aria-pressed="true"],
        .kortix-openalgo-host .oac-btn[aria-selected="true"],
        .kortix-openalgo-host button[aria-pressed="true"],
        .kortix-openalgo-host button[aria-selected="true"] {
          background-color: var(--secondary, #f4f4f5) !important;
          color: var(--foreground, #09090b) !important;
          font-weight: 600 !important;
        }
        .kortix-openalgo-host .oac-btn--primary {
          background-color: var(--action, #09090b) !important;
          color: var(--action-foreground, #ffffff) !important;
          border-color: var(--action, #09090b) !important;
          font-weight: 600 !important;
        }
        .kortix-openalgo-host .oac-btn--primary:hover {
          opacity: 0.9 !important;
          background-color: var(--action, #09090b) !important;
        }
        .kortix-openalgo-host .oac-dialog,
        .kortix-openalgo-host .oac-menu,
        .kortix-openalgo-host .oac-fly {
          border-radius: 12px !important;
          border: 1px solid var(--border, #e4e4e7) !important;
          background-color: var(--popover, #ffffff) !important;
          box-shadow: 0 12px 32px -8px rgba(9, 9, 11, 0.14) !important;
        }
        .kortix-openalgo-host .oac-pills {
          background-color: var(--muted, #f4f4f5) !important;
          border-radius: 8px !important;
          padding: 2px !important;
          border: 1px solid var(--border, #e4e4e7) !important;
        }
        .kortix-openalgo-host input,
        .kortix-openalgo-host select {
          border-radius: 8px !important;
          border-color: var(--border, #e4e4e7) !important;
          background-color: var(--background, #ffffff) !important;
          color: var(--foreground, #09090b) !important;
          font-weight: 500 !important;
        }
        .kortix-openalgo-host a[href*="openalgo"],
        .kortix-openalgo-host [class*="attribution"],
        .kortix-openalgo-host [class*="branding"] {
          display: none !important;
        }
      `}</style>
    </div>
  );
}
