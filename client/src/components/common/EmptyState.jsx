import { cn } from '../../lib/utils.js';

export function EmptyState({ icon: Icon, title, description, children, className }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 px-6 py-12 text-center',
        className,
      )}
    >
      {Icon && (
        <div className="flex size-11 items-center justify-center rounded-xl border border-border/80 bg-card text-primary shadow-[var(--shadow-card)]">
          <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </div>
      )}
      <div className="space-y-1">
        <p className="text-[15px] font-semibold tracking-[-0.01em]">{title}</p>
        {description && (
          <p className="mx-auto max-w-sm text-[13px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}
