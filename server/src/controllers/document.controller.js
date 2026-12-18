import * as documentService from '../services/document.service.js';

export async function list(req, res) {
  const documents = await documentService.listDocuments(req.user.id, req.validQuery);
  res.json({ data: { documents } });
}

export async function get(req, res) {
  const document = await documentService.getDocument(req.user.id, req.params.id);
  res.json({ data: { document } });
}

export async function create(req, res) {
  const document = await documentService.createDocument(req.user.id, req.body);
  res.status(201).json({ data: { document } });
}

export async function update(req, res) {
  const document = await documentService.updateDocument(req.user.id, req.params.id, req.body);
  res.json({ data: { document } });
}

export async function remove(req, res) {
  await documentService.deleteDocument(req.user.id, req.params.id);
  res.status(204).end();
}

export async function setArchived(req, res) {
  const document = await documentService.setArchived(req.user.id, req.params.id, req.body.archived);
  res.json({ data: { document } });
}
