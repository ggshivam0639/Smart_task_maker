import { Loader2 } from 'lucide-react';

export default function FullPageLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background px-6">
      <div role="status" aria-live="polite" className="flex flex-col items-center gap-4">
        <img
          src="/brand/stm-logo.svg"
          alt="Smart Task Maker"
          width="332"
          height="64"
          className="h-14 w-auto dark:hidden"
        />
        <img
          src="/brand/stm-logo-dark.svg"
          alt="Smart Task Maker"
          width="332"
          height="64"
          className="hidden h-14 w-auto dark:block"
        />
        <div className="h-1 w-36 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div className="h-full w-1/2 animate-[progress-slide_1.2s_ease-in-out_infinite] rounded-full bg-primary" />
        </div>
        <p className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          Loading your workspace
        </p>
      </div>
    </div>
  );
}
