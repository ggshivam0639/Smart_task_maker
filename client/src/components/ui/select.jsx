import { cn } from '../../lib/utils.js';

export function Select({ className, children, ...props }) {
  return (
    <select
      className={cn(
        'h-9 w-full cursor-pointer appearance-none rounded-lg border border-input bg-card bg-[url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%2716%27%20height%3D%2716%27%20viewBox%3D%270%200%2024%2024%27%20fill%3D%27none%27%20stroke%3D%27%23808f89%27%20stroke-width%3D%272%27%20stroke-linecap%3D%27round%27%20stroke-linejoin%3D%27round%27%3E%3Cpath%20d%3D%27m6%209%206%206%206-6%27%2F%3E%3C%2Fsvg%3E")] bg-[length:16px_16px] bg-[right_0.6rem_center] bg-no-repeat py-0 pl-3 pr-8 text-sm text-foreground shadow-xs transition-[border-color,box-shadow] duration-150',
        'hover:border-muted-foreground/45',
        'focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/20',
        'disabled:cursor-not-allowed disabled:bg-muted/60 disabled:opacity-60',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}
