import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { connectTestDB, clearTestDB, disconnectTestDB } from './helpers/db.js';
import { makeClient } from './helpers/client.js';

const alice = { name: 'Alice', email: 'alice@example.com', password: 'password123' };
const bob = { name: 'Bob', email: 'bob@example.com', password: 'password456' };

beforeAll(connectTestDB);
afterAll(disconnectTestDB);
beforeEach(clearTestDB);

const register = (client, user = alice) => client.post('/api/auth/register', user);
const login = (client, user = alice) =>
  client.post('/api/auth/login', { email: user.email, password: user.password });

describe('POST /api/auth/register', () => {
  it('creates a user, returns no password hash and starts a session', async () => {
    const client = await makeClient(app);
    const res = await register(client);

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ name: 'Alice', email: 'alice@example.com' });
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const cookie = res.headers['set-cookie'].join(';');
    expect(cookie).toContain('stm_token=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
  });

  it('lowercases the email so login is case-insensitive', async () => {
    const client = await makeClient(app);
    const res = await register(client, { ...alice, email: 'ALICE@Example.COM' });
    expect(res.body.data.user.email).toBe('alice@example.com');

    const other = await makeClient(app);
    const session = await login(other, { ...alice, email: 'Alice@Example.com' });
    expect(session.status).toBe(200);
  });

  it('rejects a duplicate email with 409', async () => {
    const client = await makeClient(app);
    await register(client);
    const res = await register(client);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('rejects invalid input with per-field details', async () => {
    const client = await makeClient(app);
    const res = await client.post('/api/auth/register', {
      name: 'A',
      email: 'not-an-email',
      password: 'short',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toMatchObject({
      name: expect.any(Array),
      email: expect.any(Array),
      password: expect.any(Array),
    });
  });

  it('accepts an IANA timezone and rejects unknown names and raw offsets', async () => {
    const client = await makeClient(app);
    const good = await register(client, { ...alice, timezone: 'Asia/Kolkata' });
    expect(good.status).toBe(201);
    expect(good.body.data.user.timezone).toBe('Asia/Kolkata');

    for (const timezone of ['Mars/Olympus', '+05:00', 'UTC+5', '']) {
      const bad = await makeClient(app);
      const res = await register(bad, { ...bob, timezone });
      expect(res.status).toBe(400);
    }
  });

  it('ignores an injected _id or userId in the request body', async () => {
    const client = await makeClient(app);
    const forged = '0123456789abcdef01234567';
    const res = await client.post('/api/auth/register', {
      ...alice,
      _id: forged,
      userId: forged,
      passwordHash: 'forged',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user._id).not.toBe(forged);
    expect(res.body.data.user.userId).toBeUndefined();
  });
});

describe('POST /api/auth/login', () => {
  it('signs in with valid credentials', async () => {
    const client = await makeClient(app);
    await register(client);
    const res = await login(client);
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(alice.email);
  });

  it('rejects a wrong password with 401', async () => {
    const client = await makeClient(app);
    await register(client);
    const res = await client.post('/api/auth/login', {
      email: alice.email,
      password: 'wrong-password',
    });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('does not reveal whether the email exists', async () => {
    const client = await makeClient(app);
    await register(client);

    const unknown = await client.post('/api/auth/login', {
      email: 'nobody@example.com',
      password: 'password123',
    });
    const wrongPassword = await client.post('/api/auth/login', {
      email: alice.email,
      password: 'wrong-password',
    });

    expect(unknown.status).toBe(wrongPassword.status);
    expect(unknown.body.error.message).toBe(wrongPassword.body.error.message);
  });
});

describe('session handling', () => {
  it('returns the current user for GET /me', async () => {
    const client = await makeClient(app);
    await register(client);
    const res = await client.get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(alice.email);
  });

  it('rejects a request with no session', async () => {
    const client = await makeClient(app);
    const res = await client.get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('rejects an expired token', async () => {
    const client = await makeClient(app);
    await register(client);
    const me = await client.get('/api/auth/me');
    const userId = me.body.data.user._id;

    const expired = jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: '-10s' });
    client.cookies.set('stm_token', expired);

    const res = await client.get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/expired/i);
  });

  it('rejects a tampered token', async () => {
    const client = await makeClient(app);
    await register(client);
    client.cookies.set('stm_token', 'not.a.jwt');
    const res = await client.get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('clears the session on logout', async () => {
    const client = await makeClient(app);
    await register(client);

    const out = await client.post('/api/auth/logout');
    expect(out.status).toBe(204);
    expect(client.cookies.has('stm_token')).toBe(false);

    const res = await client.get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('keeps two users apart', async () => {
    const first = await makeClient(app);
    const second = await makeClient(app);
    await register(first, alice);
    await register(second, bob);

    const [a, b] = await Promise.all([first.get('/api/auth/me'), second.get('/api/auth/me')]);
    expect(a.body.data.user.email).toBe(alice.email);
    expect(b.body.data.user.email).toBe(bob.email);
  });
});

describe('CSRF protection', () => {
  it('rejects a state-changing request without the CSRF header', async () => {
    const client = await makeClient(app);
    await register(client);

    const res = await client.postWithoutCsrf('/api/auth/logout');
    expect(res.status).toBe(403);
    expect(res.body.error.message).toMatch(/CSRF/i);

    // The session is untouched by the rejected request.
    const me = await client.get('/api/auth/me');
    expect(me.status).toBe(200);
  });

  it('allows safe methods without the CSRF header', async () => {
    const client = await makeClient(app);
    await register(client);
    const res = await client.get('/api/auth/me', { csrf: false });
    expect(res.status).toBe(200);
  });
});

describe('PATCH /api/auth/profile', () => {
  it('updates the profile of the authenticated user', async () => {
    const client = await makeClient(app);
    await register(client);

    const res = await client.patch('/api/auth/profile', { name: 'Alice Cooper', timezone: 'Asia/Kolkata' });
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ name: 'Alice Cooper', timezone: 'Asia/Kolkata' });
  });

  it('requires authentication', async () => {
    const client = await makeClient(app);
    const res = await client.patch('/api/auth/profile', { name: 'Mallory' });
    expect(res.status).toBe(401);
  });

  it('rejects an unknown timezone or offset string', async () => {
    const client = await makeClient(app);
    await register(client);
    for (const timezone of ['Mars/Olympus', '+05:00', '']) {
      const res = await client.patch('/api/auth/profile', { timezone });
      expect(res.status).toBe(400);
    }
    const me = await client.get('/api/auth/me');
    expect(me.body.data.user.timezone).toBe('UTC');
  });

  it('saves curated avatar gallery ids, persists them across refresh and sign-in, and resets to null', async () => {
    const client = await makeClient(app);
    const registered = await register(client);
    expect(registered.body.data.user.avatar).toBeNull();

    const set = await client.patch('/api/auth/profile', { avatar: 'orbit' });
    expect(set.status).toBe(200);
    expect(set.body.data.user.avatar).toBe('orbit');
    expect(set.body.data.user.avatarUrl).toBeUndefined();
    expect((await client.get('/api/auth/me')).body.data.user.avatar).toBe('orbit');

    // A new session (fresh login) still sees the saved gallery id.
    const fresh = await makeClient(app);
    expect((await login(fresh)).status).toBe(200);
    expect((await fresh.get('/api/auth/me')).body.data.user.avatar).toBe('orbit');

    const changed = await client.patch('/api/auth/profile', { avatar: 'sky' });
    expect(changed.status).toBe(200);
    expect(changed.body.data.user.avatar).toBe('sky');

    const reset = await client.patch('/api/auth/profile', { avatar: null });
    expect(reset.status).toBe(200);
    expect(reset.body.data.user.avatar).toBeNull();
    expect((await client.get('/api/auth/me')).body.data.user.avatar).toBeNull();
  });

  it('rejects avatar URLs, unknown ids, non-strings and the removed avatarUrl field', async () => {
    const client = await makeClient(app);
    await register(client);

    const badBodies = [
      { avatar: 'https://example.com/avatar.png' },
      { avatar: 'javascript:alert(1)' },
      { avatar: 'not-an-avatar' },
      { avatar: 'ORBIT' },
      { avatar: '' },
      { avatar: 42 },
      { avatar: { id: 'orbit' } },
      { avatarUrl: 'https://example.com/avatar.png' },
      { avatarUrl: '' },
      { avatar: 'orbit', avatarUrl: 'https://example.com/avatar.png' },
    ];
    for (const body of badBodies) {
      const res = await client.patch('/api/auth/profile', body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.details, JSON.stringify(body)).toBeTruthy();
      if (Object.keys(body).length === 1 && 'avatar' in body) {
        expect(res.body.error.details.avatar, JSON.stringify(body)).toBeTruthy();
      }
    }
    const me = await client.get('/api/auth/me');
    expect(me.body.data.user.avatar).toBeNull();
    expect(me.body.data.user.avatarUrl).toBeUndefined();
  });

  it('keeps avatar changes scoped to the signed-in account', async () => {
    const aliceClient = await makeClient(app);
    const bobClient = await makeClient(app);
    await register(aliceClient);
    await register(bobClient, bob);

    expect((await aliceClient.patch('/api/auth/profile', { avatar: 'prism' })).status).toBe(200);
    expect((await bobClient.patch('/api/auth/profile', { avatar: 'leo' })).status).toBe(200);

    expect((await aliceClient.get('/api/auth/me')).body.data.user.avatar).toBe('prism');
    expect((await bobClient.get('/api/auth/me')).body.data.user.avatar).toBe('leo');

    // Bob cannot target Alice's account through extra body fields.
    for (const extra of [{ userId: 'someone-else' }, { _id: '0123456789abcdef01234567' }]) {
      const res = await bobClient.patch('/api/auth/profile', { avatar: 'sage', ...extra });
      expect(res.status).toBe(400);
    }
    expect((await aliceClient.get('/api/auth/me')).body.data.user.avatar).toBe('prism');
    expect((await bobClient.get('/api/auth/me')).body.data.user.avatar).toBe('leo');

    await bobClient.patch('/api/auth/profile', { avatar: null });
    expect((await bobClient.get('/api/auth/me')).body.data.user.avatar).toBeNull();
    expect((await aliceClient.get('/api/auth/me')).body.data.user.avatar).toBe('prism');
  });

  it('rejects identity fields in the body', async () => {
    const client = await makeClient(app);
    await register(client);
    const res = await client.patch('/api/auth/profile', {
      name: 'Alice',
      _id: '0123456789abcdef01234567',
    });
    expect(res.status).toBe(400);
  });
});

describe('PATCH /api/auth/password', () => {
  it('changes the password and invalidates the old one', async () => {
    const client = await makeClient(app);
    await register(client);

    const res = await client.patch('/api/auth/password', {
      currentPassword: alice.password,
      newPassword: 'brand-new-pass1',
    });
    expect(res.status).toBe(200);

    const fresh = await makeClient(app);
    const oldPassword = await login(fresh);
    expect(oldPassword.status).toBe(401);

    const newPassword = await fresh.post('/api/auth/login', {
      email: alice.email,
      password: 'brand-new-pass1',
    });
    expect(newPassword.status).toBe(200);
  });

  it('rejects an incorrect current password', async () => {
    const client = await makeClient(app);
    await register(client);

    const res = await client.patch('/api/auth/password', {
      currentPassword: 'not-my-password',
      newPassword: 'another-pass1',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.details.currentPassword).toBeTruthy();
  });
});
