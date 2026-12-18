import * as statsService from '../services/stats.service.js';

export async function summary(req, res) {
  const data = await statsService.getSummary(req.user.id, req.validQuery);
  res.json({ data });
}

export async function report(req, res) {
  const data = await statsService.getReport(req.user.id, req.validQuery);
  res.json({ data });
}
