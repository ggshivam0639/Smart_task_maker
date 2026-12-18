// A dedicated file so the limiter can be configured low without affecting other suites.
process.env.AUTH_RATE_LIMIT_MAX = '2';

const { app } = await import('../src/app.js');
const { makeClient } = await import('./helpers/client.js');
const { describe, it, expect } = await import('vitest');

describe('auth rate limiting', () => {
  it('returns 429 after the attempt limit is exceeded', async () => {
    const client = await makeClient(app);
    const attempt = () => client.post('/api/auth/login', {});

    expect((await attempt()).status).toBe(400);
    expect((await attempt()).status).toBe(400);

    const limited = await attempt();
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
  });
});
