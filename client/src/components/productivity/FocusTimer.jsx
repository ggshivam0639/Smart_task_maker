import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { useLogFocusSession } from '../../hooks/useProductivity.js';
import {
  formatClock,
  loadTimer,
  saveTimer,
  TIMER_PRESETS,
} from '../../lib/productivity.js';
import { Button } from '../ui/button.jsx';
import { Card, CardDescription, CardHeader, CardTitle } from '../ui/card.jsx';

export default function FocusTimer() {
  const [timer, setTimer] = useState(loadTimer);
  const { mutate: logSession } = useLogFocusSession();
  // The mutation result object is recreated every render; keep the stable mutate in a ref
  // so the countdown interval is only rebuilt when the timer itself changes.
  const logSessionRef = useRef(logSession);
  logSessionRef.current = logSession;

  useEffect(() => {
    saveTimer(timer);
  }, [timer]);

  useEffect(() => {
    if (timer.endsAt == null) return undefined;
    const { endsAt, minutes } = timer;
    let active = true;

    const tick = () => {
      if (!active) return;
      const left = Math.ceil((endsAt - Date.now()) / 1000);
      if (left <= 0) {
        active = false;
        setTimer({ minutes, remaining: minutes * 60, endsAt: null });
        logSessionRef.current(minutes);
        return;
      }
      setTimer((current) => (current.remaining === left ? current : { ...current, remaining: left }));
    };

    tick();
    const id = setInterval(tick, 250);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [timer.endsAt, timer.minutes]);

  const running = timer.endsAt != null;
  const paused = !running && timer.remaining < timer.minutes * 60;

  const selectPreset = (minutes) =>
    setTimer({ minutes, remaining: minutes * 60, endsAt: null });

  const toggle = () => {
    if (running) {
      const left = Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000));
      setTimer({ minutes: timer.minutes, remaining: left, endsAt: null });
      return;
    }
    const remaining = timer.remaining > 0 ? timer.remaining : timer.minutes * 60;
    setTimer({ minutes: timer.minutes, remaining, endsAt: Date.now() + remaining * 1000 });
  };

  const reset = () =>
    setTimer({ minutes: timer.minutes, remaining: timer.minutes * 60, endsAt: null });

  return (
    <Card className="flex flex-col">
      <CardHeader className="mb-5">
        <CardTitle className="flex items-center gap-2.5">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary/[0.08] text-primary ring-1 ring-inset ring-primary/10">
            <Timer className="size-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
          Focus timer
        </CardTitle>
        <CardDescription>Finished sessions are saved to your weekly report.</CardDescription>
      </CardHeader>

      <div className="flex flex-1 flex-col gap-4">
        <div
          className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl border border-border/70 bg-muted/40 p-1"
          role="group"
          aria-label="Timer length"
        >
          {TIMER_PRESETS.map((minutes) => (
            <Button
              key={minutes}
              size="sm"
              variant={timer.minutes === minutes ? 'default' : 'ghost'}
              aria-pressed={timer.minutes === minutes}
              onClick={() => selectPreset(minutes)}
              className="h-8 rounded-lg px-3 text-xs"
            >
              {minutes} min
            </Button>
          ))}
        </div>

        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-border/60 bg-muted/25 px-4 py-8">
          <p
            role="timer"
            aria-label="Time remaining"
            className="text-center text-6xl font-semibold leading-none tracking-[-0.035em] tabular-nums sm:text-7xl"
          >
            {formatClock(timer.remaining)}
          </p>

          <div className="mt-7 flex justify-center gap-2">
            <Button onClick={toggle} className="min-w-24">
              {running ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              {running ? 'Pause' : paused ? 'Resume' : 'Start'}
            </Button>
            <Button variant="outline" onClick={reset}>
              <RotateCcw aria-hidden="true" />
              Reset
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
