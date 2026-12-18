import { env } from '../config/env.js';

/**
 * Per-user assistant limits. shortcut: in-memory, so counts reset on restart and
 * are per process; move to a shared store if the API runs more than one instance.
 */
export function createAiLimiter({ windowMs, max, dailyMax }) {
  const windows = new Map();
  const days = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const key = req.user.id;
    const day = new Date(now).toISOString().slice(0, 10);

    // Keep the maps from growing without bound in a long-running process.
    if (windows.size > 500) {
      for (const [id, entry] of windows) if (now - entry.start >= windowMs) windows.delete(id);
    }
    if (days.size > 500) {
      for (const [id, entry] of days) if (entry.day !== day) days.delete(id);
    }

    let window = windows.get(key);
    if (!window || now - window.start >= windowMs) {
      window = { start: now, count: 0 };
      windows.set(key, window);
    }
    window.count += 1;

    let daily = days.get(key);
    if (!daily || daily.day !== day) {
      daily = { day, count: 0 };
      days.set(key, daily);
    }
    daily.count += 1;

    if (window.count > max) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((window.start + windowMs - now) / 1000))));
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Too many assistant requests. Wait a moment and try again.' },
      });
      return;
    }
    if (daily.count > dailyMax) {
      // The daily quota resets at 00:00 UTC, so tell the client how long that is.
      const nextDay = Date.parse(`${day}T00:00:00.000Z`) + 86_400_000;
      res.set('Retry-After', String(Math.max(1, Math.ceil((nextDay - now) / 1000))));
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Daily assistant request limit reached. Try again tomorrow.' },
      });
      return;
    }

    next();
  };
}

export const aiLimiter = createAiLimiter({
  windowMs: env.AI_RATE_LIMIT_WINDOW_MS,
  max: env.AI_RATE_LIMIT_MAX,
  dailyMax: env.AI_DAILY_LIMIT,
});
