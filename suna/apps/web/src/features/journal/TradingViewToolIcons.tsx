import React from 'react';

type IconProps = {
  className?: string;
};

/**
 * Exact TradingView Advanced Chart left-toolbar SVG icons (28x28 viewBox, 1.3px stroke).
 */

export function TvCrosshairIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M14 3.5V10.5M14 17.5V24.5M3.5 14H10.5M17.5 14H24.5"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function TvTrendLineIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path d="M7.7 20.3L20.3 7.7" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      <circle cx="6.2" cy="21.8" r="2.1" stroke="currentColor" strokeWidth="1.35" />
      <circle cx="21.8" cy="6.2" r="2.1" stroke="currentColor" strokeWidth="1.35" />
    </svg>
  );
}

export function TvFibRetracementIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path d="M5 7H18.5M5 11.7H23M5 16.3H23M9.5 21H23" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      <circle cx="20.7" cy="7" r="2" stroke="currentColor" strokeWidth="1.35" />
      <circle cx="7.3" cy="21" r="2" stroke="currentColor" strokeWidth="1.35" />
    </svg>
  );
}

export function TvPatternsIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M6.8 19.6L9.4 9.5L13.6 13.5L20.6 9.1M9.4 9.5L19.6 18.8M6.8 19.6L13.6 13.5M13.6 13.5L19.6 18.8M20.6 9.1L19.6 18.8"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <circle cx="6.2" cy="20.5" r="1.8" fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeWidth="1.25" />
      <circle cx="9.2" cy="8.4" r="1.8" fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeWidth="1.25" />
      <circle cx="13.6" cy="13.5" r="1.6" fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeWidth="1.25" />
      <circle cx="21.2" cy="8.4" r="1.8" fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeWidth="1.25" />
      <circle cx="20.2" cy="19.7" r="1.8" fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeWidth="1.25" />
    </svg>
  );
}

export function TvPositionIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path d="M8.5 8H22.5M5.5 14H22.5M8.5 20H22.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="6.5" cy="8" r="1.9" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="6.5" cy="20" r="1.9" stroke="currentColor" strokeWidth="1.3" />
      <path d="M12.5 11.2V16.8H16" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function TvBrushIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M15.8 14.2L22.5 7.5C23.1 6.9 23.1 5.9 22.5 5.3C21.9 4.7 20.9 4.7 20.3 5.3L13.6 12"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 12C11 11.8 9.2 13.4 8.7 15.8C8.3 17.8 7 19.3 5 20.2C7.4 21.5 11.3 21.6 13.8 19.6C15.5 18.2 16 16.1 15.7 14.2L13.5 12Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TvTextIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M8.5 9V7H19.5V9M14 7V21M11.5 21H16.5"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TvArrowIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path d="M7 21L21 7M21 7H13.5M21 7V14.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function TvRectIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="7.5" width="16" height="13" rx="1.2" stroke="currentColor" strokeWidth="1.35" />
    </svg>
  );
}

export function TvCircleIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <circle cx="14" cy="14" r="7.5" stroke="currentColor" strokeWidth="1.35" />
    </svg>
  );
}

export function TvRangeIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path d="M6 6V22M22 6V22" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      <path
        d="M14 9.2L15.3 12.7L18.8 14L15.3 15.3L14 18.8L12.7 15.3L9.2 14L12.7 12.7L14 9.2Z"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TvMeasureIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M18.3 5.7L22.3 9.7L9.7 22.3L5.7 18.3L18.3 5.7Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path
        d="M15.6 8.4L17.4 10.2M13 11L14.5 12.5M10.4 13.6L12.2 15.4M7.8 16.2L9.3 17.7"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function TvZoomInIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <circle cx="12.5" cy="12.5" r="6.5" stroke="currentColor" strokeWidth="1.35" />
      <path d="M17.3 17.3L22.5 22.5M12.5 9.8V15.2M9.8 12.5H15.2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
    </svg>
  );
}

export function TvZoomOutIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <circle cx="12.5" cy="12.5" r="6.5" stroke="currentColor" strokeWidth="1.35" />
      <path d="M17.3 17.3L22.5 22.5M9.8 12.5H15.2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
    </svg>
  );
}

export function TvMagnetIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M8.5 7V15C8.5 18.04 10.96 20.5 14 20.5C17.04 20.5 19.5 18.04 19.5 15V7H16.2V15C16.2 16.22 15.22 17.2 14 17.2C12.78 17.2 11.8 16.22 11.8 15V7H8.5Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path d="M8.5 10.2H11.8M16.2 10.2H19.5" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

export function TvStayInDrawingIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M6.5 17.5L15.8 8.2L19.3 11.7L10 21H6.5V17.5Z"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path d="M13.8 10.2L17.3 13.7" stroke="currentColor" strokeWidth="1.25" />
      <rect x="16.5" y="17.2" width="5.5" height="4.5" rx="0.9" stroke="currentColor" strokeWidth="1.25" />
      <path d="M17.8 17.2V15.8C17.8 14.97 18.47 14.3 19.3 14.3C20.13 14.3 20.8 14.97 20.8 15.8V17.2" stroke="currentColor" strokeWidth="1.25" />
    </svg>
  );
}

export function TvLockIcon({ className, locked }: IconProps & { locked?: boolean }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="12.5" width="12" height="9" rx="1.6" stroke="currentColor" strokeWidth="1.35" />
      {locked ? (
        <path d="M10.5 12.5V9.5C10.5 7.57 12.07 6 14 6C15.93 6 17.5 7.57 17.5 9.5V12.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      ) : (
        <path d="M10.5 12.5V9.5C10.5 7.57 12.07 6 14 6C15.65 6 17.04 7.15 17.4 8.7" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      )}
      <circle cx="14" cy="17" r="1.1" fill="currentColor" />
    </svg>
  );
}

export function TvHideDrawingsIcon({ className, hidden }: IconProps & { hidden?: boolean }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.5 14C6.8 9.8 10.1 8 14 8C17.9 8 21.2 9.8 23.5 14C21.2 18.2 17.9 20 14 20C10.1 20 6.8 18.2 4.5 14Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <circle cx="14" cy="14" r="2.7" stroke="currentColor" strokeWidth="1.35" />
      {hidden && <path d="M6 22L22 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />}
    </svg>
  );
}

export function TvTrashIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path d="M6.5 8.5H21.5M11 8.5V6.5C11 5.95 11.45 5.5 12 5.5H16C16.55 5.5 17 5.95 17 6.5V8.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      <path d="M8.5 8.5L9.5 21.5C9.55 22.05 10 22.5 10.55 22.5H17.45C18 22.5 18.45 22.05 18.5 21.5L19.5 8.5" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
      <path d="M12 12V19M16 12V19" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  );
}
