import * as taskService from '../services/task.service.js';

export async function list(req, res) {
  const tasks = await taskService.listTasks(req.user.id, req.validQuery);
  res.json({ data: { tasks } });
}

export async function get(req, res) {
  const task = await taskService.getTask(req.user.id, req.params.id);
  res.json({ data: { task } });
}

export async function create(req, res) {
  const task = await taskService.createTask(req.user.id, req.body);
  res.status(201).json({ data: { task } });
}

export async function update(req, res) {
  const task = await taskService.updateTask(req.user.id, req.params.id, req.body);
  res.json({ data: { task } });
}

export async function remove(req, res) {
  await taskService.deleteTask(req.user.id, req.params.id);
  res.status(204).end();
}

export async function setStatus(req, res) {
  const { task, spawned } = await taskService.setStatus(
    req.user.id,
    req.params.id,
    req.body.status,
  );
  res.json({ data: { task, spawned } });
}

export async function setArchived(req, res) {
  const task = await taskService.setArchived(req.user.id, req.params.id, req.body.archived);
  res.json({ data: { task } });
}

export async function addSubtask(req, res) {
  const task = await taskService.addSubtask(req.user.id, req.params.id, req.body);
  res.status(201).json({ data: { task } });
}

export async function updateSubtask(req, res) {
  const task = await taskService.updateSubtask(
    req.user.id,
    req.params.id,
    req.params.subtaskId,
    req.body,
  );
  res.json({ data: { task } });
}

export async function removeSubtask(req, res) {
  const task = await taskService.removeSubtask(req.user.id, req.params.id, req.params.subtaskId);
  res.json({ data: { task } });
}
