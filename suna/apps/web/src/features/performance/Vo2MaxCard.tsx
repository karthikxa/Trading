'use client';

import React from 'react';
import { motion, useMotionValue, useTransform, animate } from 'motion/react';
import { cn } from '@/lib/utils';

export interface Vo2MaxCardProps {
  /** The main title of the card. */
  title: string;
  /** The primary numerical value to display. */
  value: number;
  /** Optional suffix after the animated value (e.g. '%'). */
  valueSuffix?: string;
  /** A descriptive status text below the value (e.g., 'Excellent'). */
  status: string;
  /** A footer description. Can be a string or a ReactNode for rich text. */
  description: React.ReactNode;
  /** The progress percentage (0-100) for the radial bar. */
  progress: number;
  /** An icon component to display in the top-right corner. */
  icon: React.ReactNode;
  /** Optional className to merge with the default card styles. */
  className?: string;
  /** Optional Tailwind stroke class for the progress arc (defaults to stroke-primary). */
  strokeClassName?: string;
  /** Optional Tailwind stroke class for the dashed track (defaults to stroke-primary/15). */
  trackClassName?: string;
  /** Optional Tailwind class for the icon badge. */
  iconClassName?: string;
  /** Compact mode for embedding inside another card. */
  compact?: boolean;
}

export const Vo2MaxCard: React.FC<Vo2MaxCardProps> = ({
  title,
  value,
  valueSuffix = '',
  status,
  description,
  progress,
  icon,
  className,
  strokeClassName = 'stroke-primary',
  trackClassName = 'stroke-primary/15',
  iconClassName = 'bg-primary text-primary-foreground',
  compact = false,
}) => {
  const safeProgress = Math.max(0, Math.min(100, progress));
  const count = useMotionValue(0);
  const rounded = useTransform(count, (latest) => `${Math.round(latest)}${valueSuffix}`);
  const progressValue = useMotionValue(0);

  React.useEffect(() => {
    const valueAnimation = animate(count, value, {
      duration: 1.5,
      ease: [0.43, 0.13, 0.23, 0.96],
    });

    const progressAnimation = animate(progressValue, safeProgress, {
      duration: 1.5,
      ease: [0.43, 0.13, 0.23, 0.96],
    });

    return () => {
      valueAnimation.stop();
      progressAnimation.stop();
    };
  }, [value, safeProgress, count, progressValue]);

  const radius = compact ? 64 : 80;
  const svgSize = compact ? 160 : 200;
  const center = svgSize / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = useTransform(
    progressValue,
    (v) => circumference - (v / 100) * circumference,
  );

  return (
    <div
      className={cn(
        'relative flex w-full flex-col gap-3 rounded-2xl border border-border/70 bg-card p-5 text-card-foreground shadow-2xs overflow-hidden',
        className,
      )}
    >
      {/* Subtle decorative glow */}
      <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 w-48 h-48 bg-primary/10 rounded-full blur-3xl -z-10 pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
            iconClassName,
          )}
        >
          {icon}
        </div>
      </div>

      {/* Radial Progress and Value */}
      <div className={cn('relative flex w-full items-center justify-center', compact ? 'h-44' : 'h-52')}>
        <svg
          width={svgSize}
          height={svgSize}
          viewBox={`0 0 ${svgSize} ${svgSize}`}
          className="-rotate-90"
          role="progressbar"
          aria-valuenow={safeProgress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          {/* Background track */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            strokeWidth="12"
            fill="transparent"
            className={trackClassName}
            strokeDasharray="8 12"
            strokeLinecap="round"
          />
          {/* Foreground progress */}
          <motion.circle
            cx={center}
            cy={center}
            r={radius}
            strokeWidth="12"
            fill="transparent"
            className={strokeClassName}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeLinecap="round"
            style={{ strokeDashoffset }}
          />
        </svg>

        {/* Central Text Content */}
        <div className="absolute flex flex-col items-center justify-center text-center">
          <motion.span className={cn('font-bold tracking-tighter tabular-nums text-foreground', compact ? 'text-4xl' : 'text-5xl')}>
            {rounded}
          </motion.span>
          <p className={cn('font-medium text-muted-foreground', compact ? 'text-sm mt-0.5' : 'text-base mt-1')}>
            {status}
          </p>
        </div>
      </div>

      {/* Footer Description */}
      <div className="text-center text-xs text-muted-foreground">
        {description}
      </div>
    </div>
  );
};
