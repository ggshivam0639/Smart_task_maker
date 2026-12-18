import { useState } from 'react';
import { useTaskActions } from '../../hooks/useTasks.js';
import { STATUS_LABELS, STATUSES } from '../../lib/tasks.js';
import { cn } from '../../lib/utils.js';
import { Skeleton } from '../ui/skeleton.jsx';
import TaskCard from './TaskCard.jsx';

const STATUS_DOT = {
  pending: 'bg-muted-foreground/50',
  in_progress: 'bg-amber-500',
  completed: 'bg-emerald-500',
};

export default function TaskBoard({ tasks, isPending, onOpen, onEdit }) {
  const actions = useTaskActions();
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverStatus, setDragOverStatus] = useState(null);

  const moveTask = (taskId, status) => {
    const task = tasks.find((item) => item._id === taskId);
    if (!task || task.status === status) return;
    actions.setStatus.mutate({ id: taskId, status });
  };

  if (isPending) {
    return (
      <div className="grid gap-4 md:grid-cols-3" aria-busy="true">
        {STATUSES.map((status) => (
          <Skeleton key={status} className="h-64 w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid items-start gap-4 md:grid-cols-3">
      {STATUSES.map((status) => {
        const items = tasks.filter((task) => task.status === status);
        const isOver = dragOverStatus === status;

        return (
          <section
            key={status}
            aria-label={STATUS_LABELS[status]}
            className={cn(
              'rounded-2xl border p-2.5 transition-[border-color,background-color] duration-150',
              isOver
                ? 'border-primary/45 bg-primary/[0.05]'
                : 'border-border/70 bg-muted/30',
            )}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              if (draggingId) setDragOverStatus(status);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setDragOverStatus(null);
            }}
            onDrop={(event) => {
              event.preventDefault();
              const taskId = event.dataTransfer.getData('text/plain') || draggingId;
              setDraggingId(null);
              setDragOverStatus(null);
              if (taskId) moveTask(taskId, status);
            }}
          >
            <header className="mb-2.5 flex items-center justify-between gap-2 px-1.5 pt-1">
              <h3 className="flex items-center gap-2 text-[13px] font-semibold">
                <span
                  className={cn('size-2 rounded-full', STATUS_DOT[status])}
                  aria-hidden="true"
                />
                {STATUS_LABELS[status]}
              </h3>
              <span className="rounded-full bg-background/70 px-2 py-0.5 text-[12px] font-medium tabular-nums text-muted-foreground ring-1 ring-inset ring-border/70">
                {items.length}
              </span>
            </header>

            {items.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border/80 px-3 py-8 text-center text-xs text-muted-foreground">
                Nothing in {STATUS_LABELS[status].toLowerCase()}
              </p>
            ) : (
              <ul className="space-y-2">
                {items.map((task) => (
                  <li
                    key={task._id}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData('text/plain', task._id);
                      event.dataTransfer.effectAllowed = 'move';
                      setDraggingId(task._id);
                    }}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDragOverStatus(null);
                    }}
                    className={cn(
                      'cursor-grab rounded-xl active:cursor-grabbing',
                      draggingId === task._id && 'opacity-45',
                    )}
                  >
                    <TaskCard task={task} onOpen={onOpen} onEdit={onEdit} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
