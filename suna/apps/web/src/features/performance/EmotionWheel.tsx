'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { cn } from '@kortix/ui';

export interface EmotionSegment {
  id: string;
  label: string;
  value: number;
  maxValue?: number;
  fillRatio?: number;
  color?: string;
}

export interface EmotionWheelProps extends React.HTMLAttributes<HTMLDivElement> {
  segments?: EmotionSegment[];
  maxValue?: number;
  size?: number;
  className?: string;
  activeId?: string | null;
  defaultActiveId?: string | null;
  onSegmentSelect?: (segment: EmotionSegment | null) => void;
  onSegmentHover?: (segment: EmotionSegment | null) => void;
}

export const DEFAULT_EMOTION_SEGMENTS: EmotionSegment[] = [
  { id: 'disciplined', label: 'Disciplined', value: 0 },
  { id: 'focused', label: 'Focused', value: 0 },
  { id: 'confident', label: 'Confident', value: 0 },
  { id: 'patient', label: 'Patient', value: 0 },
  { id: 'fomo', label: 'FOMO', value: 0 },
  { id: 'fear', label: 'Fear', value: 0 },
  { id: 'anger', label: 'Revenge', value: 0 },
  { id: 'hesitation', label: 'Hesitation', value: 0 },
];

const SIZE = 320;
const CX = SIZE / 2;
const CY = SIZE / 2;
const R_IN = 26;
const R_OUT = 146;
const R_MAX_FILL = 138;
const LABEL_R = 104;

const smoothstep = (min: number, max: number, value: number) => {
  const x = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return x * x * (3 - 2 * x);
};

const hash = (x: number, y: number) => {
  const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return h - Math.floor(h);
};

function traceRoundedSector(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rIn: number,
  rOut: number,
  aStart: number,
  aEnd: number,
  cr: number,
) {
  const sweep = aEnd - aStart;
  if (sweep <= 0.01 || rOut <= rIn + 2) return;
  const maxCr = Math.min(cr, (rOut - rIn) / 2.2, (sweep * rIn) / 2.2);
  const aStartIn = aStart + maxCr / rIn;
  const aEndIn = aEnd - maxCr / rIn;
  const aStartOut = aStart + maxCr / rOut;
  const aEndOut = aEnd - maxCr / rOut;

  ctx.beginPath();
  ctx.moveTo(cx + rIn * Math.cos(aStartIn), cy + rIn * Math.sin(aStartIn));
  ctx.arc(cx, cy, rIn, aStartIn, aEndIn);
  ctx.arcTo(
    cx + rIn * Math.cos(aEnd),
    cy + rIn * Math.sin(aEnd),
    cx + rOut * Math.cos(aEnd),
    cy + rOut * Math.sin(aEnd),
    maxCr,
  );
  ctx.arcTo(
    cx + rOut * Math.cos(aEnd),
    cy + rOut * Math.sin(aEnd),
    cx + rOut * Math.cos(aEndOut),
    cy + rOut * Math.sin(aEndOut),
    maxCr,
  );
  ctx.arc(cx, cy, rOut, aEndOut, aStartOut, true);
  ctx.arcTo(
    cx + rOut * Math.cos(aStart),
    cy + rOut * Math.sin(aStart),
    cx + rIn * Math.cos(aStart),
    cy + rIn * Math.sin(aStart),
    maxCr,
  );
  ctx.arcTo(
    cx + rIn * Math.cos(aStart),
    cy + rIn * Math.sin(aStart),
    cx + rIn * Math.cos(aStartIn),
    cy + rIn * Math.sin(aStartIn),
    maxCr,
  );
  ctx.closePath();
}

