import { useMemo, useState } from 'react';
import { addDays, addMonths, format, parseISO } from 'date-fns';
import { BellRing, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useTasks } from '../hooks/useTasks.js';
import { calendarRange, toDateKey } from '../lib/productivity.js';
import { formatTaskDue, OPEN_STATUSES, PRIORITY_LABELS } from '../lib/tasks.js';
import { cn } from '../lib/utils.js';
import { DayView, MonthView, WeekView } from '../components/calendar/CalendarViews.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { PageHeader } from '../components/common/PageHeader.jsx';
import TaskDetails from '../components/task/TaskDetails.jsx';
import TaskForm from '../components/task/TaskForm.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card, CardDescription, CardHeader, CardTitle } from '../components/ui/card.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';

const VIEWS = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
];

const REMINDER_DAYS = 7;

function CalendarLoading({ count }) {
  return (
    <div className="grid gap-2 md:grid-cols-7" aria-busy="true">
      {Array.from({ length: count }).map((_, index) => (
        <Skeleton key={index} className="h-36 w-full rounded-xl" />
      ))}
    </div>
  );
}

function CalendarError({ error, onRetry }) {
  return (
    <Card className="p-0">
      <EmptyState
        icon={BellRing}
        title="Could not load calendar"
        description={error?.message ?? 'Something went wrong.'}
      >
        <Button variant="outline" onClick={onRetry}>
          Try again
        </Button>
      </EmptyState>
    </Card>
  );
}

