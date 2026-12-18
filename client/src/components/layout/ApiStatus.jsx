import { useHealth } from '../../hooks/useHealth.js';
import { cn } from '../../lib/utils.js';
import { Skeleton } from '../ui/skeleton.jsx';

export default function ApiStatus() {
  const { isPending, isError, error } = useHealth();

  if (isPending) return <Skeleton className="h-7 w-28 rounded-full" />;

  return (
    <div
      className={cn(
        'flex items-center gap-2 whitespace-nowrap rounded-full border border-border/70 bg-card/60 px-2.5 py-1.5 text-[12px] font-medium',
        isError ? 'text-destructive' : 'text-muted-foreground',
      )}
      title={isError ? error?.message : 'Backend health check succeeded'}
    >
      <span
        className={cn('size-1.5 rounded-full', isError ? 'bg-destructive' : 'bg-emerald-500')}
        aria-hidden="true"
      />
      {isError ? 'API offline' : 'API connected'}
    </div>
  );
}
