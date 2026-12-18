import { DocumentModel } from '../models/Document.js';
import { Folder } from '../models/Folder.js';
import { Note } from '../models/Note.js';
import { ApiError } from '../utils/ApiError.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A folder id in a body must belong to the caller; 404 keeps foreign ids unguessable. */
export async function assertFolder(userId, folderId) {
  if (!folderId) return;
  if (!(await Folder.exists({ _id: folderId, userId }))) throw ApiError.notFound('Folder not found');
}

export async function listFolders(userId) {
  const folders = await Folder.find({ userId });
  // Mongo's default sort is case-sensitive; a person expects alpha before Zebra.
  return folders.sort((left, right) => left.name.localeCompare(right.name));
}

export async function createFolder(userId, { name }) {
  if (await Folder.exists({ userId, name: new RegExp(`^${escapeRegex(name)}$`, 'i') })) {
    throw ApiError.conflict('A folder with that name already exists');
  }
  try {
    return await Folder.create({ userId, name });
  } catch (error) {
    // Lost a race with a concurrent request; the unique collation index caught the duplicate.
    if (error.code === 11000) throw ApiError.conflict('A folder with that name already exists');
    throw error;
  }
}

export async function renameFolder(userId, folderId, { name }) {
  const clash = await Folder.exists({
    userId,
    _id: { $ne: folderId },
    name: new RegExp(`^${escapeRegex(name)}$`, 'i'),
  });
  if (clash) throw ApiError.conflict('A folder with that name already exists');

  let folder;
  try {
    folder = await Folder.findOneAndUpdate(
      { _id: folderId, userId },
      { name },
      { new: true, runValidators: true },
    );
  } catch (error) {
    if (error.code === 11000) throw ApiError.conflict('A folder with that name already exists');
    throw error;
  }
  if (!folder) throw ApiError.notFound('Folder not found');
  return folder;
}

export async function deleteFolder(userId, folderId) {
  const folder = await Folder.findOne({ _id: folderId, userId });
  if (!folder) throw ApiError.notFound('Folder not found');

  // Detach first: notes and documents must outlive their folder even if the delete fails midway.
  await Promise.all([
    Note.updateMany({ userId, folderId }, { folderId: null }),
    DocumentModel.updateMany({ userId, folderId }, { folderId: null }),
  ]);
  await folder.deleteOne();
}
