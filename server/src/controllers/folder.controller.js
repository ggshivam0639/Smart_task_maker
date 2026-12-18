import * as folderService from '../services/folder.service.js';

export async function list(req, res) {
  const folders = await folderService.listFolders(req.user.id);
  res.json({ data: { folders } });
}

export async function create(req, res) {
  const folder = await folderService.createFolder(req.user.id, req.body);
  res.status(201).json({ data: { folder } });
}

export async function rename(req, res) {
  const folder = await folderService.renameFolder(req.user.id, req.params.id, req.body);
  res.json({ data: { folder } });
}

export async function remove(req, res) {
  await folderService.deleteFolder(req.user.id, req.params.id);
  res.status(204).end();
}
