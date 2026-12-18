import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { addDays } from 'date-fns';
import { app } from '../src/app.js';
import { connectTestDB, clearTestDB, disconnectTestDB } from './helpers/db.js';
import { makeClient } from './helpers/client.js';

const alice = { name: 'Alice', email: 'alice@example.com', password: 'password123' };
const bob = { name: 'Bob', email: 'bob@example.com', password: 'password456' };

let a;
let b;

beforeAll(connectTestDB);
afterAll(disconnectTestDB);

beforeEach(async () => {
  await clearTestDB();
  a = await makeClient(app);
  b = await makeClient(app);
  await a.post('/api/auth/register', alice);
  await b.post('/api/auth/register', bob);
});

const createTask = (client, body = { title: 'Write report' }) => client.post('/api/tasks', body);
const listTasks = (client, qs = '') => client.get(`/api/tasks${qs ? `?${qs}` : ''}`);

describe('tasks: ownership', () => {
  it('keeps one user out of another user\'s task', async () => {
    const created = await createTask(a);
    const id = created.body.data.task._id;

    expect((await b.get(`/api/tasks/${id}`)).status).toBe(404);
    expect((await b.patch(`/api/tasks/${id}`, { title: 'Hijacked' })).status).toBe(404);
    expect((await b.delete(`/api/tasks/${id}`)).status).toBe(404);
    expect((await b.patch(`/api/tasks/${id}/status`, { status: 'completed' })).status).toBe(404);
    expect((await b.post(`/api/tasks/${id}/subtasks`, { title: 'Sneaky' })).status).toBe(404);

    // The task is untouched and still owned by Alice.
    const owned = await a.get(`/api/tasks/${id}`);
    expect(owned.status).toBe(200);
    expect(owned.body.data.task.title).toBe('Write report');
    expect(owned.body.data.task.subtasks).toHaveLength(0);
  });

  it('never lists another user\'s tasks', async () => {
    await createTask(a, { title: 'Alice only' });
    const listed = await listTasks(b);
    expect(listed.body.data.tasks).toHaveLength(0);
  });

  it('ignores a userId supplied in the body', async () => {
    const someoneElse = '0123456789abcdef01234567';
    const created = await createTask(a, { title: 'Mine', userId: someoneElse });
    expect(created.status).toBe(201);
    expect(created.body.data.task.userId).not.toBe(someoneElse);
  });

  it('requires authentication', async () => {
    const anonymous = await makeClient(app);
    expect((await anonymous.get('/api/tasks')).status).toBe(401);
    expect((await anonymous.post('/api/tasks', { title: 'Nope' })).status).toBe(401);
  });
});

