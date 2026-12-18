import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useTasks } from '../../hooks/useTasks.js';
import { viewParams } from '../../lib/tasks.js';
import { PageHeader } from '../common/PageHeader.jsx';
import { Button } from '../ui/button.jsx';
import QuickAdd from './QuickAdd.jsx';
import TaskBoard from './TaskBoard.jsx';
import TaskDetails from './TaskDetails.jsx';
import TaskFilters from './TaskFilters.jsx';
import TaskForm from './TaskForm.jsx';
import TaskList from './TaskList.jsx';

const EMPTY_COPY = {
  today: 'Nothing due today',
  upcoming: 'No upcoming tasks',
  overdue: 'Nothing overdue',
  completed: 'No completed tasks yet',
  archived: 'No archived tasks',
  all: 'No tasks here',
};

/**
 * Shared shell for every task view. The view decides the date window; the filters
 * narrow it. One list implementation keeps behaviour identical across pages.
 */
export default function TaskPage({
  title,
  description,
  view = 'all',
  variant = 'list',
  showFilters = true,
  emptyDescription = 'Create a task to get started.',
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') ?? '';
  // Deep links such as /tasks?view=overdue switch the preset while the page title stays.
  const urlView = searchParams.get('view');
  const activeView = urlView && Object.hasOwn(EMPTY_COPY, urlView) ? urlView : view;
  const [filters, setFilters] = useState({ q: urlQuery, status: '', priority: '', sort: '' });
  const [detailsTask, setDetailsTask] = useState(null);
  const [form, setForm] = useState({ open: false, task: null });

  // Global search and browser navigation change the URL; mirror it into the filter box.
  useEffect(() => {
    setFilters((current) => (current.q === urlQuery ? current : { ...current, q: urlQuery }));
  }, [urlQuery]);

  const onFilterChange = useCallback(
    (patch) => {
      setFilters((current) => ({ ...current, ...patch }));

      // Keep the URL shareable, so a search can be linked or reopened with the back button.
      if ('q' in patch) {
        setSearchParams(
          (previous) => {
            const next = new URLSearchParams(previous);
            if (patch.q) next.set('q', patch.q);
            else next.delete('q');
            return next;
          },
          { replace: true },
        );
      }
    },
    [setSearchParams],
  );

  const preset = useMemo(() => viewParams(activeView), [activeView]);

  const params = useMemo(() => {
    const [sort, dir] = filters.sort ? filters.sort.split(':') : [];
    return {
      ...preset,
      q: filters.q,
      status: filters.status || preset.status,
      priority: filters.priority,
      ...(sort ? { sort, dir } : {}),
    };
  }, [preset, filters]);

  const { data: tasks = [], isPending, isError, error, refetch } = useTasks(params);

  // Keep the open dialog in sync after a mutation refreshes the list.
  const liveTask = detailsTask
    ? (tasks.find((task) => task._id === detailsTask._id) ?? detailsTask)
    : null;

  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={
          <Button onClick={() => setForm({ open: true, task: null })}>
            <Plus />
            New task
          </Button>
        }
      />

      <div className="mb-5 max-w-xl">
        <QuickAdd />
      </div>

      {showFilters && <TaskFilters filters={filters} onFilterChange={onFilterChange} />}

      {variant === 'board' ? (
        <TaskBoard
          tasks={tasks}
          isPending={isPending}
          onOpen={setDetailsTask}
          onEdit={(task) => setForm({ open: true, task })}
        />
      ) : (
        <TaskList
          tasks={tasks}
          isPending={isPending}
          isError={isError}
          error={error}
          onRetry={refetch}
          onOpen={setDetailsTask}
          onEdit={(task) => setForm({ open: true, task })}
          emptyTitle={EMPTY_COPY[activeView] ?? EMPTY_COPY.all}
          emptyDescription={emptyDescription}
        />
      )}

      <TaskDetails
        task={liveTask}
        open={Boolean(detailsTask)}
        onOpenChange={(open) => !open && setDetailsTask(null)}
        onEdit={(task) => setForm({ open: true, task })}
      />

      <TaskForm
        open={form.open}
        task={form.task}
        onOpenChange={(open) => setForm((current) => ({ ...current, open }))}
      />
    </>
  );
}
