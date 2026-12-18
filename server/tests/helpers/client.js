import request from 'supertest';

/**
 * A cookie-aware client that also echoes the CSRF token, like the browser does.
 * Cookies are tracked manually so tests can inspect them and drop the CSRF header.
 */
export async function makeClient(app) {
  const cookies = new Map();

  function store(res) {
    for (const raw of res.headers['set-cookie'] ?? []) {
      const [pair] = raw.split(';');
      const index = pair.indexOf('=');
      const name = pair.slice(0, index);
      const value = pair.slice(index + 1);
      if (value) cookies.set(name, value);
      else cookies.delete(name);
    }
  }

  async function call(method, url, body, { csrf = true } = {}) {
    let req = request(app)[method](url);
    if (cookies.size) req = req.set('Cookie', cookieHeader(cookies));
    if (csrf && !['get', 'head'].includes(method) && cookies.get('stm_csrf')) {
      req = req.set('x-csrf-token', cookies.get('stm_csrf'));
    }
    if (body !== undefined) req = req.send(body);

    const res = await req;
    store(res);
    return res;
  }

  // Any GET primes the CSRF cookie, exactly like the SPA's first /auth/me call.
  await call('get', '/api/health');

  return {
    cookies,
    get: (url, options) => call('get', url, undefined, options),
    post: (url, body, options) => call('post', url, body, options),
    patch: (url, body, options) => call('patch', url, body, options),
    delete: (url, options) => call('delete', url, undefined, options),
    /** Sets the auth cookie but omits the CSRF header, to prove the guard works. */
    postWithoutCsrf: (url, body) => call('post', url, body, { csrf: false }),
  };
}

export function cookieHeader(cookies) {
  return [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
}
