import { useMemo } from 'react';
import { endOfDay, format, parseISO } from 'date-fns';
import { Bell, CircleAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTasks } from '../../hooks/useTasks.js';
// Two small list queries power the bell. Merge them into a dedicated endpoint if the
// notification list ever grows beyond "overdue / due today".
import { OPEN_STATUSES } from '../../lib/tasks.js';
import { Button } from '../ui/button.jsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu.jsx';

export default function Notifications() {
  const navigate = useNavigate();
  // Minute resolution keeps the query key stable without freezing the clock.
  const nowMs = Math.floor(Date.now() / 60_000) * 60_000;

  const overdueParams = useMemo(
    () => ({
      status: OPEN_STATUSES,
      dueTo: new Date(nowMs).toISOString(),
      sort: 'dueDate',
      dir: 'asc',
    }),
    [nowMs],
  );

  const laterTodayParams = useMemo(
    () => ({
      status: OPEN_STATUSES,
      dueFrom: new Date(nowMs).toISOString(),
      dueTo: endOfDay(new Date(nowMs)).toISOString(),
      sort: 'dueDate',
      dir: 'asc',
    }),
    [nowMs],
  );

  const overdue = useTasks(overdueParams);
  const laterToday = useTasks(laterTodayParams);

  const overdueTasks = overdue.data ?? [];
  const laterTasks = laterToday.data ?? [];
  const count = overdueTasks.length + laterTasks.length;

  const groups = [
    { label: 'Overdue', tasks: overdueTasks, tone: 'text-destructive' },
    { label: 'Due later today', tasks: laterTasks, tone: 'text-muted-foreground' },
  ].filter((group) => group.tasks.length > 0);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative text-muted-foreground hover:text-foreground"
          aria-label={`Notifications (${count})`}
        >
          <Bell />
          {count > 0 && (
            <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[12px] font-semibold leading-4 text-destructive-foreground ring-2 ring-background">
              {count > 9 ? '9+' : count}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-80">
        <div className="flex items-center justify-between px-2.5 py-2">
          <p className="text-sm font-semibold">Notifications</p>
          <span className="text-xs text-muted-foreground">
            {count === 0 ? 'All clear' : `${count} open`}
          </span>
        </div>
        <DropdownMenuSeparator />

        {groups.length === 0 && (
          <p className="px-4 py-7 text-center text-[13px] leading-relaxed text-muted-foreground">
            Nothing is overdue and nothing else is due today.
          </p>
        )}

        {groups.map(({ label, tasks, tone }) => (
          <div key={label} className="py-1">
            <p className="flex items-center justify-between px-2.5 py-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              <span>{label}</span>
              <span className="tabular-nums">{tasks.length}</span>
            </p>
            {tasks.slice(0, 4).map((task) => (
              <DropdownMenuItem
                key={task._id}
                onSelect={() => navigate('/my-day')}
                className="items-start"
              >
                <CircleAlert className={`mt-0.5 size-3.5 shrink-0 ${tone}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{task.title}</span>
                  {task.dueDate && (
                    <span className="block text-xs text-muted-foreground">
                      {format(parseISO(task.dueDate), 'd MMM, HH:mm')}
                    </span>
                  )}
                </span>
              </DropdownMenuItem>
            ))}
            {tasks.length > 4 && (
              <p className="px-2.5 py-1 text-xs text-muted-foreground">+{tasks.length - 4} more</p>
            )}
          </div>
        ))}

        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate('/my-day')}>Open My Day</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
