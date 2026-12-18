import { Check } from 'lucide-react';
import { Card } from '../ui/card.jsx';

const HIGHLIGHTS = [
  'Plan your day with tasks, deadlines and recurring routines.',
  'Write notes and documents in a calm, focused studio.',
  'Turn ideas into structured actions with an assistant that asks first.',
];

export default function AuthShell({ title, description, children, footer }) {
  return (
    <div className="relative isolate min-h-screen overflow-hidden">
      <div className="auth-backdrop pointer-events-none fixed inset-0 -z-10" aria-hidden="true" />
      <div className="mx-auto flex min-h-screen w-full max-w-6xl items-center p-4 sm:p-6 lg:p-8">
      <div className="grid w-full gap-6 lg:grid-cols-[1.05fr_1fr] lg:items-stretch">
        <aside className="relative hidden min-h-[calc(100vh-4rem)] flex-col justify-between overflow-hidden rounded-2xl bg-[var(--brand-surface)] p-10 text-[var(--brand-surface-foreground)] lg:flex">
          <img
            src="/brand/stm-logo-inverse.svg"
            alt="Smart Task Maker"
            width="332"
            height="64"
            className="h-14 w-auto self-start"
          />

          <div className="max-w-md">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/75">
              Your private workspace
            </p>
            <p className="mt-4 font-display text-[2.35rem] font-bold leading-[1.14] tracking-[-0.03em] xl:text-[2.6rem]">
              Plan smarter. Work better. Achieve more.
            </p>
            <ul className="mt-8 space-y-3">
              {HIGHLIGHTS.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm leading-relaxed text-white/90">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-white/15">
                    <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-white/65">
            Tasks · Notes · Documents · Calendar · Productivity · Assistant
          </p>
        </aside>

        <main className="flex flex-col items-center justify-center px-2 py-6 sm:px-8">
          <div className="mb-6 flex items-center justify-center">
            <img
              src="/brand/stm-logo.svg"
              alt="Smart Task Maker"
              width="332"
              height="64"
              className="h-12 w-auto dark:hidden"
            />
            <img
              src="/brand/stm-logo-dark.svg"
              alt="Smart Task Maker"
              width="332"
              height="64"
              className="hidden h-12 w-auto dark:block"
            />
          </div>

          <Card className="w-full max-w-sm rounded-2xl p-6 shadow-[var(--shadow-pop)] sm:p-8">
            <h1 className="font-display text-[1.85rem] font-bold leading-tight tracking-[-0.03em]">
              {title}
            </h1>
            {description && (
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
            )}
            <div className="mt-6">{children}</div>
          </Card>

          {footer && (
            <div className="mt-5 text-center text-sm text-muted-foreground">{footer}</div>
          )}
        </main>
      </div>
      </div>
    </div>
  );
}
