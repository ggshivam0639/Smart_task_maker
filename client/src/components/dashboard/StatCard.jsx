import { cn } from '../../lib/utils.js';
import { Skeleton } from '../ui/skeleton.jsx';

const tones = {
  default: 'bg-primary/[0.08] text-primary ring-primary/10',
  warning: 'bg-amber-500/10 text-amber-700 ring-amber-600/10 dark:text-amber-300',
  danger: 'bg-red-500/10 text-red-700 ring-red-600/10 dark:text-red-300',
  success: 'bg-emerald-500/10 text-emerald-700 ring-emerald-600/10 dark:text-emerald-300',
};

/** A single metric cell; the dashboard groups several of these into one bordered surface. */
export default function StatCard({ label, value, hint, icon: Icon, tone = 'default', isPending }) {
  return (
    <div className="flex h-full items-start justify-between gap-3 bg-card p-4 transition-colors duration-150 sm:p-5">
      <div className="min-w-0">
        <p className="text-[12px] font-semibold uppercase tracking-[0.09em] text-muted-foreground">
          {label}
        </p>
        {isPending ? (
          <Skeleton className="mt-2.5 h-7 w-14" />
        ) : (
          <p className="mt-1.5 text-[1.75rem] font-bold leading-none tracking-[-0.03em] tabular-nums">
            {value ?? '—'}
          </p>
        )}
        {hint && <p className="mt-2 text-xs leading-snug text-muted-foreground">{hint}</p>}
      </div>
      {Icon && (
        <span
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset',
            tones[tone] ?? tones.default,
          )}
        >
          <Icon className="size-4" strokeWidth={1.9} aria-hidden="true" />
        </span>
      )}
    </div>
  );
}
