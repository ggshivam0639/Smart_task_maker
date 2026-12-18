import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { app } from '../src/app.js';
import { FocusSession } from '../src/models/FocusSession.js';
import { HabitLog } from '../src/models/HabitLog.js';
import { Task } from '../src/models/Task.js';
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

const createHabit = (client, name) => client.post('/api/habits', { name });
const checkin = (client, id, body) => client.patch(`/api/habits/${id}/checkins`, body);
const report = (client, qs) => client.get(`/api/stats/report?${qs}`);

async function seedTask(userId, { title, created, completed, archived = false, status }) {
  const task = await Task.create({
    userId,
    title,
    status: status ?? (completed ? 'completed' : 'pending'),
    completedAt: completed ?? null,
    archivedAt: archived ? new Date('2026-12-16T12:00:00.000Z') : null,
  });
  await Task.collection.updateOne({ _id: task._id }, { $set: { createdAt: new Date(created) } });
  return task;
}

describe('habits', () => {
  it('creates, lists, checks in idempotently, filters and deletes with its logs', async () => {
    const created = await createHabit(a, '  Read 20 pages  ');
    expect(created.status).toBe(201);
    expect(created.body.data.habit.name).toBe('Read 20 pages');

    const id = created.body.data.habit._id;
    await createHabit(a, 'Walk');

    const dup = await createHabit(a, 'read 20 PAGES');
    expect(dup.status).toBe(409);

    const first = await checkin(a, id, { date: '2026-12-16', done: true });
    expect(first.status).toBe(200);
    expect(first.body.data).toEqual({ habitId: id, date: '2026-12-16', done: true });
    // Repeating the same check-in must not create a second row.
    expect((await checkin(a, id, { date: '2026-12-16', done: true })).status).toBe(200);

    await checkin(a, id, { date: '2026-12-18', done: true });
    await checkin(a, id, { date: '2026-12-16', done: false });
    await checkin(a, id, { date: '2026-12-16', done: true });
    expect(await HabitLog.countDocuments({ habitId: id })).toBe(2);

    const ranged = await a.get('/api/habits?from=2026-12-17&to=2026-12-17');
    expect(ranged.status).toBe(200);
    expect(ranged.body.data.habits).toHaveLength(2);
    const read = ranged.body.data.habits.find((habit) => habit._id === id);
    expect(read.checkins).toEqual([]);

    const all = await a.get('/api/habits?from=2026-12-16&to=2026-12-18');
    const readAll = all.body.data.habits.find((habit) => habit._id === id);
    expect(readAll.checkins).toEqual(['2026-12-16', '2026-12-18']);

    const removed = await a.delete(`/api/habits/${id}`);
    expect(removed.status).toBe(204);
    expect(await HabitLog.countDocuments({ habitId: id })).toBe(0);
    expect((await a.get('/api/habits')).body.data.habits).toHaveLength(1);
  });

  it('validates input and keeps habits private to their owner', async () => {
    expect((await createHabit(a, '')).status).toBe(400);
    expect((await createHabit(a, 'x'.repeat(81))).status).toBe(400);
    expect((await a.post('/api/habits', { name: 'Ok', userId: '507f1f77bcf86cd799439011' })).status).toBe(400);

    const id = (await createHabit(a, 'Read')).body.data.habit._id;
    expect((await checkin(a, id, { date: '2026-02-30', done: true })).status).toBe(400);
    expect((await checkin(a, id, { date: '2026-12-16', done: 'yes' })).status).toBe(400);
    expect((await checkin(a, id, { date: '16-12-2026', done: true })).status).toBe(400);
    expect((await a.get('/api/habits?from=2026-12-18&to=2026-12-16')).status).toBe(400);
    expect((await a.patch('/api/habits/not-an-id/checkins', { date: '2026-12-16', done: true })).status).toBe(400);

    await checkin(a, id, { date: '2026-12-16', done: true });
    // Bob cannot see, check in, or delete Alice's habit — 404, not 403.
    expect((await b.get('/api/habits')).body.data.habits).toEqual([]);
    expect((await checkin(b, id, { date: '2026-12-16', done: true })).status).toBe(404);
    expect((await checkin(b, id, { date: '2026-12-16', done: false })).status).toBe(404);
    expect((await b.delete(`/api/habits/${id}`)).status).toBe(404);
    expect(await HabitLog.countDocuments({ habitId: id })).toBe(1);
  });

  it('requires auth and CSRF', async () => {
    const anonymous = await makeClient(app);
    expect((await anonymous.get('/api/habits')).status).toBe(401);
    expect((await anonymous.post('/api/habits', { name: 'X' })).status).toBe(401);
    expect((await a.postWithoutCsrf('/api/habits', { name: 'X' })).status).toBe(403);
  });
});

