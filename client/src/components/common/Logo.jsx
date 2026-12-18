import { cn } from '../../lib/utils.js';

/** Original STM symbol: ordered task markers, a rising checkmark and an amber signal. */
export function LogoMark({ className, inverse = false }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={cn('size-8 shrink-0', inverse && 'stm-mark-inverse', className)}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="2" y="2" width="60" height="60" rx="17" fill="var(--brand-mark)" />
      <circle cx="15.5" cy="19" r="2.7" fill="var(--brand-on-mark)" fillOpacity=".58" />
      <circle cx="15.5" cy="32" r="2.7" fill="var(--brand-on-mark)" fillOpacity=".9" />
      <circle cx="15.5" cy="45" r="2.7" fill="var(--brand-on-mark)" fillOpacity=".58" />
      <path
        d="M22 33 31 42 47 22"
        fill="none"
        stroke="var(--brand-on-mark)"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="36"
        y="45"
        width="15"
        height="5.5"
        rx="2.75"
        fill="var(--brand-on-mark)"
        fillOpacity=".5"
      />
      <circle cx="51" cy="13.5" r="3.2" fill="var(--brand-dot)" />
    </svg>
  );
}
