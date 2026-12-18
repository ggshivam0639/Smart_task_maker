import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  changePasswordSchema,
  loginSchema,
  profileSchema,
  registerSchema,
} from '../validation/auth.schema.js';
import * as auth from '../controllers/auth.controller.js';

// Keyed by IP. 10 attempts per 15 minutes covers normal typos without enabling brute force.
// The limit is overridable so the test suite can exercise auth flows without tripping it.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT_MAX ?? 10),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts, try again later' } },
});

export const authRouter = Router();

authRouter.post('/register', authLimiter, validate({ body: registerSchema }), auth.register);
authRouter.post('/login', authLimiter, validate({ body: loginSchema }), auth.login);
authRouter.post('/logout', auth.logout);

authRouter.get('/me', requireAuth, auth.me);
authRouter.patch('/profile', requireAuth, validate({ body: profileSchema }), auth.updateProfile);
authRouter.patch(
  '/password',
  requireAuth,
  validate({ body: changePasswordSchema }),
  auth.changePassword,
);
