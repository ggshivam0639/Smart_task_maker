import { vi } from 'vitest';

export const testUser = {
  _id: '507f1f77bcf86cd799439011',
  name: 'Alice Smith',
  email: 'alice@example.com',
  timezone: 'UTC',
  avatar: null,
};

export function ok(data, status = 200) {
  return { ok: status < 400, status, json: async () => ({ data }) };
}

export function fail(status, code, message) {
  return { ok: false, status, json: async () => ({ error: { code, message } }) };
}

/**
 * Stubs fetch per "METHOD /path". Handlers run before the two defaults,
 * so a test can override /auth/me or simulate a failed login.
 */
export function mockApi({ user = testUser, handlers = [] } = {}) {
  global.fetch = vi.fn(async (input, init = {}) => {
    const method = (init.method ?? 'GET').toUpperCase();
    const url = typeof input === 'string' ? input : input.url;
    const key = `${method} ${url}`;

    for (const [pattern, handler] of handlers) {
      if (pattern.test(key)) return handler({ url, init });
    }

    if (key === 'GET /api/auth/me') {
      return user ? ok({ user }) : fail(401, 'UNAUTHORIZED', 'Authentication required');
    }
    if (key === 'GET /api/health') {
      return ok({ status: 'ok', env: 'test', time: new Date().toISOString() });
    }
    if (key.startsWith('GET /api/notes/tags')) {
      return ok({ tags: [] });
    }
    if (key.startsWith('GET /api/notes')) {
      return ok({ notes: [] });
    }
    if (key === 'GET /api/ai/conversations') {
      return ok({ conversations: [] });
    }
    if (key === 'GET /api/ai/status') {
      return ok({
        status: {
          provider: 'stub',
          mode: 'demo',
          live: false,
          model: null,
          missing: ['AI_PROVIDER=openai-compatible', 'AI_API_KEY'],
          message:
            'Demo mode: replies come from the built-in deterministic stub, not a live language model. Grammar correction and summarization are unavailable until a live provider is configured.',
          setup:
            'To enable live AI, set AI_PROVIDER=openai-compatible and AI_API_KEY in server/.env (optionally AI_BASE_URL and AI_MODEL), then restart the API.',
        },
      });
    }
    if (key.startsWith('GET /api/folders')) {
      return ok({ folders: [] });
    }
    if (key.startsWith('GET /api/documents')) {
      return ok({ documents: [] });
    }
    if (key.startsWith('GET /api/tasks')) {
      return ok({ tasks: [] });
    }
    if (key.startsWith('GET /api/habits')) {
      return ok({ habits: [] });
    }
    if (key.startsWith('GET /api/stats/report')) {
      return ok({
        from: '',
        to: '',
        tz: 'UTC',
        totals: {
          tasksCompleted: 0,
          tasksCreated: 0,
          focusMinutes: 0,
          focusSessions: 0,
          habitsChecked: 0,
        },
        days: [],
      });
    }
    if (key.startsWith('GET /api/stats/summary')) {
      return ok({
        total: 0,
        open: 0,
        completed: 0,
        overdue: 0,
        dueToday: 0,
        upcoming: 0,
        trend: [],
      });
    }

    throw new Error(`Unhandled request in test: ${key}`);
  });

  return global.fetch;
}