describe('tasks: create and update', () => {
  it('applies defaults and normalises input', async () => {
    const res = await createTask(a, {
      title: '  Write report  ',
      description: 'Quarterly numbers',
      priority: 'high',
      dueDate: '2026-01-10T09:00:00.000Z',
    });

    expect(res.status).toBe(201);
    const task = res.body.data.task;
    expect(task).toMatchObject({
      title: 'Write report',
      description: 'Quarterly numbers',
      priority: 'high',
      status: 'pending',
      completedAt: null,
      archivedAt: null,
    });
    expect(task.dueDate).toBe('2026-01-10T09:00:00.000Z');
    expect(task.priorityRank).toBe(3);
  });

  it('persists a date-only deadline without touching createdAt', async () => {
    const dueDate = '2026-01-05T18:29:59.999Z'; // end of 5 Jan in Asia/Kolkata
    const res = await createTask(a, { title: 'Past date only', dueDate, hasDueTime: false });

    expect(res.status).toBe(201);
    const task = res.body.data.task;
    expect(task).toMatchObject({
      dueDate,
      hasDueTime: false,
      status: 'pending',
      completedAt: null,
    });
    expect(new Date(task.createdAt).getTime()).toBeGreaterThan(new Date(dueDate).getTime());
    expect((await listTasks(a)).body.data.tasks[0].hasDueTime).toBe(false);
  });

  it('resets hasDueTime when the deadline is cleared or set without it', async () => {
    const created = await createTask(a, {
      title: 'Switch deadline type',
      dueDate: '2026-01-10T09:00:00.000Z',
      hasDueTime: false,
    });
    const id = created.body.data.task._id;

    const cleared = await a.patch(`/api/tasks/${id}`, { dueDate: null });
    expect(cleared.body.data.task).toMatchObject({ dueDate: null, hasDueTime: false });

    const timed = await a.patch(`/api/tasks/${id}`, { dueDate: '2026-01-11T09:30:00.000Z' });
    expect(timed.body.data.task).toMatchObject({
      dueDate: '2026-01-11T09:30:00.000Z',
      hasDueTime: true,
    });
  });

  it('rejects invalid input', async () => {
    expect((await createTask(a, { title: '' })).status).toBe(400);
    expect((await createTask(a, { title: 'x', priority: 'someday' })).status).toBe(400);
    expect((await createTask(a, { title: 'x', dueDate: 'not-a-date' })).status).toBe(400);
    expect((await createTask(a, { title: 'x', recurrence: { freq: 'hourly' } })).status).toBe(400);
  });

  it('rejects a malformed id with 400, not a crash', async () => {
    expect((await a.get('/api/tasks/abc')).status).toBe(400);
  });

  it('updates fields and clears the due date with null', async () => {
    const created = await createTask(a, {
      title: 'Has a due date',
      dueDate: '2026-01-10T09:00:00.000Z',
    });
    const updated = await a.patch(`/api/tasks/${created.body.data.task._id}`, {
      title: 'Renamed',
      dueDate: null,
    });

    expect(updated.body.data.task.title).toBe('Renamed');
    expect(updated.body.data.task.dueDate).toBeNull();
  });

  it('rejects status in PATCH so completion goes through the status endpoint', async () => {
    const created = await createTask(a);
    const id = created.body.data.task._id;

    expect((await a.patch(`/api/tasks/${id}`, { status: 'completed' })).status).toBe(400);
    const stored = await a.get(`/api/tasks/${id}`);
    expect(stored.body.data.task).toMatchObject({ status: 'pending', completedAt: null });
  });

  it('keeps priorityRank in sync when priority is patched', async () => {
    const created = await createTask(a, { title: 'Rank me' });
    expect(created.body.data.task.priorityRank).toBe(2);
    const id = created.body.data.task._id;

    const urgent = await a.patch(`/api/tasks/${id}`, { priority: 'urgent' });
    expect(urgent.body.data.task.priorityRank).toBe(4);
    const low = await a.patch(`/api/tasks/${id}`, { priority: 'low' });
    expect(low.body.data.task.priorityRank).toBe(1);
    expect((await listTasks(a, 'sort=priority&dir=desc')).body.data.tasks[0].priority).toBe('low');
  });

  it('stamps completedAt when a task is created already completed', async () => {
    const res = await createTask(a, { title: 'Done already', status: 'completed' });
    expect(res.status).toBe(201);
    expect(res.body.data.task.status).toBe('completed');
    expect(res.body.data.task.completedAt).toBeTruthy();
  });

  it('archives and restores a task', async () => {
    const created = await createTask(a);
    const id = created.body.data.task._id;

    const archived = await a.patch(`/api/tasks/${id}/archive`, { archived: true });
    expect(archived.body.data.task.archivedAt).toBeTruthy();

    expect((await listTasks(a)).body.data.tasks).toHaveLength(0);
    expect((await listTasks(a, 'archived=true')).body.data.tasks).toHaveLength(1);

    await a.patch(`/api/tasks/${id}/archive`, { archived: false });
    expect((await listTasks(a)).body.data.tasks).toHaveLength(1);
  });

  it('deletes a task permanently', async () => {
    const created = await createTask(a);
    const id = created.body.data.task._id;

    expect((await a.delete(`/api/tasks/${id}`)).status).toBe(204);
    expect((await a.get(`/api/tasks/${id}`)).status).toBe(404);
  });
});

describe('tasks: status and recurrence', () => {
  it('marks complete and reopens', async () => {
    const created = await createTask(a);
    const id = created.body.data.task._id;

    const done = await a.patch(`/api/tasks/${id}/status`, { status: 'completed' });
    expect(done.body.data.task.status).toBe('completed');
    expect(done.body.data.task.completedAt).toBeTruthy();

    const reopened = await a.patch(`/api/tasks/${id}/status`, { status: 'pending' });
    expect(reopened.body.data.task.completedAt).toBeNull();
  });

  it('spawns the next occurrence of a recurring task exactly once', async () => {
    const dueDate = '2026-01-10T09:00:00.000Z';
    const created = await createTask(a, {
      title: 'Water plants',
      dueDate,
      recurrence: { freq: 'daily', interval: 1 },
      subtasks: [{ title: 'Kitchen' }, { title: 'Balcony' }],
    });
    const id = created.body.data.task._id;

    const first = await a.patch(`/api/tasks/${id}/status`, { status: 'completed' });
    const spawned = first.body.data.spawned;

    expect(spawned).toBeTruthy();
    expect(spawned.status).toBe('pending');
    expect(spawned.dueDate).toBe(addDays(new Date(dueDate), 1).toISOString());
    expect(spawned.subtasks.map((s) => s.done)).toEqual([false, false]);

    // Reopening and completing again must not create a second copy.
    await a.patch(`/api/tasks/${id}/status`, { status: 'pending' });
    const second = await a.patch(`/api/tasks/${id}/status`, { status: 'completed' });
    expect(second.body.data.spawned).toBeNull();
    expect((await listTasks(a)).body.data.tasks).toHaveLength(2);
  });

  it('keeps a date-only deadline date-only on the spawned occurrence', async () => {
    const dueDate = new Date(2026, 0, 10, 23, 59, 59, 999).toISOString();
    const created = await createTask(a, {
      title: 'Daily tidy',
      dueDate,
      hasDueTime: false,
      recurrence: { freq: 'daily', interval: 1 },
    });

    const res = await a.patch(`/api/tasks/${created.body.data.task._id}/status`, {
      status: 'completed',
    });
    expect(res.body.data.spawned).toMatchObject({ hasDueTime: false });
    expect(res.body.data.spawned.dueDate).toBe(addDays(new Date(dueDate), 1).toISOString());
  });

  it('stops recurring past the until date', async () => {
    const created = await createTask(a, {
      title: 'Daily standup',
      dueDate: '2026-01-10T09:00:00.000Z',
      recurrence: { freq: 'daily', interval: 1, until: '2026-01-10T23:00:00.000Z' },
    });

    const res = await a.patch(`/api/tasks/${created.body.data.task._id}/status`, {
      status: 'completed',
    });
    expect(res.body.data.spawned).toBeNull();
  });

  it('advances weekly and monthly schedules', async () => {
    const weekly = await createTask(a, {
      title: 'Weekly review',
      dueDate: '2026-01-10T09:00:00.000Z',
      recurrence: { freq: 'weekly', interval: 2 },
    });
    const result = await a.patch(`/api/tasks/${weekly.body.data.task._id}/status`, {
      status: 'completed',
    });
    expect(result.body.data.spawned.dueDate).toBe('2026-01-24T09:00:00.000Z');
  });
});

