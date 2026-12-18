import { describe, it, expect, vi, afterEach } from 'vitest';
import { api, ApiError } from '../src/lib/api.js';

function mockFetch(response) {
  global.fetch = vi.fn().mockResolvedValue(response);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('api client', () => {
  it('unwraps the data envelope', async () => {
    mockFetch({ ok: true, status: 200, json: async () => ({ data: { status: 'ok' } }) });
    await expect(api.get('/health')).resolves.toEqual({ status: 'ok' });
  });

  it('returns null for 204 responses', async () => {
    mockFetch({ ok: true, status: 204, json: async () => Promise.reject(new Error('no body')) });
    await expect(api.delete('/tasks/1')).resolves.toBeNull();
  });

  it('throws a typed ApiError with the server code', async () => {
    mockFetch({
      ok: false,
      status: 401,
      json: async () => ({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }),
    });

    const error = await api.get('/auth/me').catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(401);
    expect(error.code).toBe('UNAUTHORIZED');
    expect(error.message).toBe('Authentication required');
  });

  it('sends JSON bodies with credentials included', async () => {
    mockFetch({ ok: true, status: 200, json: async () => ({ data: {} }) });
    await api.post('/tasks', { title: 'Test' });

    const [, init] = global.fetch.mock.calls[0];
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(init.body).toBe(JSON.stringify({ title: 'Test' }));
  });

  it('echoes the CSRF cookie on state-changing requests', async () => {
    document.cookie = 'stm_csrf=abc123';
    mockFetch({ ok: true, status: 200, json: async () => ({ data: {} }) });

    await api.patch('/auth/profile', { name: 'Alice' });

    const [, init] = global.fetch.mock.calls[0];
    expect(init.headers['x-csrf-token']).toBe('abc123');
    document.cookie = 'stm_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  });

});
