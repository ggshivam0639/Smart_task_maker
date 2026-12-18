import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleAlert,
  Clock3,
  FileText,
  ListTodo,
  NotebookPen,
  Sparkles,
  Sun,
  Timer,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useDocuments } from '../hooks/useDocuments.js';
import { useNotes } from '../hooks/useNotes.js';
import { useStats } from '../hooks/useStats.js';
import { useTaskActions, useTasks } from '../hooks/useTasks.js';
import { documentTitle } from '../lib/documents.js';
import { noteTitle } from '../lib/notes.js';
import { isOverdue, PRIORITY_LABELS, viewParams } from '../lib/tasks.js';
import { cn } from '../lib/utils.js';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { PageHeader } from '../components/common/PageHeader.jsx';
import CompletionTrend from '../components/dashboard/CompletionTrend.jsx';
import StatCard from '../components/dashboard/StatCard.jsx';
import QuickAdd from '../components/task/QuickAdd.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card, CardHeader, CardTitle } from '../components/ui/card.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';

function greeting(date) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function timeAgo(iso) {
  const date = parseISO(iso);
  return Number.isNaN(date.getTime()) ? '' : formatDistanceToNow(date, { addSuffix: true });
}

const SHORTCUTS = [
  { to: '/assistant', label: 'Assistant', hint: 'Plan and draft with AI', icon: Sparkles },
  { to: '/notes', label: 'Notes', hint: 'Capture ideas in markdown', icon: NotebookPen },
  { to: '/documents', label: 'Documents', hint: 'Write briefs and long-form docs', icon: FileText },
  { to: '/calendar', label: 'Calendar', hint: 'See every deadline by day', icon: CalendarDays },
];

