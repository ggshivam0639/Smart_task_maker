import { Note } from '../models/Note.js';
import { ApiError } from '../utils/ApiError.js';
import { assertFolder } from './folder.service.js';

const DEFAULT_LIMIT = 100;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function listNotes(userId, filters = {}) {
  const query = { userId, archivedAt: filters.archived ? { $ne: null } : null };

  if (filters.q) {
    const pattern = new RegExp(escapeRegex(filters.q), 'i');
    query.$or = [{ title: pattern }, { content: pattern }, { tags: pattern }];
  }
  if (filters.tag) query.tags = filters.tag.toLowerCase();
  if (filters.folderId === 'none') query.folderId = null;
  else if (filters.folderId) query.folderId = filters.folderId;

  // Pinned notes stay on top, newest edit wins inside each group.
  return Note.find(query)
    .sort({ pinned: -1, updatedAt: -1 })
    .limit(filters.limit ?? DEFAULT_LIMIT);
}

export async function listTags(userId) {
  const tags = await Note.distinct('tags', { userId, archivedAt: null });
  return tags.sort((a, b) => a.localeCompare(b));
}

export async function getNote(userId, noteId) {
  const note = await Note.findOne({ _id: noteId, userId });
  if (!note) throw ApiError.notFound('Note not found');
  return note;
}

export async function createNote(userId, data) {
  await assertFolder(userId, data.folderId);
  return Note.create({ ...data, userId });
}

export async function updateNote(userId, noteId, changes) {
  await assertFolder(userId, changes.folderId);
  const note = await Note.findOneAndUpdate({ _id: noteId, userId }, changes, {
    new: true,
    runValidators: true,
  });
  if (!note) throw ApiError.notFound('Note not found');
  return note;
}

export async function deleteNote(userId, noteId) {
  const note = await Note.findOneAndDelete({ _id: noteId, userId });
  if (!note) throw ApiError.notFound('Note not found');
}

export async function setArchived(userId, noteId, archived) {
  return updateNote(userId, noteId, { archivedAt: archived ? new Date() : null });
}