export default function Calendar() {
  const [view, setView] = useState('week');
  const [cursor, setCursor] = useState(() => new Date());
  const [detailsTask, setDetailsTask] = useState(null);
  const [form, setForm] = useState({ open: false, task: null });

  const range = useMemo(() => calendarRange(view, cursor), [view, cursor]);

  const calendarParams = useMemo(
    () => ({
      dueFrom: range.start.toISOString(),
      dueTo: range.end.toISOString(),
      sort: 'dueDate',
      dir: 'asc',
      limit: 200,
    }),
    [range],
  );
  const calendarQuery = useTasks(calendarParams);
  const calendarTasks = calendarQuery.data ?? [];

  // Minute resolution keeps the reminders query key stable between renders.
  const nowMs = Math.floor(Date.now() / 60_000) * 60_000;
  const reminderParams = useMemo(
    () => ({
      status: OPEN_STATUSES,
      dueFrom: new Date(nowMs).toISOString(),
      dueTo: addDays(new Date(nowMs), REMINDER_DAYS).toISOString(),
      sort: 'dueDate',
      dir: 'asc',
      limit: 10,
    }),
    [nowMs],
  );
  const remindersQuery = useTasks(reminderParams);
  const reminderTasks = remindersQuery.data ?? [];

  const tasksByDay = useMemo(() => {
    const map = new Map();
    for (const task of calendarTasks) {
      if (!task.dueDate) continue;
      const key = toDateKey(parseISO(task.dueDate));
      const bucket = map.get(key);
      if (bucket) bucket.push(task);
      else map.set(key, [task]);
    }
    return map;
  }, [calendarTasks]);

  const todayKey = toDateKey(new Date());

  // Keep the open dialog in sync after a mutation refreshes either list.
  const liveTask = detailsTask
    ? (calendarTasks.find((task) => task._id === detailsTask._id) ??
        reminderTasks.find((task) => task._id === detailsTask._id) ??
        detailsTask)
    : null;

  const step = (direction) => {
    setCursor((current) => {
      if (view === 'day') return addDays(current, direction);
      if (view === 'week') return addDays(current, 7 * direction);
      return addMonths(current, direction);
    });
  };

  const pickDay = (day) => {
    setCursor(day);
    setView('day');
  };

  const openTask = setDetailsTask;
  const openEdit = (task) => setForm({ open: true, task });

  return (
    <>
      <PageHeader
        title="Calendar"
        description="Every deadline by day, week or month — in your local time."
        actions={
          <Button onClick={() => setForm({ open: true, task: null })}>
            <Plus />
            New task
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-0.5 rounded-xl border border-border/70 bg-card p-1 shadow-[var(--shadow-card)]">
            <Button variant="ghost" size="icon" className="size-8" aria-label="Previous" onClick={() => step(-1)}>
              <ChevronLeft />
            </Button>
            <Button variant="ghost" size="sm" className="h-8 px-2.5" onClick={() => setCursor(new Date())}>
              Today
            </Button>
            <Button variant="ghost" size="icon" className="size-8" aria-label="Next" onClick={() => step(1)}>
              <ChevronRight />
            </Button>
          </div>
          <h2
            className="truncate font-display text-[1.6rem] font-bold leading-none tracking-[-0.025em]"
            aria-live="polite"
          >
            {range.label}
          </h2>
        </div>

        <div
          className="flex items-center gap-1 rounded-lg border border-border/70 bg-card p-1 shadow-[var(--shadow-card)]"
          role="group"
          aria-label="Calendar view"
        >
          {VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={view === item.id}
              onClick={() => setView(item.id)}
              className={cn(
                'h-7 rounded-md px-3 text-xs font-medium transition-colors duration-150',
                view === item.id
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <section aria-label="Calendar">
        {view === 'day' && (
          <DayView
            tasks={calendarTasks}
            isPending={calendarQuery.isPending}
            isError={calendarQuery.isError}
            error={calendarQuery.error}
            onRetry={calendarQuery.refetch}
            onOpen={openTask}
            onEdit={openEdit}
          />
        )}

        {view === 'week' &&
          (calendarQuery.isPending ? (
            <CalendarLoading count={7} />
          ) : calendarQuery.isError ? (
            <CalendarError error={calendarQuery.error} onRetry={calendarQuery.refetch} />
          ) : (
            <WeekView
              days={range.days}
              tasksByDay={tasksByDay}
              todayKey={todayKey}
              onOpenTask={openTask}
            />
          ))}

        {view === 'month' &&
          (calendarQuery.isPending ? (
            <CalendarLoading count={range.days.length} />
          ) : calendarQuery.isError ? (
            <CalendarError error={calendarQuery.error} onRetry={calendarQuery.refetch} />
          ) : (
            <MonthView
              days={range.days}
              monthIndex={range.monthIndex}
              tasksByDay={tasksByDay}
              todayKey={todayKey}
              onOpenTask={openTask}
              onPickDay={pickDay}
            />
          ))}
      </section>

      <section aria-label="Upcoming reminders" className="mt-4">
        <Card>
          <CardHeader className="mb-3 flex-row items-center justify-between gap-2">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2">
                <BellRing className="size-4 text-primary" strokeWidth={1.9} aria-hidden="true" />
                Upcoming reminders
              </CardTitle>
              <CardDescription>Open tasks due in the next {REMINDER_DAYS} days.</CardDescription>
            </div>
          </CardHeader>

          {remindersQuery.isPending ? (
            <div className="space-y-2" aria-busy="true">
              {[0, 1, 2].map((index) => (
                <Skeleton key={index} className="h-12 w-full" />
              ))}
            </div>
          ) : remindersQuery.isError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <p className="text-muted-foreground">
                Could not load reminders. {remindersQuery.error?.message}
              </p>
              <Button variant="outline" size="sm" onClick={() => remindersQuery.refetch()}>
                Try again
              </Button>
            </div>
          ) : reminderTasks.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nothing due in the next {REMINDER_DAYS} days.
            </p>
          ) : (
            <ul className="divide-y divide-border/60">
              {reminderTasks.map((task) => {
                const due = parseISO(task.dueDate);
                const timed = task.hasDueTime !== false;
                return (
                  <li key={task._id}>
                    <button
                      type="button"
                      onClick={() => openTask(task)}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-muted/60"
                    >
                      <span className="flex size-10 shrink-0 flex-col items-center justify-center rounded-lg border border-border/70 bg-muted/40 leading-none">
                        <span className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {format(due, 'EEE')}
                        </span>
                        <span className="mt-1 text-sm font-semibold tabular-nums">
                          {format(due, 'd')}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium">{task.title}</span>
                        <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
                          {formatTaskDue(task, { dateFormat: 'd MMM' })}
                          {timed ? '' : ' · All day'}
                        </span>
                      </span>
                      <Badge tone={task.priority}>{PRIORITY_LABELS[task.priority]}</Badge>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </section>

      <TaskDetails
        task={liveTask}
        open={Boolean(detailsTask)}
        onOpenChange={(open) => !open && setDetailsTask(null)}
        onEdit={openEdit}
      />

      <TaskForm
        open={form.open}
        task={form.task}
        onOpenChange={(open) => setForm((current) => ({ ...current, open }))}
      />
    </>
  );
}
