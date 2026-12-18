import { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  CalendarClock,
  Check,
  ListChecks,
  MoreHorizontal,
  Pencil,
  Repeat,
  Trash2,
} from 'lucide-react';
import { formatTaskDue, isOverdue, PRIORITY_LABELS, subtaskProgress } from '../../lib/tasks.js';
import { useTaskActions } from '../../hooks/useTasks.js';
import { cn } from '../../lib/utils.js';
import { Badge } from '../ui/badge.jsx';
import { Button } from '../ui/button.jsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu.jsx';
import ConfirmDialog from '../common/ConfirmDialog.jsx';

export default function TaskCard({ task, onOpen, onEdit }) {
  const actions = useTaskActions();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const done = task.status === 'completed';
  const { done: doneSubtasks, total } = subtaskProgress(task);
  const overdue = isOverdue(task);
  const repeats = task.recurrence && task.recurrence.freq !== 'none';

  return (
    <div className="group flex items-start gap-3 rounded-xl border border-border/80 bg-card p-3.5 shadow-[var(--shadow-card)] transition-[border-color,box-shadow] duration-150 hover:border-primary/25 hover:shadow-[var(--shadow-card-hover)]">
      <button
        type="button"
        aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
        aria-pressed={done}
        onClick={() =>
          actions.setStatus.mutate({ id: task._id, status: done ? 'pending' : 'completed' })
        }
        className={cn(
          'mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors duration-150',
          done
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-border bg-card hover:border-primary hover:bg-primary/10',
        )}
      >
        {done && <Check className="size-3" strokeWidth={3} aria-hidden="true" />}
      </button>

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onOpen(task)}
          className={cn(
            'block w-full truncate text-left text-[13.5px] font-medium leading-snug underline-offset-4 hover:underline',
            done && 'text-muted-foreground line-through',
          )}
        >
          {task.title}
        </button>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
          <Badge tone={task.priority}>{PRIORITY_LABELS[task.priority]}</Badge>

          {task.dueDate && (
            <span className={cn('flex items-center gap-1 tabular-nums', overdue && 'font-medium text-destructive')}>
              <CalendarClock className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
              {formatTaskDue(task, { dateFormat: 'd MMM' })}
            </span>
          )}

          {total > 0 && (
            <span className="flex items-center gap-1 tabular-nums">
              <ListChecks className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
              {doneSubtasks}/{total}
            </span>
          )}

          {repeats && (
            <span className="flex items-center gap-1">
              <Repeat className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
              {task.recurrence.freq}
            </span>
          )}

          {task.archivedAt && <Badge tone="neutral">Archived</Badge>}
        </div>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0 rounded-lg text-muted-foreground hover:text-foreground"
            aria-label={`Actions for ${task.title}`}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => onOpen(task)}>Open details</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onEdit(task)}>
            <Pencil className="size-4 text-muted-foreground" />
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              actions.archive.mutate({ id: task._id, archived: !task.archivedAt })
            }
          >
            {task.archivedAt ? (
              <ArchiveRestore className="size-4 text-muted-foreground" />
            ) : (
              <Archive className="size-4 text-muted-foreground" />
            )}
            {task.archivedAt ? 'Restore' : 'Archive'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:bg-destructive/10 focus:text-destructive"
            onSelect={() => setConfirmOpen(true)}
          >
            <Trash2 className="size-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Delete task?"
        description={`"${task.title}" will be removed permanently. This cannot be undone.`}
        onConfirm={() => actions.remove.mutate(task._id)}
      />
    </div>
  );
}
