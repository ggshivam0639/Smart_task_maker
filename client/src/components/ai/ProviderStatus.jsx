import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

/**
 * Honest AI availability banner. The API decides the state, so the UI never presents
 * deterministic stub output as a live model and never receives provider credentials.
 */
export default function ProviderStatus({ query }) {
  if (query.isPending) return null;

  if (query.isError) {
    return (
      <div className="border-b border-border/70 bg-muted/20 px-3.5 py-2.5 sm:px-4" role="status">
        <p className="flex items-start gap-2 text-[12.5px] leading-relaxed text-muted-foreground">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>
            Could not load AI provider status. Each reply still shows whether it came from the demo
            provider. You can keep using the Assistant.
          </span>
        </p>
      </div>
    );
  }

  const status = query.data;
  const live = status?.live;
  const Icon = live ? CheckCircle2 : status?.mode === 'unconfigured' ? AlertCircle : Info;
  const title = live
    ? `Live AI${status.model ? ` · ${status.model}` : ''}`
    : status?.mode === 'unconfigured'
      ? 'Live AI not configured'
      : 'Demo mode';

  return (
    <section
      aria-label="AI provider status"
      className={
        live
          ? 'border-b border-success/25 bg-success/[0.06] px-3.5 py-2.5 sm:px-4'
          : 'border-b border-warning/25 bg-warning/[0.07] px-3.5 py-2.5 sm:px-4'
      }
    >
      <div className="flex items-start gap-2">
        <Icon
          className={
            live
              ? 'mt-0.5 size-4 shrink-0 text-success'
              : status?.mode === 'unconfigured'
                ? 'mt-0.5 size-4 shrink-0 text-destructive'
                : 'mt-0.5 size-4 shrink-0 text-warning'
          }
          aria-hidden="true"
        />
        <div className="min-w-0 space-y-0.5 text-[12.5px] leading-relaxed">
          <p>
            <span className="font-semibold text-foreground">{title}</span>
            {live && status.provider && (
              <span className="text-muted-foreground"> · {status.provider}</span>
            )}
          </p>
          <p className="text-muted-foreground">{status?.message}</p>
          {!live && status?.setup && (
            <p className="text-muted-foreground">
              <span className="font-medium text-foreground/80">Setup:</span> {status.setup}
            </p>
          )}
          {live && (
            <p className="text-muted-foreground">
              Credentials stay on the server and are never sent to this browser.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
