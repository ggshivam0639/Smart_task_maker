import { useState } from 'react';
import { format } from 'date-fns';
import { Plus, Target, Trash2 } from 'lucide-react';
import { useHabitActions, useHabits } from '../../hooks/useProductivity.js';
import { toDateKey, weekRange } from '../../lib/productivity.js';
import { cn } from '../../lib/utils.js';
import ConfirmDialog from '../common/ConfirmDialog.jsx';
import { EmptyState } from '../common/EmptyState.jsx';
import { Button } from '../ui/button.jsx';
import { Card, CardDescription, CardHeader, CardTitle } from '../ui/card.jsx';
import { Input } from '../ui/input.jsx';
import { Skeleton } from '../ui/skeleton.jsx';

export default function HabitTracker() {
  const [draft, setDraft] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { start, end, days, label } = weekRange(new Date());
  const { data: habits = [], isPending, isError, error, refetch } = useHabits({
    from: toDateKey(start),
    to: toDateKey(end),
  });
  const { create, setCheckin, remove } = useHabitActions();

  const onSubmit = (event) => {
    event.preventDefault();
    const name = draft.trim();
    if (!name || create.isPending) return;
    create.mutate(name, { onSuccess: () => setDraft('') });
  };

  return (
    <Card className="flex flex-col">
      <CardHeader className="mb-4">
        <CardTitle className="flex items-center gap-2.5">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary/[0.08] text-primary ring-1 ring-inset ring-primary/10">
            <Target className="size-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
          Habit tracker
        </CardTitle>
        <CardDescription>Check off each habit for the week of {label}.</CardDescription>
      </CardHeader>

      <form onSubmit={onSubmit} className="mb-4 flex gap-2">
        <label htmlFor="new-habit" className="sr-only">
          New habit
        </label>
        <Input
          id="new-habit"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Add a habit, e.g. Read 20 pages"
          maxLength={80}
          className="h-9"
        />
        <Button type="submit" variant="outline" disabled={!draft.trim() || create.isPending}>
          <Plus aria-hidden="true" />
          Add
        </Button>
      </form>

      {isPending && (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      )}

      {isError && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Could not load habits.</p>
          <p className="text-xs text-muted-foreground">{error?.message}</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      )}

      {!isPending && !isError && habits.length === 0 && (
        <EmptyState
          icon={Target}
          title="No habits yet"
          description="Add a habit above and check it off each day."
          className="py-10"
        />
      )}

      {habits.length > 0 && (
        <ul className="divide-y divide-border/60">
          {habits.map((habit) => {
            const checked = new Set(habit.checkins);
            const doneThisWeek = days.filter((day) => checked.has(toDateKey(day))).length;

            return (
              <li key={habit._id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3.5 first:pt-0 last:pb-0">
                <div className="min-w-28 flex-1">
                  <p className="truncate text-[13.5px] font-medium">{habit.name}</p>
                  <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                    {doneThisWeek}/{days.length} this week
                  </p>
                </div>

                <div
                  className="flex items-center gap-1"
                  role="group"
                  aria-label={`Check-ins for ${habit.name}`}
                >
                  {days.map((day) => {
                    const key = toDateKey(day);
                    const isChecked = checked.has(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={isChecked}
                        aria-label={`${habit.name} on ${format(day, 'EEE d MMM')}`}
                        onClick={() =>
                          setCheckin.mutate({ id: habit._id, date: key, done: !isChecked })
                        }
                        className={cn(
                          'flex h-11 w-9 flex-col items-center justify-center rounded-lg border text-[12px] font-medium leading-tight transition-colors duration-150 sm:h-10 sm:w-10',
                          isChecked
                            ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                            : 'border-border/70 bg-background/50 text-muted-foreground hover:border-input hover:bg-card hover:text-foreground',
                        )}
                      >
                        <span aria-hidden="true" className="uppercase opacity-80">
                          {format(day, 'EEEEE')}
                        </span>
                        <span aria-hidden="true" className="mt-0.5 text-xs tabular-nums">
                          {format(day, 'd')}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  aria-label={`Delete habit ${habit.name}`}
                  onClick={() => setDeleteTarget(habit)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete habit?"
        description={
          deleteTarget
            ? `"${deleteTarget.name}" and its check-in history will be permanently deleted.`
            : ''
        }
        pending={remove.isPending}
        onConfirm={() => {
          if (deleteTarget) remove.mutate(deleteTarget._id);
          setDeleteTarget(null);
        }}
      />
    </Card>
  );
}