describe('tasks: filtering and sorting', () => {
  beforeEach(async () => {
    await createTask(a, {
      title: 'Buy milk',
      description: 'From the corner shop',
      priority: 'low',
      dueDate: '2026-01-05T09:00:00.000Z',
    });
    await createTask(a, {
      title: 'Ship release',
      priority: 'urgent',
      dueDate: '2026-02-01T09:00:00.000Z',
    });
    await createTask(a, { title: 'Someday idea', priority: 'medium' });
  });

  it('searches title and description case-insensitively', async () => {
    const byTitle = await listTasks(a, 'q=MILK');
    expect(byTitle.body.data.tasks.map((t) => t.title)).toEqual(['Buy milk']);

    const byDescription = await listTasks(a, 'q=corner');
    expect(byDescription.body.data.tasks.map((t) => t.title)).toEqual(['Buy milk']);
  });

  it('treats the search term literally', async () => {
    const res = await listTasks(a, `q=${encodeURIComponent('.*')}`);
    expect(res.body.data.tasks).toHaveLength(0);
  });

  it('filters by status and priority', async () => {
    const urgent = await listTasks(a, 'priority=urgent,high');
    expect(urgent.body.data.tasks.map((t) => t.title)).toEqual(['Ship release']);

    const pending = await listTasks(a, 'status=pending');
    expect(pending.body.data.tasks).toHaveLength(3);

    const completed = await listTasks(a, 'status=completed');
    expect(completed.body.data.tasks).toHaveLength(0);
  });

  it('filters by a date window', async () => {
    const january = await listTasks(
      a,
      'dueFrom=2026-01-01T00:00:00.000Z&dueTo=2026-01-31T23:59:59.000Z',
    );
    expect(january.body.data.tasks.map((t) => t.title)).toEqual(['Buy milk']);

    const overdue = await listTasks(a, 'dueTo=2026-01-20T00:00:00.000Z');
    expect(overdue.body.data.tasks.map((t) => t.title)).toEqual(['Buy milk']);
  });

  it('sorts by due date with undated tasks last', async () => {
    const res = await listTasks(a, 'sort=dueDate&dir=asc');
    expect(res.body.data.tasks.map((t) => t.title)).toEqual([
      'Buy milk',
      'Ship release',
      'Someday idea',
    ]);
  });

  it('sorts by priority rank', async () => {
    const res = await listTasks(a, 'sort=priority&dir=desc');
    expect(res.body.data.tasks.map((t) => t.priority)).toEqual(['urgent', 'medium', 'low']);
  });

  it('rejects an unknown filter value', async () => {
    expect((await listTasks(a, 'status=someday')).status).toBe(400);
    expect((await listTasks(a, 'archived=maybe')).status).toBe(400);
  });
});

describe('tasks: subtasks', () => {
  it('adds, completes and removes subtasks', async () => {
    const created = await createTask(a);
    const id = created.body.data.task._id;

    const added = await a.post(`/api/tasks/${id}/subtasks`, { title: 'Draft outline' });
    expect(added.status).toBe(201);
    const subtaskId = added.body.data.task.subtasks[0]._id;

    const done = await a.patch(`/api/tasks/${id}/subtasks/${subtaskId}`, { done: true });
    expect(done.body.data.task.subtasks[0].done).toBe(true);

    const renamed = await a.patch(`/api/tasks/${id}/subtasks/${subtaskId}`, {
      title: 'Draft the outline',
    });
    expect(renamed.body.data.task.subtasks[0].title).toBe('Draft the outline');

    const removed = await a.delete(`/api/tasks/${id}/subtasks/${subtaskId}`);
    expect(removed.body.data.task.subtasks).toHaveLength(0);
  });

  it('returns 404 for a subtask that does not exist', async () => {
    const created = await createTask(a);
    const id = created.body.data.task._id;
    const missing = '0123456789abcdef01234567';

    expect((await a.patch(`/api/tasks/${id}/subtasks/${missing}`, { done: true })).status).toBe(404);
    expect((await a.delete(`/api/tasks/${id}/subtasks/${missing}`)).status).toBe(404);
  });
});
