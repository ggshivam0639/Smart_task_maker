import crypto from 'node:crypto';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

export const CSRF_COOKIE = 'stm_csrf';
const CSRF_HEADER = 'x-csrf-token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit cookie CSRF defence. SameSite=Lax already blocks cross-site POSTs in
 * modern browsers; this is the second layer for anything that ignores SameSite.
 * The token is readable by JS on purpose: the client must echo it in the header.
 */
export function csrfProtection(req, res, next) {
  let token = req.cookies?.[CSRF_COOKIE];

  if (!token) {
    token = crypto.randomBytes(32).toString('hex');
    res.cookie(CSRF_COOKIE, token, {
      httpOnly: false,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  if (!SAFE_METHODS.has(req.method) && req.get(CSRF_HEADER) !== token) {
    throw ApiError.forbidden('Invalid or missing CSRF token');
  }

  next();
}
