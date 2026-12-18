import { setSessionCookie, clearSessionCookie } from '../middleware/auth.js';
import * as authService from '../services/auth.service.js';

export async function register(req, res) {
  const user = await authService.registerUser(req.body);
  setSessionCookie(res, authService.signToken(user.id));
  res.status(201).json({ data: { user } });
}

export async function login(req, res) {
  const user = await authService.authenticate(req.body);
  setSessionCookie(res, authService.signToken(user.id));
  res.json({ data: { user } });
}

export function logout(req, res) {
  clearSessionCookie(res);
  res.status(204).end();
}

export function me(req, res) {
  res.json({ data: { user: req.user } });
}

export async function updateProfile(req, res) {
  const user = await authService.updateProfile(req.user.id, req.body);
  res.json({ data: { user } });
}

export async function changePassword(req, res) {
  const user = await authService.changePassword(req.user.id, req.body);
  // Reissue so the current session survives a password change.
  setSessionCookie(res, authService.signToken(user.id));
  res.json({ data: { user } });
}
