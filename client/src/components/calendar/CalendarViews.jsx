import { format, parseISO } from 'date-fns';
import { WEEKDAY_LABELS, toDateKey } from '../../lib/productivity.js';
import { formatTaskDue, isOverdue } from '../../lib/tasks.js';
import { cn } from '../../lib/utils.js';
import TaskList from '../task/TaskList.jsx';

const PRIORITY_DOT = {
  low: 'bg-sky-500',
  medium: 'bg-amber-500',
  high: 'bg-orange-500',
  urgent: 'bg-red-500',
};

const MAX_MONTH_CHIPS = 3;

function TaskChip({ task, onOpen }) {
  const done = task.status === 'completed';
  const overdue = isOverdue(task);
  const dueLabel = formatTaskDue(task, { dateFormat: 'd MMM' });

  return (
    <button
      type="button"
      onClick={() => onOpen(task)}
      title={`${task.title} · ${dueLabel}`}
      className={cn(
        'flex w-full items-center gap-1.5 rounded-md border border-transparent px-1.5 py-1 text-left text-xs leading-4 transition-colors',
        overdue && !done
          ? 'border-destructive/15 bg-destructive/10 text-destructive hover:bg-destructive/15'
          : 'bg-muted/70 hover:border-border hover:bg-muted',
        done && 'text-muted-foreground line-through opacity-80',
      )}
    >
      <span
        className={cn('size-1.5 shrink-0 rounded-full', PRIORITY_DOT[task.priority])}
        aria-hidden="true"
      />
      {task.hasDueTime !== false && (
        <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">
          {format(parseISO(task.dueDate), 'HH:mm')}
        </span>
      )}
      <span className="truncate">{task.title}</span>
    </button>
  );
}

export function DayView({ tasks, isPending, isError, error, onRetry, onOpen, onEdit }) {
  return (
    <TaskList
      tasks={tasks}
      isPending={isPending}
      isError={isError}
      error={error}
      onRetry={onRetry}
      onOpen={onOpen}
      onEdit={onEdit}
      emptyTitle="Nothing due on this day"
      emptyDescription="Pick another day or create a task with a due date."
    />
  );
}

export function WeekView({ days, tasksByDay, todayKey, onOpenTask }) {
  return (
    <div className="grid gap-2 md:grid-cols-7">
      {days.map((day) => {
        const key = toDateKey(day);
        const dayTasks = tasksByDay.get(key) ?? [];
        const isToday = key === todayKey;

        return (
          <div
            key={key}
            className={cn(
              'flex min-h-36 flex-col rounded-xl border bg-card p-2 shadow-[var(--shadow-card)]',
              isToday && 'border-primary/40 ring-1 ring-primary/15',
            )}
          >
            <div
              className={cn(
                'mb-2 flex items-center justify-between gap-1 border-b border-border/60 pb-2',
                isToday ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <span className="text-[12px] font-semibold uppercase tracking-[0.12em]">
                {format(day, 'EEE')}
              </span>
              <span
                className={cn(
                  'flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
                  isToday ? 'bg-primary text-primary-foreground' : 'text-foreground',
                )}
              >
                {format(day, 'd')}
              </span>
            </div>
            <div className="flex flex-1 flex-col gap-1">
              {dayTasks.length === 0 ? (
                <span className="px-1 text-[12px] text-muted-foreground/50" aria-hidden="true">
                  —
                </span>
              ) : (
                dayTasks.map((task) => <TaskChip key={task._id} task={task} onOpen={onOpenTask} />)
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function MonthView({ days, monthIndex, tasksByDay, todayKey, onOpenTask, onPickDay }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-[var(--shadow-card)]">
      <div className="grid grid-cols-7 border-b border-border/70 bg-muted/35">
        {WEEKDAY_LABELS.map((label) => (
          <p
            key={label}
            className="px-2 py-2 text-center text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
          >
            {label}
          </p>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-px bg-border/60">
        {days.map((day) => {
          const key = toDateKey(day);
          const dayTasks = tasksByDay.get(key) ?? [];
          const inMonth = day.getMonth() === monthIndex;
          const isToday = key === todayKey;

          return (
            <div
              key={key}
              className={cn(
                'flex min-h-24 flex-col gap-1 p-1.5 sm:min-h-28 sm:p-2',
                inMonth ? 'bg-card' : 'bg-muted/30',
                isToday && 'bg-primary/[0.035]',
              )}
            >
              <button
                type="button"
                onClick={() => onPickDay(day)}
                aria-label={`Open ${format(day, 'EEEE d MMMM yyyy')}`}
                className={cn(
                  'flex size-6 items-center justify-center self-start rounded-full text-xs font-medium tabular-nums transition-colors hover:bg-muted',
                  isToday
                    ? 'bg-primary font-semibold text-primary-foreground hover:bg-primary/90'
                    : inMonth
                      ? 'text-foreground'
                      : 'text-muted-foreground/60',
                )}
              >
                {format(day, 'd')}
              </button>

              {dayTasks.slice(0, MAX_MONTH_CHIPS).map((task) => (
                <TaskChip key={task._id} task={task} onOpen={onOpenTask} />
              ))}

              {dayTasks.length > MAX_MONTH_CHIPS && (
                <button
                  type="button"
                  onClick={() => onPickDay(day)}
                  className="px-1 text-left text-[12px] font-medium text-primary hover:underline"
                >
                  +{dayTasks.length - MAX_MONTH_CHIPS} more
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
