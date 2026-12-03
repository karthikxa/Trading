'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@kortix-components/dialog';

export interface LightboxImage {
  url: string;
  title: string;
}

interface ChartLightboxProps {
  image: LightboxImage | null;
  onClose: () => void;
}

/**
 * Kortix-styled chart preview dialog with header bar, clean bordered stage,
 * and proportional scaling up to 92vw x 84vh.
 */
export function ChartLightbox({ image, onClose }: ChartLightboxProps) {
  const [aspectRatio, setAspectRatio] = useState<number | null>(null);

  useEffect(() => {
    setAspectRatio(null);
  }, [image?.url]);

  const handleImgRef = (el: HTMLImageElement | null) => {
    if (el && el.complete && el.naturalWidth > 0 && el.naturalHeight > 0) {
      const nextRatio = el.naturalWidth / el.naturalHeight;
      setAspectRatio((prev) => (prev === nextRatio ? prev : nextRatio));
    }
  };

  return (
    <Dialog open={!!image} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        hideCloseButton
        className="flex flex-col w-auto max-w-[92vw] sm:max-w-[92vw] max-h-[90vh] p-0 bg-card border border-border/80 rounded-2xl shadow-2xl gap-0 overflow-hidden font-sans"
      >
        <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-border/60 bg-card">
          <DialogTitle className="text-sm font-medium text-foreground truncate">
            {image?.title || 'Chart Preview'}
          </DialogTitle>
          <DialogClose
            aria-label="Close chart preview"
            className="inline-flex items-center justify-center size-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer shrink-0"
          >
            <X className="size-4" />
          </DialogClose>
        </div>

        {image && (
          <div className="p-3 sm:p-4 bg-muted/25 flex items-center justify-center overflow-hidden">
            <img
              ref={handleImgRef}
              src={image.url}
              alt={image.title}
              onLoad={(e) => {
                const { naturalWidth, naturalHeight } = e.currentTarget;
                if (naturalWidth > 0 && naturalHeight > 0) {
                  setAspectRatio(naturalWidth / naturalHeight);
                }
              }}
              style={{
                width: aspectRatio
                  ? `min(calc(92vw - 32px), calc((84vh - 72px) * ${aspectRatio}))`
                  : 'min(92vw, 880px)',
              }}
              className="block max-w-none h-auto max-h-[calc(84vh-72px)] object-contain rounded-xl border border-border/60 bg-white shadow-2xs select-none"
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
