'use client';

import * as React from 'react';
import { cn } from '@kortix/ui/lib/utils';

export interface LiveOrbProps {
  variant?: 'auto' | 'custom' | 'webgl';
  size?: number;
  interactive?: boolean;
  blink?: boolean;
  color?: string;
  eyeColor?: string;
  colors?: string[];
  className?: string;
}

export function LiveOrb({
  variant = 'auto',
  size = 120,
  color = '#7C5CFF',
  eyeColor = '#FAFAFA',
  colors = ['#7C6AF7', '#7DD3C7', '#E8B4D4'],
  className,
}: LiveOrbProps) {
  const background =
    variant === 'webgl'
      ? `radial-gradient(circle at 35% 30%, ${colors[0] ?? color}, ${colors[1] ?? color} 55%, ${colors[2] ?? color})`
      : variant === 'custom'
        ? color
        : 'currentColor';

  return (
    <div
      className={cn('relative flex items-center justify-center rounded-full shadow-md', className)}
      style={{ width: size, height: size, background }}
      aria-label="Live orb"
    >
      <div className="flex items-center gap-[18%]" style={{ width: '42%' }}>
        <span
          className="block rounded-full"
          style={{
            width: Math.max(4, Math.round(size * 0.08)),
            height: Math.max(6, Math.round(size * 0.14)),
            backgroundColor: eyeColor,
          }}
        />
        <span
          className="block rounded-full"
          style={{
            width: Math.max(4, Math.round(size * 0.08)),
            height: Math.max(6, Math.round(size * 0.14)),
            backgroundColor: eyeColor,
          }}
        />
      </div>
    </div>
  );
}
