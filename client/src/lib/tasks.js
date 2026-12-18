import { endOfDay, format, parseISO, startOfDay } from 'date-fns';

export const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

export const PRIORITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

export const STATUSES = ['pending', 'in_progress', 'completed'];

export const STATUS_LABELS = {
  pending: 'Pending',
  in_progress: 'In progress',
  completed: 'Completed',
};

export const SORTS = [
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'dueDate:asc', label: 'Due date' },
  { value: 'priority:desc', label: 'Priority' },
  { value: 'title:asc', label: 'Title' },
];

export const OPEN_STATUSES = 'pending,in_progress';

/** Query params for a list. Undefined and empty values are dropped. */
export function toQueryString(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, value);
  }
  return search.toString();
}

/**
 * Date windows are computed in the browser, so "today" and "overdue" match the
 * user's local clock instead of the server's timezone.
 */
export function viewParams(view, now = new Date()) {
  switch (view) {
    case 'today':
      return {
        dueFrom: startOfDay(now).toISOString(),
        dueTo: endOfDay(now).toISOString(),
        status: OPEN_STATUSES,
      };
    case 'upcoming':
      return { dueFrom: now.toISOString(), status: OPEN_STATUSES, sort: 'dueDate', dir: 'asc' };
    case 'overdue':
      return { dueTo: now.toISOString(), status: OPEN_STATUSES, sort: 'dueDate', dir: 'asc' };
    case 'completed':
      return { status: 'completed', sort: 'updatedAt', dir: 'desc' };
    case 'archived':
      return { archived: 'true', sort: 'updatedAt', dir: 'desc' };
    default:
      return {};
  }
}

export function isOverdue(task, now = new Date()) {
  return (
    Boolean(task.dueDate) &&
    task.status !== 'completed' &&
    parseISO(task.dueDate).getTime() < now.getTime()
  );
}

/** Form values for a task deadline; older records without hasDueTime stay timed. */
export function dueFormValues(task) {
  const date = task?.dueDate ? parseISO(task.dueDate) : null;
  if (!date || Number.isNaN(date.getTime())) return { dueDate: '', hasDueTime: false, dueTime: '' };
  const hasDueTime = task.hasDueTime !== false;
  return {
    dueDate: format(date, 'yyyy-MM-dd'),
    hasDueTime,
    dueTime: hasDueTime ? format(date, 'HH:mm') : '',
  };
}

/**
 * Date-only deadlines are saved at the end of the selected local day and flagged with
 * hasDueTime: false, so they stay on that calendar date and are not overdue until it ends.
 */
export function buildDeadline(dueDate, dueTime = '') {
  if (!dueDate) return { dueDate: null, hasDueTime: false };
  if (!dueTime) return { dueDate: endOfDay(parseISO(dueDate)).toISOString(), hasDueTime: false };
  return { dueDate: new Date(`${dueDate}T${dueTime}`).toISOString(), hasDueTime: true };
}

/** Display text for a task deadline; date-only tasks never show a fabricated time. */
export function formatTaskDue(
  task,
  { dateFormat = 'd MMM yyyy', timeFormat = 'HH:mm', separator = ', ' } = {},
) {
  if (!task?.dueDate) return null;
  const date = parseISO(task.dueDate);
  if (Number.isNaN(date.getTime())) return null;
  const day = format(date, dateFormat);
  return task.hasDueTime === false ? day : `${day}${separator}${format(date, timeFormat)}`;
}

export function subtaskProgress(task) {
  const total = task.subtasks?.length ?? 0;
  const done = task.subtasks?.filter((subtask) => subtask.done).length ?? 0;
  return { total, done };
}
