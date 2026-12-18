import { describe, it, expect } from 'vitest';
import { endOfDay } from 'date-fns';
import {
  buildDeadline,
  dueFormValues,
  formatTaskDue,
  isOverdue,
  subtaskProgress,
  toQueryString,
  viewParams,
} from '../src/lib/tasks.js';

const now = new Date(2026, 5, 15, 12, 0, 0); // local noon, 15 June 2026

describe('viewParams', () => {
  it('covers the whole local day for "today"', () => {
    const params = viewParams('today', now);

    expect(new Date(params.dueFrom).getHours()).toBe(0);
    expect(new Date(params.dueFrom).getDate()).toBe(15);
    expect(new Date(params.dueTo).getHours()).toBe(23);
    expect(new Date(params.dueTo).getDate()).toBe(15);
    expect(params.status).toBe('pending,in_progress');
  });

  it('keeps completed work out of overdue and upcoming', () => {
    expect(viewParams('overdue', now)).toMatchObject({ dueTo: now.toISOString() });
    expect(viewParams('upcoming', now)).toMatchObject({ dueFrom: now.toISOString() });
    expect(viewParams('overdue', now).status).not.toContain('completed');
    expect(viewParams('upcoming', now).status).not.toContain('completed');
  });

  it('asks for archived tasks only on the archived view', () => {
    expect(viewParams('archived').archived).toBe('true');
    expect(viewParams('all').archived).toBeUndefined();
    expect(viewParams('completed').status).toBe('completed');
  });
});

describe('toQueryString', () => {
  it('drops empty values and encodes the rest', () => {
    const query = toQueryString({ q: 'buy milk', status: '', priority: undefined, limit: 5 });
    expect(query).toBe('q=buy+milk&limit=5');
  });
});

describe('deadlines', () => {
  it('saves a date-only deadline at the end of that local day', () => {
    const deadline = buildDeadline('2026-06-15', '');

    expect(deadline).toEqual({
      dueDate: endOfDay(new Date(2026, 5, 15)).toISOString(),
      hasDueTime: false,
    });
    expect(isOverdue({ status: 'pending', ...deadline }, now)).toBe(false);
  });

  it('keeps the selected local time for a timed deadline', () => {
    expect(buildDeadline('2026-06-15', '14:30')).toEqual({
      dueDate: new Date(2026, 5, 15, 14, 30).toISOString(),
      hasDueTime: true,
    });
  });

  it('clears both values when no date is chosen', () => {
    expect(buildDeadline('', '')).toEqual({ dueDate: null, hasDueTime: false });
  });

  it('round-trips date-only and timed tasks through the form values', () => {
    const dateOnly = { dueDate: endOfDay(new Date(2026, 5, 15)).toISOString(), hasDueTime: false };
    expect(dueFormValues(dateOnly)).toEqual({
      dueDate: '2026-06-15',
      hasDueTime: false,
      dueTime: '',
    });

    const timed = { dueDate: new Date(2026, 5, 15, 9, 5).toISOString(), hasDueTime: true };
    expect(dueFormValues(timed)).toEqual({
      dueDate: '2026-06-15',
      hasDueTime: true,
      dueTime: '09:05',
    });

    // Older records have no hasDueTime and must keep showing their stored time.
    expect(dueFormValues({ dueDate: timed.dueDate })).toEqual({
      dueDate: '2026-06-15',
      hasDueTime: true,
      dueTime: '09:05',
    });
    expect(dueFormValues({ dueDate: null })).toEqual({
      dueDate: '',
      hasDueTime: false,
      dueTime: '',
    });
  });

  it('formats date-only tasks without a fabricated time', () => {
    const dueDate = new Date(2026, 5, 15, 14, 30).toISOString();

    expect(formatTaskDue({ dueDate, hasDueTime: true }, { dateFormat: 'd MMM' })).toBe(
      '15 Jun, 14:30',
    );
    expect(formatTaskDue({ dueDate, hasDueTime: false }, { dateFormat: 'd MMM' })).toBe('15 Jun');
    expect(formatTaskDue({ dueDate }, { dateFormat: 'd MMM' })).toBe('15 Jun, 14:30');
    expect(formatTaskDue({ dueDate: null })).toBeNull();
  });
});

describe('isOverdue', () => {
  const base = { status: 'pending', dueDate: '2026-06-14T09:00:00.000Z' };

  it('flags a past due date', () => {
    expect(isOverdue(base, now)).toBe(true);
  });

  it('never flags completed or undated tasks', () => {
    expect(isOverdue({ ...base, status: 'completed' }, now)).toBe(false);
    expect(isOverdue({ ...base, dueDate: null }, now)).toBe(false);
  });

  it('does not flag a future due date', () => {
    expect(isOverdue({ ...base, dueDate: '2026-06-20T09:00:00.000Z' }, now)).toBe(false);
  });
});

describe('subtaskProgress', () => {
  it('counts finished subtasks', () => {
    expect(subtaskProgress({ subtasks: [{ done: true }, { done: false }] })).toEqual({
      done: 1,
      total: 2,
    });
    expect(subtaskProgress({})).toEqual({ done: 0, total: 0 });
  });
});
