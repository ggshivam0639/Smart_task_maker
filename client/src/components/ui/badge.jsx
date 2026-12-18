import { cn } from '../../lib/utils.js';

const tones = {
  neutral: 'bg-muted text-muted-foreground ring-border/70',
  low: 'bg-sky-500/10 text-sky-700 ring-sky-600/15 dark:text-sky-300 dark:ring-sky-300/15',
  medium:
    'bg-amber-500/12 text-amber-800 ring-amber-600/15 dark:text-amber-300 dark:ring-amber-300/15',
  high: 'bg-orange-500/12 text-orange-800 ring-orange-600/15 dark:text-orange-300 dark:ring-orange-300/15',
  urgent: 'bg-red-500/10 text-red-700 ring-red-600/15 dark:text-red-300 dark:ring-red-300/15',
  success:
    'bg-emerald-500/10 text-emerald-700 ring-emerald-600/15 dark:text-emerald-300 dark:ring-emerald-300/15',
  info: 'bg-blue-500/10 text-blue-700 ring-blue-600/15 dark:text-blue-300 dark:ring-blue-300/15',
};

export function Badge({ tone = 'neutral', className, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-semibold leading-4 ring-1 ring-inset',
        tones[tone] ?? tones.neutral,
        className,
      )}
      {...props}
    />
  );
}