export const EmotionWheel: React.FC<EmotionWheelProps> = ({
  segments = DEFAULT_EMOTION_SEGMENTS,
  maxValue = 12,
  size = 280,
  className,
  activeId: controlledActiveId,
  defaultActiveId = null,
  onSegmentSelect,
  onSegmentHover,
  style,
  ...props
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(defaultActiveId);
  const [isDark, setIsDark] = useState(false);

  const selectedId = controlledActiveId !== undefined ? controlledActiveId : internalSelectedId;
  const focusedId = hoveredId ?? selectedId;

  useEffect(() => {
    const checkDark = () => setIsDark(document.documentElement.classList.contains('dark'));
    checkDark();
    const mo = new MutationObserver(checkDark);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    return () => mo.disconnect();
  }, []);

  const computed = useMemo(() => {
    const count = Math.max(1, segments.length);
    const step = (Math.PI * 2) / count;
    const gap = 0.055;
    return segments.map((seg, i) => {
      const aStart = -Math.PI / 2 + i * step + gap / 2;
      const aEnd = -Math.PI / 2 + (i + 1) * step - gap / 2;
      const mid = (aStart + aEnd) / 2;
      const segMax = seg.maxValue ?? maxValue;
      const ratio =
        seg.fillRatio !== undefined
          ? Math.max(0, Math.min(1, seg.fillRatio))
          : segMax > 0
            ? Math.max(0, Math.min(1, seg.value / segMax))
            : 0;
      const fillR = R_IN + ratio * (R_MAX_FILL - R_IN);
      return {
        seg,
        i,
        aStart,
        aEnd,
        mid,
        ratio,
        fillR,
        labelX: CX + LABEL_R * Math.cos(mid),
        labelY: CY + LABEL_R * Math.sin(mid),
      };
    });
  }, [segments, maxValue]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isVisibleRef = useRef(true);
  const timeRef = useRef(0);
  const stateRef = useRef({ computed, focusedId, isDark, prefersReducedMotion });
  stateRef.current = { computed, focusedId, isDark, prefersReducedMotion };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = SIZE * dpr;
    canvas.height = SIZE * dpr;

    const io = new IntersectionObserver(
      (entries) => {
        isVisibleRef.current = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.05 },
    );
    io.observe(canvas);

    let raf = 0;
    const draw = () => {
      if (!isVisibleRef.current) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { computed: items, focusedId: fId, isDark: dark, prefersReducedMotion: reduced } = stateRef.current;
      timeRef.current += reduced ? 0 : 0.025;
      const t2 = timeRef.current;

      ctx.save();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.scale(dpr, dpr);

      const cell = 5.4;
      const trackColor = dark ? '#52525b' : '#a1a1aa';
      const fillColor = dark ? '#ffffff' : '#18181b';
      const strokeTrack = dark ? 'rgba(255,255,255,0.09)' : 'rgba(24,24,27,0.08)';
      const strokeFocus = dark ? 'rgba(255,255,255,0.45)' : 'rgba(24,24,27,0.35)';

      for (const item of items) {
        const isFocused = fId === item.seg.id;
        const isDimmed = Boolean(fId && !isFocused);

        ctx.save();
        if (isFocused) {
          ctx.translate(Math.cos(item.mid) * 5, Math.sin(item.mid) * 5);
        }

        // Subtle outer track outline
        traceRoundedSector(ctx, CX, CY, R_IN, R_OUT, item.aStart, item.aEnd, 8);
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.03)' : 'rgba(24,24,27,0.025)';
        ctx.fill();
        ctx.strokeStyle = isFocused ? strokeFocus : strokeTrack;
        ctx.lineWidth = isFocused ? 1.25 : 0.85;
        ctx.stroke();

        // Dithered wavy dots inside track + active wedge
        traceRoundedSector(ctx, CX, CY, R_IN, R_OUT, item.aStart, item.aEnd, 8);
        ctx.clip();

        for (let x = CX - R_OUT; x <= CX + R_OUT; x += cell) {
          for (let y = CY - R_OUT; y <= CY + R_OUT; y += cell) {
            const dx = x - CX;
            const dy = y - CY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < R_IN - cell || dist > R_OUT + cell) continue;

            const a = Math.atan2(dy, dx);
            let normA = a - item.aStart;
            while (normA < 0) normA += Math.PI * 2;
            while (normA >= Math.PI * 2) normA -= Math.PI * 2;
            if (normA > item.aEnd - item.aStart) continue;

            const isActiveDot = item.ratio > 0.02 && dist <= item.fillR;
            const waveRaw = reduced
              ? 0
              : Math.sin(dist * 0.09 - t2) +
                Math.sin(a * 4 + t2 * 1.4) +
                Math.sin(dx * 0.04 + dy * 0.04 + t2 * 1.8);
            const wave = smoothstep(-1.5, 1.5, waveRaw);
            const jitter = hash(x, y);

            if (isActiveDot) {
              const fullness = smoothstep(0.35, 1.0, (dist - R_IN) / Math.max(1, item.fillR - R_IN));
              const dotSize =
                cell *
                ((isFocused ? 0.5 : 0.38) + 0.34 * fullness + 0.24 * wave) *
                (0.78 + 0.38 * jitter);
              ctx.globalAlpha = isFocused ? 0.95 : isDimmed ? 0.25 : 0.82;
              ctx.fillStyle = fillColor;
              ctx.fillRect(x - dotSize / 2, y - dotSize / 2, dotSize, dotSize);
            } else {
              const radialFade = smoothstep(0.1, 1.0, (dist - R_IN) / (R_OUT - R_IN));
              const dotSize =
                cell *
                ((isFocused ? 0.34 : 0.24) + 0.16 * radialFade + 0.22 * wave) *
                (0.8 + 0.35 * jitter);
              ctx.globalAlpha = isFocused ? 0.72 : isDimmed ? 0.2 : 0.52;
              ctx.fillStyle = trackColor;
              ctx.fillRect(x - dotSize / 2, y - dotSize / 2, dotSize, dotSize);
            }
          }
        }

        ctx.restore();
      }

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, []);

  const focusedSegment = useMemo(
    () => segments.find((s) => s.id === focusedId) ?? null,
    [segments, focusedId],
  );

  const handleHover = (seg: EmotionSegment | null) => {
    setHoveredId(seg?.id ?? null);
    onSegmentHover?.(seg);
  };

  const handleSelect = (seg: EmotionSegment) => {
    const nextId = selectedId === seg.id ? null : seg.id;
    if (controlledActiveId === undefined) setInternalSelectedId(nextId);
    onSegmentSelect?.(nextId ? seg : null);
  };

  const handleCanvasPointer = (e: React.MouseEvent<HTMLCanvasElement>, isClick = false) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * SIZE - CX;
    const y = ((e.clientY - rect.top) / rect.height) * SIZE - CY;
    const dist = Math.sqrt(x * x + y * y);
    if (dist < R_IN || dist > R_OUT) {
      if (!isClick) handleHover(null);
      return;
    }
    const a = Math.atan2(y, x);
    for (const item of computed) {
      let normA = a - item.aStart;
      while (normA < 0) normA += Math.PI * 2;
      while (normA >= Math.PI * 2) normA -= Math.PI * 2;
      if (normA <= item.aEnd - item.aStart) {
        if (isClick) handleSelect(item.seg);
        else handleHover(item.seg);
        return;
      }
    }
    if (!isClick) handleHover(null);
  };

  return (
    <div
      {...props}
      className={cn(
        'relative inline-flex w-full max-w-[320px] aspect-square items-center justify-center select-none',
        className,
      )}
      style={{
        ...(size ? { width: size, height: size, maxWidth: size } : {}),
        ...style,
      }}
    >
      <canvas
        ref={canvasRef}
        onMouseMove={(e) => handleCanvasPointer(e, false)}
        onMouseLeave={() => handleHover(null)}
        onClick={(e) => handleCanvasPointer(e, true)}
        className="w-full h-full block cursor-pointer"
      />

      {/* Crisp readable label pills positioned over each wedge */}
      <div className="pointer-events-none absolute inset-0">
        {computed.map(({ seg, labelX, labelY, ratio }) => {
          const isFocused = focusedId === seg.id;
          const isActive = ratio > 0.02;
          const leftPct = (labelX / SIZE) * 100;
          const topPct = (labelY / SIZE) * 100;
          return (
            <div
              key={seg.id}
              style={{ left: `${leftPct}%`, top: `${topPct}%` }}
              className={cn(
                'absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center px-1.5 py-0.5 rounded-md transition-transform',
                isActive
                  ? 'bg-background/85 backdrop-blur-[2px] border border-border/50 shadow-2xs'
                  : '',
                isFocused && 'scale-105',
              )}
            >
              <span className="text-[12px] font-sans font-semibold tabular-nums leading-tight text-foreground">
                {seg.value}
              </span>
              <span className="text-[9px] font-medium leading-tight text-muted-foreground">
                {seg.label}
              </span>
            </div>
          );
        })}
      </div>

      <AnimatePresence>
        {focusedSegment && (
          <motion.div
            key={focusedSegment.id}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-foreground text-background shadow-md ring-1 ring-border">
              <span className="text-[11px] font-sans font-semibold tabular-nums leading-none">
                {focusedSegment.value}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default EmotionWheel;
