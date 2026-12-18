import { cn } from '../../lib/utils.js';

export function Label({ className, ...props }) {
  return (
    <label
      className={cn('text-[13px] font-semibold leading-none tracking-[-0.005em] text-foreground', className)}
      {...props}
    />
  );
}