function MyDayRow({ task }) {
  const { setStatus } = useTaskActions();
  const overdue = isOverdue(task);

  return (
    <li className="group flex items-start gap-3 border-b border-border/60 py-3 first:pt-0 last:border-0 last:pb-0">
      <button
        type="button"
        aria-label={`Complete ${task.title}`}
        onClick={() => setStatus.mutate({ id: task._id, status: 'completed' })}
        className="mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-border bg-card transition-colors hover:border-primary hover:bg-primary/10"
      >
        <Check
          className="size-3 text-muted-foreground/50 transition-colors group-hover:text-primary"
          strokeWidth={3}
          aria-hidden="true"
        />
      </button>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-medium">{task.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
          <Badge tone={task.priority}>{PRIORITY_LABELS[task.priority]}</Badge>
          {task.dueDate && (
            <span
              className={cn(
                'inline-flex items-center gap-1 tabular-nums',
                overdue && 'font-medium text-destructive',
              )}
            >
              {overdue && <CircleAlert className="size-3" aria-hidden="true" />}
              {task.hasDueTime === false ? 'All day' : format(parseISO(task.dueDate), 'HH:mm')}
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

/** Most recently updated tasks, notes and documents, newest first. */
function useRecentActivity(todayTasks) {
  const tasksQuery = useTasks({ sort: 'updatedAt', dir: 'desc', limit: 6 });
  const notesQuery = useNotes({ limit: 4 });
  const documentsQuery = useDocuments({ limit: 4 });

  const items = useMemo(() => {
    const todayIds = new Set(todayTasks.map((task) => task._id));
    const combined = [
      ...(tasksQuery.data ?? [])
        .filter((task) => !todayIds.has(task._id))
        .map((task) => ({
          key: `task-${task._id}`,
          title: task.title,
          type: 'Task',
          to: '/tasks',
          at: task.updatedAt,
          icon: ListTodo,
        })),
      ...(notesQuery.data ?? []).map((note) => ({
        key: `note-${note._id}`,
        title: noteTitle(note),
        type: 'Note',
        to: '/notes',
        at: note.updatedAt,
        icon: NotebookPen,
      })),
      ...(documentsQuery.data ?? []).map((document) => ({
        key: `document-${document._id}`,
        title: documentTitle(document),
        type: 'Document',
        to: '/documents',
        at: document.updatedAt,
        icon: FileText,
      })),
    ];

    return combined
      .filter((item) => item.at && !Number.isNaN(parseISO(item.at).getTime()))
      .sort((a, b) => parseISO(b.at).getTime() - parseISO(a.at).getTime())
      .slice(0, 5);
  }, [todayTasks, tasksQuery.data, notesQuery.data, documentsQuery.data]);

  return {
    items,
    isPending: tasksQuery.isPending || notesQuery.isPending || documentsQuery.isPending,
    isError: tasksQuery.isError && notesQuery.isError && documentsQuery.isError,
  };
}

export default function Dashboard() {
  const now = new Date();
  const { user } = useAuth();
  const stats = useStats();
  const todayParams = useMemo(() => viewParams('today', new Date()), []);
  // shortcut: the day window is fixed at mount, refresh after midnight; a shared clock hook
  // is worth adding once other pages need it.
  const today = useTasks(todayParams);
  const todayTasks = today.data ?? [];
  const recent = useRecentActivity(todayTasks);

  const summary = stats.data;

  return (
    <>
      <PageHeader
        title={`${greeting(now)}, ${user.name.split(' ')[0]}`}
        description={format(now, 'EEEE, d MMMM yyyy')}
      />

      <div className="mb-6 max-w-2xl">
        <QuickAdd />
      </div>

      {stats.isError && (
        <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 border-destructive/25 bg-destructive/[0.04] py-3.5">
          <p className="text-sm text-destructive">
            Could not load your statistics: {stats.error.message}
          </p>
          <Button variant="outline" size="sm" onClick={stats.refetch}>
            Try again
          </Button>
        </Card>
      )}

      <section
        aria-label="Task overview"
        className="mb-4 grid gap-px overflow-hidden rounded-xl border border-border/80 bg-border shadow-[var(--shadow-card)] sm:grid-cols-2 xl:grid-cols-3"
      >
        <Link
          to="/tasks"
          className="bg-card transition-colors hover:bg-muted/50 focus-visible:relative focus-visible:z-10 focus-visible:outline-offset-[-2px]"
        >
          <StatCard
            label="Pending"
            value={summary?.pending}
            hint={`${summary?.total ?? 0} tasks in total`}
            icon={ListTodo}
            isPending={stats.isPending}
          />
        </Link>
        <Link
          to="/board"
          className="bg-card transition-colors hover:bg-muted/50 focus-visible:relative focus-visible:z-10 focus-visible:outline-offset-[-2px]"
        >
          <StatCard
            label="In progress"
            value={summary?.inProgress}
            hint="Started, not finished"
            icon={Timer}
            tone="warning"
            isPending={stats.isPending}
          />
        </Link>
        <Link
          to="/my-day"
          className="bg-card transition-colors hover:bg-muted/50 focus-visible:relative focus-visible:z-10 focus-visible:outline-offset-[-2px]"
        >
          <StatCard
            label="Due today"
            value={summary?.dueToday}
            hint="Scheduled for today"
            icon={Sun}
            isPending={stats.isPending}
          />
        </Link>
        <Link
          to="/tasks?view=overdue"
          className="bg-card transition-colors hover:bg-muted/50 focus-visible:relative focus-visible:z-10 focus-visible:outline-offset-[-2px]"
        >
          <StatCard
            label="Overdue"
            value={summary?.overdue}
            hint="Past their due date"
            icon={CircleAlert}
            tone="danger"
            isPending={stats.isPending}
          />
        </Link>
        <Link
          to="/upcoming"
          className="bg-card transition-colors hover:bg-muted/50 focus-visible:relative focus-visible:z-10 focus-visible:outline-offset-[-2px]"
        >
          <StatCard
            label="Next 7 days"
            value={summary?.upcoming}
            hint="Coming up soon"
            icon={CalendarClock}
            tone="warning"
            isPending={stats.isPending}
          />
        </Link>
        <Link
          to="/completed"
          className="bg-card transition-colors hover:bg-muted/50 focus-visible:relative focus-visible:z-10 focus-visible:outline-offset-[-2px]"
        >
          <StatCard
            label="Completed"
            value={summary?.completed}
            hint="Finished tasks"
            icon={CheckCircle2}
            tone="success"
            isPending={stats.isPending}
          />
        </Link>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="flex flex-col">
          <CardHeader className="flex-row items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Sun className="size-4 text-primary" strokeWidth={1.9} aria-hidden="true" />
              My Day
              {!today.isPending && todayTasks.length > 0 && (
                <span className="rounded-full bg-muted px-2 py-0.5 text-[12px] font-medium tabular-nums text-muted-foreground">
                  {todayTasks.length}
                </span>
              )}
            </CardTitle>
            <Link
              to="/my-day"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              View all
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </CardHeader>

          {today.isPending ? (
            <div className="space-y-2.5">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-11 w-full" />
              ))}
            </div>
          ) : today.isError ? (
            <p className="py-6 text-center text-sm text-destructive">
              Could not load today's tasks: {today.error.message}
            </p>
          ) : todayTasks.length === 0 ? (
            <EmptyState
              icon={Sun}
              title="Nothing due today"
              description="Add a task above, or enjoy the breathing room."
              className="flex-1 py-8"
            />
          ) : (
            <ul className="flex-1">
              {todayTasks.map((task) => (
                <MyDayRow key={task._id} task={task} />
              ))}
            </ul>
          )}
        </Card>

        <CompletionTrend trend={summary?.trend} isPending={stats.isPending} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader className="mb-2 flex-row items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Clock3 className="size-4 text-primary" strokeWidth={1.9} aria-hidden="true" />
              Recent activity
            </CardTitle>
          </CardHeader>

          {recent.isPending ? (
            <div className="space-y-2.5" aria-busy="true">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-10 w-full" />
              ))}
            </div>
          ) : recent.isError ? (
            <p className="py-6 text-center text-[13px] text-muted-foreground">
              Could not load recent activity right now.
            </p>
          ) : recent.items.length === 0 ? (
            <p className="py-6 text-center text-[13px] leading-relaxed text-muted-foreground">
              No recent activity yet. Tasks, notes and documents you edit will show up here.
            </p>
          ) : (
            <ul className="divide-y divide-border/60">
              {recent.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.key}>
                    <Link
                      to={item.to}
                      className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/60"
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background/60 text-muted-foreground transition-colors group-hover:text-primary">
                        <Icon className="size-4" strokeWidth={1.8} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium">
                          {item.title}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {item.type} · {timeAgo(item.at)}
                        </span>
                      </span>
                      <ArrowUpRight
                        className="size-4 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader className="mb-2">
            <CardTitle>Jump back in</CardTitle>
          </CardHeader>
          <ul className="divide-y divide-border/60">
            {SHORTCUTS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/60"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/[0.07] text-primary ring-1 ring-inset ring-primary/10">
                      <Icon className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-medium">{item.label}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {item.hint}
                      </span>
                    </span>
                    <ArrowUpRight
                      className="size-4 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-primary"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </>
  );
}