describe('focus sessions', () => {
  it('logs a completed session for the signed-in user only', async () => {
    const res = await a.post('/api/focus/sessions', { minutes: 25 });
    expect(res.status).toBe(201);
    expect(res.body.data.session).toMatchObject({ minutes: 25 });
    expect(res.body.data.session.userId).toBeTruthy();
    expect(res.body.data.session.endedAt).toBeTruthy();

    for (const body of [{ minutes: 0 }, { minutes: 181 }, { minutes: 12.5 }, { minutes: '25' }, { minutes: 25, userId: 'x' }]) {
      expect((await a.post('/api/focus/sessions', body)).status).toBe(400);
    }

    expect(await FocusSession.countDocuments({})).toBe(1);
    const anonymous = await makeClient(app);
    expect((await anonymous.post('/api/focus/sessions', { minutes: 25 })).status).toBe(401);
    expect((await a.postWithoutCsrf('/api/focus/sessions', { minutes: 25 })).status).toBe(403);
  });
});

describe('weekly productivity report', () => {
  let aliceId;
  let bobId;
  let habit1;
  let habit2;

  beforeEach(async () => {
    aliceId = (await a.get('/api/auth/me')).body.data.user._id;
    bobId = (await b.get('/api/auth/me')).body.data.user._id;

    // Local week Mon 2026-12-14 .. Sun 2026-12-20.
    // A completes 2026-12-15T19:00Z = Dec 16 00:30 IST (UTC bucket: Dec 15).
    await seedTask(aliceId, { title: 'A', created: '2026-12-14T10:00:00.000Z', completed: '2026-12-15T19:00:00.000Z' });
    // B completes 2026-12-20T20:00Z = Dec 21 01:30 IST (UTC bucket: Dec 20; outside IST week).
    await seedTask(aliceId, { title: 'B', created: '2026-12-20T20:00:00.000Z', completed: '2026-12-20T20:00:00.000Z' });
    await seedTask(aliceId, {
      title: 'Archived',
      created: '2026-12-15T10:00:00.000Z',
      completed: '2026-12-16T10:00:00.000Z',
      archived: true,
    });
    await seedTask(aliceId, { title: 'Open', created: '2026-12-17T06:00:00.000Z' });
    await seedTask(aliceId, { title: 'Older', created: '2026-12-10T10:00:00.000Z', completed: '2026-12-10T10:00:00.000Z' });
    await seedTask(bobId, { title: 'Bob task', created: '2026-12-16T10:00:00.000Z', completed: '2026-12-16T10:00:00.000Z' });

    await FocusSession.create([
      { userId: aliceId, minutes: 25, endedAt: new Date('2026-12-16T05:00:00.000Z') },
      { userId: aliceId, minutes: 15, endedAt: new Date('2026-12-16T06:00:00.000Z') },
      { userId: aliceId, minutes: 30, endedAt: new Date('2026-12-17T20:00:00.000Z') },
      { userId: bobId, minutes: 60, endedAt: new Date('2026-12-16T06:00:00.000Z') },
    ]);

    habit1 = (await createHabit(a, 'Read')).body.data.habit._id;
    habit2 = (await createHabit(a, 'Walk')).body.data.habit._id;
    await checkin(a, habit1, { date: '2026-12-16', done: true });
    await checkin(a, habit2, { date: '2026-12-16', done: true });
    await checkin(a, habit1, { date: '2026-12-17', done: true });
    await checkin(a, habit1, { date: '2026-12-13', done: true });
  });

  it('buckets real data by the requested timezone and gap-fills every day', async () => {
    const ist = await report(a, 'from=2026-12-14&to=2026-12-20&tz=Asia/Kolkata');
    expect(ist.status).toBe(200);
    const { days, totals } = ist.body.data;
    expect(days.map((day) => day.date)).toEqual([
      '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20',
    ]);
    expect(days[0]).toMatchObject({ tasksCreated: 1, tasksCompleted: 0 });
    expect(days[2]).toMatchObject({ date: '2026-12-16', tasksCompleted: 1, habitsChecked: 2, focusMinutes: 40, focusSessions: 2 });
    expect(days[3]).toMatchObject({ date: '2026-12-17', tasksCreated: 1, habitsChecked: 1, focusMinutes: 0 });
    expect(days[4]).toMatchObject({ date: '2026-12-18', focusMinutes: 30, focusSessions: 1 });
    expect(days[5]).toEqual({
      date: '2026-12-19', tasksCompleted: 0, tasksCreated: 0, focusMinutes: 0, focusSessions: 0, habitsChecked: 0,
    });
    expect(totals).toEqual({ tasksCompleted: 1, tasksCreated: 2, focusMinutes: 70, focusSessions: 3, habitsChecked: 3 });

    const utc = await report(a, 'from=2026-12-14&to=2026-12-20&tz=UTC');
    const utcDays = utc.body.data.days;
    expect(utcDays[1]).toMatchObject({ date: '2026-12-15', tasksCompleted: 1 });
    expect(utcDays[2]).toMatchObject({ date: '2026-12-16', tasksCompleted: 0, focusMinutes: 40, habitsChecked: 2 });
    expect(utcDays[3]).toMatchObject({ date: '2026-12-17', focusMinutes: 30, focusSessions: 1 });
    expect(utcDays[6]).toMatchObject({ date: '2026-12-20', tasksCompleted: 1, tasksCreated: 1 });
    // Task A counted once (Dec 15 UTC), Task B counted in UTC but outside the IST week.
    expect(utc.body.data.totals).toEqual({
      tasksCompleted: 2, tasksCreated: 3, focusMinutes: 70, focusSessions: 3, habitsChecked: 3,
    });
  });

  it('buckets correctly in a zone whose DST change happens at midnight', async () => {
    // America/Santiago springs forward at 00:00 on 2026-09-06 (UTC-4 → UTC-3):
    // local Sep 5 ends at 03:00Z Sep 6, and Sep 6 starts at 04:00Z (01:00 local).
    await seedTask(aliceId, { title: 'Before Sep 5', created: '2026-09-05T03:30:00.000Z' });
    await seedTask(aliceId, {
      title: 'Sep 5 task',
      created: '2026-09-05T04:30:00.000Z',
      completed: '2026-09-06T03:30:00.000Z',
    });
    await seedTask(aliceId, {
      title: 'Sep 6 task',
      created: '2026-09-06T04:30:00.000Z',
      completed: '2026-09-07T03:30:00.000Z',
    });
    await seedTask(aliceId, { title: 'After Sep 7', created: '2026-09-08T03:30:00.000Z' });
    await FocusSession.create([
      { userId: aliceId, minutes: 10, endedAt: new Date('2026-09-06T03:30:00.000Z') },
      { userId: aliceId, minutes: 20, endedAt: new Date('2026-09-06T04:30:00.000Z') },
    ]);

    const res = await report(a, 'from=2026-09-05&to=2026-09-07&tz=America/Santiago');
    expect(res.status).toBe(200);
    expect(res.body.data.days).toEqual([
      { date: '2026-09-05', tasksCompleted: 1, tasksCreated: 1, focusMinutes: 10, focusSessions: 1, habitsChecked: 0 },
      { date: '2026-09-06', tasksCompleted: 0, tasksCreated: 1, focusMinutes: 20, focusSessions: 1, habitsChecked: 0 },
      { date: '2026-09-07', tasksCompleted: 1, tasksCreated: 0, focusMinutes: 0, focusSessions: 0, habitsChecked: 0 },
    ]);
    expect(res.body.data.totals).toEqual({
      tasksCompleted: 2, tasksCreated: 2, focusMinutes: 30, focusSessions: 2, habitsChecked: 0,
    });
  });

  it('keeps reports per user and validates the window', async () => {
    const bobReport = await report(b, 'from=2026-12-14&to=2026-12-20&tz=UTC');
    expect(bobReport.body.data.totals).toEqual({
      tasksCompleted: 1, tasksCreated: 1, focusMinutes: 60, focusSessions: 1, habitsChecked: 0,
    });

    expect((await report(a, 'from=2026-12-14&to=2026-12-20&tz=Mars/Olympus')).status).toBe(400);
    expect((await report(a, 'from=2026-12-20&to=2026-12-14&tz=UTC')).status).toBe(400);
    expect((await report(a, 'from=2026-02-30&to=2026-03-01&tz=UTC')).status).toBe(400);
    expect((await report(a, 'from=2026-12-14&tz=UTC')).status).toBe(400);
    expect((await report(a, 'to=2026-12-20&tz=UTC')).status).toBe(400);
    // 33 inclusive days is too long; 32 is allowed.
    expect((await report(a, 'from=2026-01-01&to=2026-02-02&tz=UTC')).status).toBe(400);
    const wide = await report(a, 'from=2026-01-01&to=2026-02-01&tz=UTC');
    expect(wide.status).toBe(200);
    expect(wide.body.data.days).toHaveLength(32);

    const anonymous = await makeClient(app);
    expect((await anonymous.get('/api/stats/report?from=2026-12-14&to=2026-12-20')).status).toBe(401);
  });
});
