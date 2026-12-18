import * as productivityService from '../services/productivity.service.js';

export async function listHabits(req, res) {
  const habits = await productivityService.listHabits(req.user.id, req.validQuery);
  res.json({ data: { habits } });
}

export async function createHabit(req, res) {
  const habit = await productivityService.createHabit(req.user.id, req.body);
  res.status(201).json({ data: { habit } });
}

export async function deleteHabit(req, res) {
  await productivityService.deleteHabit(req.user.id, req.params.id);
  res.status(204).end();
}

export async function setCheckin(req, res) {
  const checkin = await productivityService.setCheckin(req.user.id, req.params.id, req.body);
  res.json({ data: checkin });
}

export async function logFocus(req, res) {
  const session = await productivityService.logFocusSession(req.user.id, req.body);
  res.status(201).json({ data: { session } });
}
