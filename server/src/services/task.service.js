import { addDays, addMonths, addWeeks } from 'date-fns';
import mongoose from 'mongoose';
import { PRIORITY_RANK, Task } from '../models/Task.js';
import { ApiError } from '../utils/ApiError.js';

const DEFAULT_LIMIT = 100;
const FAR_FUTURE = new Date(8640000000000000);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildMatch(userId, filters) {
  // Aggregation pipelines skip Mongoose casting, so the id must already be an ObjectId.
  const match = {
    userId: new mongoose.Types.ObjectId(userId),
    archivedAt: filters.archived ? { $ne: null } : null,
  };

  if (filters.q) {
    const pattern = new RegExp(escapeRegex(filters.q), 'i');
    match.$or = [{ title: pattern }, { description: pattern }];
  }
  if (filters.status) match.status = { $in: filters.status };
  if (filters.priority) match.priority = { $in: filters.priority };

  if (filters.dueFrom || filters.dueTo) {
    match.dueDate = {};
    if (filters.dueFrom) match.dueDate.$gte = filters.dueFrom;
    if (filters.dueTo) match.dueDate.$lte = filters.dueTo;
  }

  return match;
}

export async function listTasks(userId, filters = {}) {
  const sortField = filters.sort ?? 'createdAt';
  const direction = filters.dir ? (filters.dir === 'asc' ? 1 : -1) : sortField === 'dueDate' ? 1 : -1;

  // Undated tasks sort last rather than first, which is what a person expects.
  const sortKey =
    sortField === 'dueDate'
      ? { $ifNull: ['$dueDate', FAR_FUTURE] }
      : sortField === 'priority'
        ? '$priorityRank'
        : `$${sortField}`;

  return Task.aggregate([
    { $match: buildMatch(userId, filters) },
    { $addFields: { sortKey, hasDueTime: { $ifNull: ['$hasDueTime', true] } } },
    { $sort: { sortKey: direction, _id: 1 } },
    { $limit: filters.limit ?? DEFAULT_LIMIT },
    { $unset: 'sortKey' },
  ]);
}

// A cleared deadline has no time; setting a deadline without hasDueTime keeps the timed default.
// shortcut: date-only deadlines arrive as the client's local end-of-day instant because the task
// API has no timezone parameter; a raw API caller must do the same, upgrade if server-side
// timezone conversion is ever needed.
function normalizeDeadline(data) {
  if (!('dueDate' in data)) return data;
  if (data.dueDate === null) return { ...data, hasDueTime: false };
  if (data.hasDueTime === undefined) return { ...data, hasDueTime: true };
  return data;
}

export async function getTask(userId, taskId) {
  const task = await Task.findOne({ _id: taskId, userId });
  if (!task) throw ApiError.notFound('Task not found');
  return task;
}

export function createTask(userId, data) {
  const task = normalizeDeadline(data);
  return Task.create({
    ...task,
    userId,
    completedAt: task.status === 'completed' ? new Date() : null,
  });
}

export async function updateTask(userId, taskId, changes) {
  const update = { ...normalizeDeadline(changes) };
  // findOneAndUpdate skips the document pre-validate hook that normally derives priorityRank.
  if (update.priority) update.priorityRank = PRIORITY_RANK[update.priority] ?? PRIORITY_RANK.medium;

  const task = await Task.findOneAndUpdate({ _id: taskId, userId }, update, {
    new: true,
    runValidators: true,
  });
  if (!task) throw ApiError.notFound('Task not found');
  return task;
}

export async function deleteTask(userId, taskId) {
  const task = await Task.findOneAndDelete({ _id: taskId, userId });
  if (!task) throw ApiError.notFound('Task not found');
}

function addInterval(date, freq, interval) {
  if (freq === 'daily') return addDays(date, interval);
  if (freq === 'weekly') return addWeeks(date, interval);
  return addMonths(date, interval);
}

async function spawnNextOccurrence(task) {
  const recurrence = task.recurrence;
  if (!recurrence || recurrence.freq === 'none') return null;

  const nextDue = addInterval(task.dueDate ?? new Date(), recurrence.freq, recurrence.interval);
  if (recurrence.until && nextDue > recurrence.until) return null;
  if (await Task.exists({ userId: task.userId, recurrenceSource: task._id })) return null;

  return Task.create({
    userId: task.userId,
    title: task.title,
    description: task.description,
    priority: task.priority,
    dueDate: nextDue,
    hasDueTime: task.hasDueTime,
    subtasks: task.subtasks.map((subtask) => ({ title: subtask.title })),
    recurrence: recurrence.toObject(),
    recurrenceSource: task._id,
  });
}

export async function setStatus(userId, taskId, status) {
  const task = await getTask(userId, taskId);
  const wasCompleted = task.status === 'completed';

  task.status = status;
  task.completedAt = status === 'completed' ? new Date() : null;
  await task.save();

  const spawned = !wasCompleted && status === 'completed' ? await spawnNextOccurrence(task) : null;
  return { task, spawned };
}

export async function setArchived(userId, taskId, archived) {
  return updateTask(userId, taskId, { archivedAt: archived ? new Date() : null });
}

export async function addSubtask(userId, taskId, { title }) {
  const task = await getTask(userId, taskId);
  task.subtasks.push({ title });
  await task.save();
  return task;
}

export async function updateSubtask(userId, taskId, subtaskId, changes) {
  const task = await getTask(userId, taskId);
  const subtask = task.subtasks.id(subtaskId);
  if (!subtask) throw ApiError.notFound('Subtask not found');

  Object.assign(subtask, changes);
  await task.save();
  return task;
}

export async function removeSubtask(userId, taskId, subtaskId) {
  const task = await getTask(userId, taskId);
  const subtask = task.subtasks.id(subtaskId);
  if (!subtask) throw ApiError.notFound('Subtask not found');

  subtask.deleteOne();
  await task.save();
  return task;
}
