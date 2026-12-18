import { DocumentModel } from '../models/Document.js';
import { ApiError } from '../utils/ApiError.js';
import { htmlToText } from '../utils/text.js';
import { assertFolder } from './folder.service.js';

const DEFAULT_LIMIT = 100;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function listDocuments(userId, filters = {}) {
  const query = { userId, archivedAt: filters.archived ? { $ne: null } : null };

  // Search runs on the server-derived plain text, so markup names like "strong" never match.
  if (filters.q) {
    const pattern = new RegExp(escapeRegex(filters.q), 'i');
    query.$or = [{ title: pattern }, { contentText: pattern }];
  }
  if (filters.folderId === 'none') query.folderId = null;
  else if (filters.folderId) query.folderId = filters.folderId;

  return DocumentModel.find(query)
    .sort({ updatedAt: -1 })
    .limit(filters.limit ?? DEFAULT_LIMIT);
}

export async function getDocument(userId, documentId) {
  const document = await DocumentModel.findOne({ _id: documentId, userId });
  if (!document) throw ApiError.notFound('Document not found');
  return document;
}

export async function createDocument(userId, data) {
  await assertFolder(userId, data.folderId);
  const contentHtml = data.contentHtml ?? '';
  return DocumentModel.create({
    ...data,
    contentHtml,
    contentText: htmlToText(contentHtml),
    userId,
  });
}

export async function updateDocument(userId, documentId, changes) {
  await assertFolder(userId, changes.folderId);
  const update = { ...changes };
  if ('contentHtml' in update) update.contentText = htmlToText(update.contentHtml ?? '');

  const document = await DocumentModel.findOneAndUpdate({ _id: documentId, userId }, update, {
    new: true,
    runValidators: true,
  });
  if (!document) throw ApiError.notFound('Document not found');
  return document;
}

export async function deleteDocument(userId, documentId) {
  const document = await DocumentModel.findOneAndDelete({ _id: documentId, userId });
  if (!document) throw ApiError.notFound('Document not found');
}

export async function setArchived(userId, documentId, archived) {
  return updateDocument(userId, documentId, { archivedAt: archived ? new Date() : null });
}
