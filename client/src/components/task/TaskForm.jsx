import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarDays, CircleAlert, X } from 'lucide-react';
import { taskFormSchema } from '../../lib/taskFormSchema.js';
import { buildDeadline, dueFormValues, PRIORITIES, PRIORITY_LABELS } from '../../lib/tasks.js';
import { useTaskActions } from '../../hooks/useTasks.js';
import { Field } from '../common/Field.jsx';
import { Button } from '../ui/button.jsx';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog.jsx';
import { Input } from '../ui/input.jsx';
import { Label } from '../ui/label.jsx';
import { Select } from '../ui/select.jsx';
import { Textarea } from '../ui/textarea.jsx';

function toFormValues(task) {
  return {
    title: task?.title ?? '',
    description: task?.description ?? '',
    priority: task?.priority ?? 'medium',
    ...dueFormValues(task),
    recurrenceFreq: task?.recurrence?.freq ?? 'none',
    recurrenceInterval: task?.recurrence?.interval ?? 1,
  };
}

export default function TaskForm({ open, onOpenChange, task }) {
  const { create, update } = useTaskActions();
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(taskFormSchema),
    defaultValues: toFormValues(task),
  });

  useEffect(() => {
    if (open) reset(toFormValues(task));
  }, [open, task, reset]);

  const frequency = watch('recurrenceFreq');
  const dueDate = watch('dueDate');
  const hasDueTime = watch('hasDueTime');
  const dueTime = watch('dueTime');
  const pending = create.isPending || update.isPending;

  const deadline = useMemo(() => {
    if (!dueDate || (hasDueTime && !dueTime)) return null;
    return buildDeadline(dueDate, hasDueTime ? dueTime : '');
  }, [dueDate, hasDueTime, dueTime]);
  const isPast = Boolean(deadline?.dueDate && new Date(deadline.dueDate).getTime() < Date.now());

  const clearDeadline = () => {
    setValue('dueDate', '');
    setValue('dueTime', '');
    setValue('hasDueTime', false);
  };

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      title: values.title,
      description: values.description ?? '',
      priority: values.priority,
      ...buildDeadline(values.dueDate, values.hasDueTime ? values.dueTime : ''),
      recurrence:
        values.recurrenceFreq === 'none'
          ? null
          : { freq: values.recurrenceFreq, interval: values.recurrenceInterval },
    };

    if (task) await update.mutateAsync({ id: task._id, ...payload });
    else await create.mutateAsync(payload);

    onOpenChange(false);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{task ? 'Edit task' : 'New task'}</DialogTitle>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field id="title" label="Title" error={errors.title?.message} {...register('title')} />

          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" rows={3} {...register('description')} />
            {errors.description && (
              <p className="text-xs text-destructive">{errors.description.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="priority">Priority</Label>
              <Select id="priority" {...register('priority')}>
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {PRIORITY_LABELS[priority]}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="recurrenceFreq">Repeat</Label>
              <Select id="recurrenceFreq" {...register('recurrenceFreq')}>
                <option value="none">Never</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </Select>
            </div>

            {frequency !== 'none' && (
              <Field
                id="recurrenceInterval"
                label="Every"
                type="number"
                min={1}
                max={30}
                hint="Interval"
                error={errors.recurrenceInterval?.message}
                {...register('recurrenceInterval')}
              />
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-border/70 bg-muted/25 p-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="dueDate" className="flex items-center gap-1.5">
                <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden="true" />
                Due date
              </Label>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  id="dueDate"
                  type="date"
                  className="min-w-40 flex-1"
                  aria-invalid={Boolean(errors.dueDate)}
                  aria-describedby={errors.dueDate ? 'dueDate-error' : undefined}
                  {...register('dueDate')}
                />
                {dueDate && (
                  <Button type="button" variant="ghost" size="sm" onClick={clearDeadline}>
                    <X />
                    Clear
                  </Button>
                )}
              </div>
              {errors.dueDate && (
                <p id="dueDate-error" className="text-xs text-destructive">
                  {errors.dueDate.message}
                </p>
              )}
            </div>

            <label className="flex w-fit cursor-pointer items-center gap-2 text-[13px] font-medium">
              <input type="checkbox" className="size-4 accent-primary" {...register('hasDueTime')} />
              Add time
            </label>

            {hasDueTime && dueDate && (
              <div className="max-w-40 space-y-1.5">
                <Label htmlFor="dueTime">Due time</Label>
                <Input
                  id="dueTime"
                  type="time"
                  aria-invalid={Boolean(errors.dueTime)}
                  aria-describedby={errors.dueTime ? 'dueTime-error' : undefined}
                  {...register('dueTime')}
                />
                {errors.dueTime && (
                  <p id="dueTime-error" className="text-xs text-destructive">
                    {errors.dueTime.message}
                  </p>
                )}
              </div>
            )}

            {isPast && (
              <p
                role="status"
                className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300"
              >
                <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                This deadline is in the past. You can still save it; the task will be overdue until
                completed.
              </p>
            )}
          </div>

          <DialogFooter className="border-t border-border/70 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving...' : task ? 'Save task' : 'Create task'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
