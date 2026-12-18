import { useState } from 'react';
import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from 'lucide-react';
import { formatTaskDue, PRIORITY_LABELS, STATUS_LABELS, STATUSES } from '../../lib/tasks.js';
import { useTaskActions } from '../../hooks/useTasks.js';
import { cn } from '../../lib/utils.js';
import { Badge } from '../ui/badge.jsx';
import { Button } from '../ui/button.jsx';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog.jsx';
import { Input } from '../ui/input.jsx';
import ConfirmDialog from '../common/ConfirmDialog.jsx';

export default function TaskDetails({ task, open, onOpenChange, onEdit }) {
  const actions = useTaskActions();
  const [newSubtask, setNewSubtask] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!task) return null;

  const addSubtask = (event) => {
    event.preventDefault();
    const title = newSubtask.trim();
    if (!title) return;
    actions.addSubtask.mutate({ id: task._id, title });
    setNewSubtask('');
  };

  const doneSubtasks = task.subtasks.filter((subtask) => subtask.done).length;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="pr-6">{task.title}</DialogTitle>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
              <Badge tone={task.priority}>{PRIORITY_LABELS[task.priority]}</Badge>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[12px] font-medium text-muted-foreground">
                {STATUS_LABELS[task.status]}
              </span>
              {task.dueDate && <span>· {formatTaskDue(task)}</span>}
              {task.recurrence && task.recurrence.freq !== 'none' && (
                <span>
                  · repeats every {task.recurrence.interval} {task.recurrence.freq}
                </span>
              )}
            </div>
          </DialogHeader>

          {task.description ? (
            <p className="whitespace-pre-wrap rounded-xl border border-border/70 bg-muted/25 p-3.5 text-[13.5px] leading-relaxed">
              {task.description}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">No description.</p>
          )}

          <div className="mt-5 space-y-2.5">
            <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              Subtasks
              {task.subtasks.length > 0 && (
                <span className="ml-1.5 normal-case tracking-normal tabular-nums">
                  · {doneSubtasks}/{task.subtasks.length}
                </span>
              )}
            </p>

            {task.subtasks.length === 0 && (
              <p className="text-[13px] text-muted-foreground">Break this down into smaller steps.</p>
            )}

            <ul className="space-y-1">
              {task.subtasks.map((subtask) => (
                <li
                  key={subtask._id}
                  className="flex items-center gap-2.5 rounded-lg border border-transparent px-2 py-1.5 transition-colors hover:border-border/70 hover:bg-muted/40"
                >
                  <input
                    type="checkbox"
                    checked={subtask.done}
                    aria-label={subtask.title}
                    onChange={() =>
                      actions.updateSubtask.mutate({
                        id: task._id,
                        subtaskId: subtask._id,
                        done: !subtask.done,
                      })
                    }
                    className="size-4 accent-primary"
                  />
                  <span
                    className={cn(
                      'flex-1 text-[13.5px]',
                      subtask.done && 'text-muted-foreground line-through',
                    )}
                  >
                    {subtask.title}
                  </span>
                  <button
                    type="button"
                    aria-label={`Delete subtask ${subtask.title}`}
                    onClick={() =>
                      actions.removeSubtask.mutate({ id: task._id, subtaskId: subtask._id })
                    }
                    className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>

            <form onSubmit={addSubtask} className="flex gap-2 pt-1">
              <Input
                value={newSubtask}
                onChange={(event) => setNewSubtask(event.target.value)}
                placeholder="Add a subtask"
                aria-label="Add a subtask"
              />
              <Button type="submit" variant="outline" size="icon" aria-label="Add subtask">
                <Plus />
              </Button>
            </form>
          </div>

          <div className="mt-5 space-y-2">
            <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              Status
            </p>
            <div className="flex flex-wrap gap-2">
              {STATUSES.map((status) => (
                <Button
                  key={status}
                  size="sm"
                  variant={task.status === status ? 'default' : 'outline'}
                  disabled={task.status === status}
                  onClick={() => actions.setStatus.mutate({ id: task._id, status })}
                >
                  {STATUS_LABELS[status]}
                </Button>
              ))}
            </div>
          </div>

          <DialogFooter className="justify-between border-t border-border/70 pt-4 sm:flex-row">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => actions.archive.mutate({ id: task._id, archived: !task.archivedAt })}
              >
                {task.archivedAt ? <ArchiveRestore /> : <Archive />}
                {task.archivedAt ? 'Restore' : 'Archive'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setConfirmOpen(true)}
              >
                <Trash2 />
                Delete
              </Button>
            </div>
            <Button
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onEdit(task);
              }}
            >
              <Pencil />
              Edit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Delete task?"
        description={`"${task.title}" will be removed permanently. This cannot be undone.`}
        onConfirm={() => {
          actions.remove.mutate(task._id);
          onOpenChange(false);
        }}
      />
    </>
  );
}
