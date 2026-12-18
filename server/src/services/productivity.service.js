import { FocusSession } from '../models/FocusSession.js';
import { Habit } from '../models/Habit.js';
import { HabitLog } from '../models/HabitLog.js';
import { ApiError } from '../utils/ApiError.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Habits with their check-in dates (optionally limited to a local-date range). */
export async function listHabits(userId, { from, to } = {}) {
  const habits = await Habit.find({ userId }).sort({ createdAt: 1, _id: 1 });
  if (!habits.length) return [];

  const ids = habits.map((habit) => habit._id);
  const logQuery = { userId, habitId: { $in: ids } };
  if (from || to) {
    logQuery.date = {};
    if (from) logQuery.date.$gte = from;
    if (to) logQuery.date.$lte = to;
  }

  const logs = await HabitLog.find(logQuery).select('habitId date').sort({ date: 1 });
  const byHabit = new Map(ids.map((id) => [String(id), []]));
  for (const log of logs) byHabit.get(String(log.habitId))?.push(log.date);

  return habits.map((habit) => ({
    _id: habit._id,
    name: habit.name,
    createdAt: habit.createdAt,
    updatedAt: habit.updatedAt,
    checkins: byHabit.get(String(habit._id)) ?? [],
  }));
}

export async function createHabit(userId, { name }) {
  if (await Habit.exists({ userId, name: new RegExp(`^${escapeRegex(name)}$`, 'i') })) {
    throw ApiError.conflict('A habit with that name already exists');
  }
  try {
    return await Habit.create({ userId, name });
  } catch (error) {
    // Lost a race with a concurrent request; the unique collation index caught the duplicate.
    if (error.code === 11000) throw ApiError.conflict('A habit with that name already exists');
    throw error;
  }
}

export async function deleteHabit(userId, habitId) {
  const habit = await Habit.findOneAndDelete({ _id: habitId, userId });
  if (!habit) throw ApiError.notFound('Habit not found');
  // Logs only exist for this habit, so remove them too; weekly reports stay truthful.
  await HabitLog.deleteMany({ userId, habitId });
}

export async function setCheckin(userId, habitId, { date, done }) {
  if (!(await Habit.exists({ _id: habitId, userId }))) throw ApiError.notFound('Habit not found');

  if (done) {
    try {
      await HabitLog.updateOne(
        { userId, habitId, date },
        { $setOnInsert: { userId, habitId, date } },
        { upsert: true },
      );
    } catch (error) {
      // Two rapid clicks can race the upsert; the unique index keeps one row, which is already the goal.
      if (error.code !== 11000) throw error;
    }
  } else {
    await HabitLog.deleteOne({ userId, habitId, date });
  }

  return { habitId, date, done };
}

export function logFocusSession(userId, { minutes }) {
  return FocusSession.create({ userId, minutes, endedAt: new Date() });
}
