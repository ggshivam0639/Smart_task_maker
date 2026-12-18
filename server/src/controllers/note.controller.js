import * as noteService from '../services/note.service.js';

export async function list(req, res) {
  const notes = await noteService.listNotes(req.user.id, req.validQuery);
  res.json({ data: { notes } });
}

export async function tags(req, res) {
  const tags = await noteService.listTags(req.user.id);
  res.json({ data: { tags } });
}

export async function get(req, res) {
  const note = await noteService.getNote(req.user.id, req.params.id);
  res.json({ data: { note } });
}

export async function create(req, res) {
  const note = await noteService.createNote(req.user.id, req.body);
  res.status(201).json({ data: { note } });
}

export async function update(req, res) {
  const note = await noteService.updateNote(req.user.id, req.params.id, req.body);
  res.json({ data: { note } });
}

export async function remove(req, res) {
  await noteService.deleteNote(req.user.id, req.params.id);
  res.status(204).end();
}

export async function setArchived(req, res) {
  const note = await noteService.setArchived(req.user.id, req.params.id, req.body.archived);
  res.json({ data: { note } });
}
