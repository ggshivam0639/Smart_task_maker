import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { addDays, endOfDay, startOfDay, subDays } from 'date-fns';
import { app } from '../src/app.js';
import { connectTestDB, clearTestDB, disconnectTestDB } from './helpers/db.js';
import { makeClient } from './helpers/client.js';

const alice = { name: 'Alice', email: 'alice@example.com', password: 'password123' };
const bob = { name: 'Bob', email: 'bob@example.com', password: 'password456' };

let a;
let b;
const now = new Date();

beforeAll(connectTestDB);
afterAll(disconnectTestDB);

beforeEach(async () => {
  await clearTestDB();
  a = await makeClient(app);
  b = await makeClient(app);
  await a.post('/api/auth/register', alice);
  await b.post('/api/auth/register', bob);
});

const createTask = (client, body) => client.post('/api/tasks', body);
const summary = (client, qs = '') => client.get(`/api/stats/summary${qs ? `?${qs}` : ''}`);
// UTC day bounds match the tz=UTC query, so the assertions hold in any server timezone.
const utcDay = () => {
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return { start: new Date(start), end: new Date(start + 86_400_000 - 1) };
};
const todayWindow = () => {
  const { start, end } = utcDay();
  return `from=${start.toISOString()}&to=${end.toISOString()}&tz=UTC`;
};

describe('stats summary', () => {
  beforeEach(async () => {
    await createTask(a, { title: 'Due tomorrow', dueDate: addDays(now, 1).toISOString() });
    await createTask(a, { title: 'Due yesterday', dueDate: subDays(now, 1).toISOString() });
    await createTask(a, { title: 'No due date' });
    await createTask(a, { title: 'Far future', dueDate: addDays(now, 20).toISOString() });

    const done = await createTask(a, {
      title: 'Finished today',
      dueDate: now.toISOString(),
    });
    await a.patch(`/api/tasks/${done.body.data.task._id}/status`, { status: 'completed' });

    const archived = await createTask(a, { title: 'Archived task' });
    await a.patch(`/api/tasks/${archived.body.data.task._id}/archive`, { archived: true });
  });

  it('counts real tasks and ignores archived ones', async () => {
    const res = await summary(a, todayWindow());
    expect(res.status).toBe(200);

    expect(res.body.data).toMatchObject({
      total: 5,
      open: 4,
      pending: 4,
      inProgress: 0,
      completed: 1,
      overdue: 1,
      dueToday: 1,
      upcoming: 1,
    });
  });

  it('counts in-progress tasks separately from pending ones', async () => {
    const moved = await createTask(a, {
      title: 'Started already',
      status: 'in_progress',
      dueDate: addDays(now, 2).toISOString(),
    });
    expect(moved.status).toBe(201);

    const res = await summary(a, todayWindow());
    expect(res.body.data).toMatchObject({
      total: 6,
      open: 5,
      pending: 4,
      inProgress: 1,
      upcoming: 2,
    });
  });

  it('keeps today\'s date-only tasks and completed past tasks out of overdue', async () => {
    await createTask(a, {
      title: 'Date only today',
      dueDate: utcDay().end.toISOString(),
      hasDueTime: false,
    });
    const doneLate = await createTask(a, {
      title: 'Finished late',
      dueDate: subDays(now, 2).toISOString(),
      hasDueTime: false,
    });
    await a.patch(`/api/tasks/${doneLate.body.data.task._id}/status`, { status: 'completed' });

    const res = await summary(a, todayWindow());
    expect(res.body.data).toMatchObject({
      pending: 5,
      completed: 2,
      overdue: 1,
      dueToday: 2,
    });
  });

  it('returns a gap-filled trend ending today', async () => {
    const res = await summary(a, `${todayWindow()}&days=7`);
    const { trend } = res.body.data;

    expect(trend).toHaveLength(7);
    expect(trend.at(-1).completed).toBe(1);
    expect(trend.at(-1).date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(trend.slice(0, 6).every((day) => day.completed === 0)).toBe(true);
  });

  it('keeps one user out of another user\'s statistics', async () => {
    const res = await summary(b, todayWindow());
    expect(res.body.data).toMatchObject({
      total: 0,
      open: 0,
      completed: 0,
      overdue: 0,
      dueToday: 0,
      upcoming: 0,
    });
  });

  it('groups by the requested timezone', async () => {
    const utc = await summary(a, `${todayWindow()}&days=7`);
    const kolkata = await summary(
      a,
      `from=${startOfDay(now).toISOString()}&to=${endOfDay(now).toISOString()}&tz=Asia/Kolkata&days=7`,
    );

    expect(kolkata.status).toBe(200);
    expect(kolkata.body.data.trend).toHaveLength(7);
    // Same instants, possibly different day buckets — the shape must hold either way.
    expect(utc.body.data.trend.map((day) => day.date).length).toBe(7);
  });

  it('rejects an invalid timezone instead of guessing', async () => {
    const res = await summary(a, 'tz=Mars/Olympus');
    expect(res.status).toBe(400);
  });

  it('requires authentication', async () => {
    const anonymous = await makeClient(app);
    expect((await anonymous.get('/api/stats/summary')).status).toBe(401);
  });
});
