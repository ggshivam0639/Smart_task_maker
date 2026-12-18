import { addDays, endOfDay, startOfDay } from 'date-fns';
import mongoose from 'mongoose';
import { FocusSession } from '../models/FocusSession.js';
import { HabitLog } from '../models/HabitLog.js';
import { Task } from '../models/Task.js';
import { ApiError } from '../utils/ApiError.js';
import { isValidTimeZone } from '../utils/dates.js';

function safeTimeZone(timeZone) {
  if (!timeZone) return 'UTC';
  if (!isValidTimeZone(timeZone)) throw ApiError.badRequest('Invalid timezone');
  return timeZone;
}

const OPEN_STATUSES = ['pending', 'in_progress'];

export async function getSummary(userId, { from, to, tz, days = 7 } = {}) {
  const now = new Date();
  const user = new mongoose.Types.ObjectId(userId);
  const timeZone = safeTimeZone(tz);
  const dayStart = from ?? startOfDay(now);
  const dayEnd = to ?? endOfDay(now);
  const weekAhead = addDays(now, 7);

  const base = { userId: user, archivedAt: null };
  const open = { ...base, status: { $in: OPEN_STATUSES } };

  const [
    total,
    openCount,
    pendingCount,
    inProgressCount,
    completed,
    overdue,
    dueToday,
    upcoming,
    trendRows,
  ] = await Promise.all([
    Task.countDocuments(base),
    Task.countDocuments(open),
    Task.countDocuments({ ...base, status: 'pending' }),
    Task.countDocuments({ ...base, status: 'in_progress' }),
    Task.countDocuments({ ...base, status: 'completed' }),
    Task.countDocuments({ ...open, dueDate: { $ne: null, $lt: now } }),
    Task.countDocuments({ ...base, dueDate: { $ne: null, $gte: dayStart, $lte: dayEnd } }),
    Task.countDocuments({ ...open, dueDate: { $ne: null, $gte: now, $lte: weekAhead } }),
    Task.aggregate([
      {
        $match: {
          ...base,
          status: 'completed',
          completedAt: { $gte: new Date(dayEnd.getTime() - days * 86_400_000) },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$completedAt', timezone: timeZone },
          },
          completed: { $sum: 1 },
        },
      },
    ]),
  ]);

  // Day keys are formatted in the requested timezone and walked back in UTC, so the
  // list never depends on the server's own timezone.
  const dayKey = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const byDay = new Map(trendRows.map((row) => [row._id, row.completed]));
  const lastDay = new Date(`${dayKey.format(dayEnd)}T00:00:00.000Z`).getTime();
  const trend = Array.from({ length: days }, (_, index) => {
    const date = new Date(lastDay - (days - 1 - index) * 86_400_000).toISOString().slice(0, 10);
    return { date, completed: byDay.get(date) ?? 0 };
  });

  return {
    total,
    open: openCount,
    pending: pendingCount,
    inProgress: inProgressCount,
    completed,
    overdue,
    dueToday,
    upcoming,
    trend,
  };
}

function addLocalDay(dateStr) {
  return new Date(Date.parse(`${dateStr}T00:00:00.000Z`) + 86_400_000).toISOString().slice(0, 10);
}

function localDates(from, to) {
  const dates = [];
  for (let date = from; date <= to; date = addLocalDay(date)) dates.push(date);
  return dates;
}

function utcMidnight(dateStr) {
  return Date.parse(`${dateStr}T00:00:00.000Z`);
}

/**
 * Weekly productivity report: completed/created tasks, focus time and habit check-ins per local day.
 *
 * Instants are matched with a deliberately coarse UTC window (timezone offsets are within
 * ±14h) and then bucketed with $dateToString in the requested timezone; buckets outside the
 * requested local dates are simply not read. This avoids computing local midnight, which is
 * ambiguous in zones whose DST change happens at 00:00.
 */
export async function getReport(userId, { from, to, tz } = {}) {
  const user = new mongoose.Types.ObjectId(userId);
  const timeZone = safeTimeZone(tz);
  const dates = localDates(from, to);
  const windowStart = new Date(utcMidnight(from) - 86_400_000);
  const windowEnd = new Date(utcMidnight(addLocalDay(to)) + 2 * 86_400_000);
  const dayBucket = (field) => ({
    $dateToString: { format: '%Y-%m-%d', date: `$${field}`, timezone: timeZone },
  });

  const [completedRows, createdRows, focusRows, habitRows] = await Promise.all([
    Task.aggregate([
      {
        $match: {
          userId: user,
          archivedAt: null,
          status: 'completed',
          completedAt: { $gte: windowStart, $lt: windowEnd },
        },
      },
      { $group: { _id: dayBucket('completedAt'), count: { $sum: 1 } } },
    ]),
    Task.aggregate([
      { $match: { userId: user, archivedAt: null, createdAt: { $gte: windowStart, $lt: windowEnd } } },
      { $group: { _id: dayBucket('createdAt'), count: { $sum: 1 } } },
    ]),
    FocusSession.aggregate([
      { $match: { userId: user, endedAt: { $gte: windowStart, $lt: windowEnd } } },
      {
        $group: {
          _id: dayBucket('endedAt'),
          minutes: { $sum: '$minutes' },
          sessions: { $sum: 1 },
        },
      },
    ]),
    HabitLog.aggregate([
      { $match: { userId: user, date: { $gte: from, $lte: to } } },
      { $group: { _id: '$date', count: { $sum: 1 } } },
    ]),
  ]);

  const byId = (rows) => new Map(rows.map((row) => [row._id, row]));
  const completed = byId(completedRows);
  const created = byId(createdRows);
  const focus = byId(focusRows);
  const habits = byId(habitRows);

  const days = dates.map((date) => ({
    date,
    tasksCompleted: completed.get(date)?.count ?? 0,
    tasksCreated: created.get(date)?.count ?? 0,
    focusMinutes: focus.get(date)?.minutes ?? 0,
    focusSessions: focus.get(date)?.sessions ?? 0,
    habitsChecked: habits.get(date)?.count ?? 0,
  }));

  const totals = days.reduce(
    (sum, day) => ({
      tasksCompleted: sum.tasksCompleted + day.tasksCompleted,
      tasksCreated: sum.tasksCreated + day.tasksCreated,
      focusMinutes: sum.focusMinutes + day.focusMinutes,
      focusSessions: sum.focusSessions + day.focusSessions,
      habitsChecked: sum.habitsChecked + day.habitsChecked,
    }),
    { tasksCompleted: 0, tasksCreated: 0, focusMinutes: 0, focusSessions: 0, habitsChecked: 0 },
  );

  return { from, to, tz: timeZone, totals, days };
}
