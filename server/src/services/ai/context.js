import { Note } from '../../models/Note.js';
import { Task } from '../../models/Task.js';
import { addDaysToDateString, zonedTimeToUtc } from '../../utils/dates.js';
import { excerpt } from '../../utils/text.js';
import { listDocuments } from '../document.service.js';
import { getNote, listNotes } from '../note.service.js';
import { listTasks } from '../task.service.js';

const OPEN_STATUSES = ['pending', 'in_progress'];
const MAX_QUERY_CHARS = 100;

/**
 * Narrowly scoped tools for the assistant. Every query is filtered by the authenticated
 * userId and reuses the normal services, so the model never gets database access.
 */

function taskSummary(task) {
  return {
    title: task.title,
    priority: task.priority,
    status: task.status,
    dueDate: task.dueDate ? new Date(task.dueDate).toISOString() : null,
  };
}

/** Loads only the workspace records a classified read-only question asks for. */
export async function loadWorkspaceAnswer(userId, scope, { today, timezone, now = new Date() }) {
  switch (scope.type) {
    case 'open_task_count': {
      const [pending, inProgress] = await Promise.all([
        Task.countDocuments({ userId, archivedAt: null, status: 'pending' }),
        Task.countDocuments({ userId, archivedAt: null, status: 'in_progress' }),
      ]);
      return { type: scope.type, pending, inProgress, total: pending + inProgress };
    }

    case 'open_tasks': {
      const total = await Task.countDocuments({
        userId,
        archivedAt: null,
        status: { $in: OPEN_STATUSES },
      });
      const tasks = await listTasks(userId, {
        status: OPEN_STATUSES,
        sort: 'dueDate',
        dir: 'asc',
        limit: 15,
      });
      return { type: scope.type, total, tasks: tasks.map(taskSummary) };
    }

    case 'tasks_due_tomorrow':
    case 'tasks_due_today': {
      const date = addDaysToDateString(today, scope.type === 'tasks_due_tomorrow' ? 1 : 0);
      const dayFrom = zonedTimeToUtc(date, '00:00', timezone);
      const dayTo = new Date(
        zonedTimeToUtc(addDaysToDateString(date, 1), '00:00', timezone).getTime() - 1,
      );
      const tasks = await listTasks(userId, {
        status: OPEN_STATUSES,
        dueFrom: dayFrom,
        dueTo: dayTo,
        sort: 'dueDate',
        dir: 'asc',
        limit: 15,
      });
      return { type: scope.type, date, tasks: tasks.map(taskSummary) };
    }

    case 'overdue_tasks': {
      const total = await Task.countDocuments({
        userId,
        archivedAt: null,
        status: { $in: OPEN_STATUSES },
        dueDate: { $ne: null, $lte: now },
      });
      const tasks = await listTasks(userId, {
        status: OPEN_STATUSES,
        dueTo: now,
        sort: 'dueDate',
        dir: 'asc',
        limit: 15,
      });
      return { type: scope.type, total, tasks: tasks.map(taskSummary) };
    }

    case 'completed_tasks': {
      const total = await Task.countDocuments({ userId, archivedAt: null, status: 'completed' });
      const tasks = await listTasks(userId, {
        status: ['completed'],
        sort: 'completedAt',
        dir: 'desc',
        limit: 15,
      });
      return { type: scope.type, total, tasks: tasks.map(taskSummary) };
    }

    case 'notes_summary': {
      const notes = await listNotes(userId, { limit: 5 });
      return {
        type: scope.type,
        total: notes.length,
        notes: notes.map((note) => ({
          title: note.title || 'Untitled note',
          content: String(note.content ?? '').replace(/\s+/g, ' ').trim().slice(0, 1500),
        })),
      };
    }

    case 'notes_search': {
      const query = String(scope.query ?? '').trim().slice(0, MAX_QUERY_CHARS);
      const notes = await listNotes(userId, { ...(query ? { q: query } : {}), limit: 200 });
      return {
        type: scope.type,
        query,
        total: notes.length,
        notes: notes.slice(0, 15).map((note) => ({
          title: note.title || 'Untitled note',
          excerpt: excerpt(note.content, 160),
        })),
      };
    }

    case 'documents_list': {
      const query = String(scope.query ?? '').trim().slice(0, MAX_QUERY_CHARS);
      const documents = await listDocuments(userId, { ...(query ? { q: query } : {}), limit: 200 });
      return {
        type: scope.type,
        query,
        total: documents.length,
        documents: documents.slice(0, 15).map((document) => ({
          title: document.title || 'Untitled document',
          excerpt: excerpt(document.contentText, 160),
        })),
      };
    }

    default:
      return null;
  }
}

export async function searchWorkspace(userId, query) {
  const q = String(query ?? '').trim().slice(0, MAX_QUERY_CHARS);
  if (!q) return [];

  const [tasks, notes, documents] = await Promise.all([
    listTasks(userId, { q, limit: 5 }),
    listNotes(userId, { q, limit: 5 }),
    listDocuments(userId, { q, limit: 5 }),
  ]);

  return [
    ...tasks.map((task) => ({
      type: 'task',
      id: String(task._id),
      title: task.title,
      excerpt: excerpt(task.description || `${task.priority} priority · ${task.status}`, 120),
    })),
    ...notes.map((note) => ({
      type: 'note',
      id: String(note._id),
      title: note.title || 'Untitled note',
      excerpt: excerpt(note.content, 120),
    })),
    ...documents.map((document) => ({
      type: 'document',
      id: String(document._id),
      title: document.title || 'Untitled document',
      excerpt: excerpt(document.contentText, 120),
    })),
  ];
}

/** Notes chosen by the user (404 when not theirs), or the latest 15 non-archived notes. */
export function loadNotesForConversion(userId, noteIds) {
  if (noteIds?.length) return Promise.all(noteIds.map((noteId) => getNote(userId, noteId)));
  return Note.find({ userId, archivedAt: null }).sort({ updatedAt: -1 }).limit(15);
}

export async function loadOpenTasks(userId, { dayFrom, dayTo } = {}) {
  const tasks = await listTasks(userId, {
    status: OPEN_STATUSES,
    ...(dayFrom ? { dueFrom: dayFrom } : {}),
    ...(dayTo ? { dueTo: dayTo } : {}),
    sort: 'priority',
    dir: 'desc',
    limit: 30,
  });
  return tasks.slice(0, 15).map((task) => ({
    title: task.title,
    priority: task.priority,
    dueDate: task.dueDate ? new Date(task.dueDate).toISOString() : null,
  }));
}
