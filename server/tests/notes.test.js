import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { app } from '../src/app.js';
import { connectTestDB, clearTestDB, disconnectTestDB } from './helpers/db.js';
import { makeClient } from './helpers/client.js';

const alice = { name: 'Alice', email: 'alice@example.com', password: 'password123' };
const bob = { name: 'Bob', email: 'bob@example.com', password: 'password456' };

let a;
let b;

beforeAll(connectTestDB);
afterAll(disconnectTestDB);

beforeEach(async () => {
  await clearTestDB();
  a = await makeClient(app);
  b = await makeClient(app);
  await a.post('/api/auth/register', alice);
  await b.post('/api/auth/register', bob);
});

const createNote = (client, body = {}) => client.post('/api/notes', body);
const listNotes = (client, qs = '') => client.get(`/api/notes${qs ? `?${qs}` : ''}`);
const createFolder = (client, name) => client.post('/api/folders', { name });

describe('notes: ownership', () => {
  it('keeps one user out of another user\'s note', async () => {
    const created = await createNote(a, { title: 'Private', content: 'Secret' });
    const id = created.body.data.note._id;

    expect((await b.get(`/api/notes/${id}`)).status).toBe(404);
    expect((await b.patch(`/api/notes/${id}`, { title: 'Hijack' })).status).toBe(404);
    expect((await b.delete(`/api/notes/${id}`)).status).toBe(404);
    expect((await b.patch(`/api/notes/${id}/archive`, { archived: true })).status).toBe(404);

    const owned = await a.get(`/api/notes/${id}`);
    expect(owned.body.data.note.title).toBe('Private');
    expect((await listNotes(b)).body.data.notes).toHaveLength(0);
  });

  it('keeps folders private and refuses a foreign folder id', async () => {
    const folder = await createFolder(a, 'Work');
    const folderId = folder.body.data.folder._id;

    expect((await b.get('/api/folders')).body.data.folders).toHaveLength(0);
    expect((await b.patch(`/api/folders/${folderId}`, { name: 'Mine now' })).status).toBe(404);
    expect((await b.delete(`/api/folders/${folderId}`)).status).toBe(404);

    // Filing a note into someone else's folder leaks nothing.
    expect((await createNote(b, { title: 'x', folderId })).status).toBe(404);

    expect((await a.get('/api/folders')).body.data.folders).toHaveLength(1);
  });

  it('requires authentication', async () => {
    const anonymous = await makeClient(app);
    expect((await anonymous.get('/api/notes')).status).toBe(401);
    expect((await anonymous.post('/api/notes', { title: 'x' })).status).toBe(401);
    expect((await anonymous.get('/api/folders')).status).toBe(401);
  });
});

describe('notes: create and update', () => {
  it('applies defaults and normalises tags and title', async () => {
    const res = await createNote(a, {
      title: '  Grocery ideas  ',
      content: '# List\n- milk',
      tags: ['Home', 'home', '  errands  '],
    });

    expect(res.status).toBe(201);
    expect(res.body.data.note).toMatchObject({
      title: 'Grocery ideas',
      content: '# List\n- milk',
      tags: ['home', 'errands'],
      pinned: false,
      archivedAt: null,
      folderId: null,
    });

    // Unknown fields are dropped at the boundary, not written.
    const ignored = await createNote(a, { title: 'Mine', owner: 'someone' });
    expect(ignored.status).toBe(201);
    expect(ignored.body.data.note).not.toHaveProperty('owner');
  });

  it('rejects bad input instead of guessing', async () => {
    expect((await createNote(a, { title: 'x'.repeat(201) })).status).toBe(400);
    expect((await createNote(a, { tags: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'] })).status).toBe(400);
    expect((await a.get('/api/notes/not-an-id')).status).toBe(400);
  });

  it('edits content, tags and pin state', async () => {
    const created = await createNote(a, { title: 'Draft' });
    const id = created.body.data.note._id;

    const updated = await a.patch(`/api/notes/${id}`, {
      title: 'Final',
      content: 'Body text',
      tags: ['Work'],
      pinned: true,
    });

    expect(updated.body.data.note).toMatchObject({
      title: 'Final',
      content: 'Body text',
      tags: ['work'],
      pinned: true,
    });
    expect((await a.patch(`/api/notes/${id}`, {})).status).toBe(400);
  });

  it('files a note into a folder and clears it with null', async () => {
    const folder = await createFolder(a, 'Ideas');
    const folderId = folder.body.data.folder._id;
    const created = await createNote(a, { title: 'Filed', folderId });

    expect(created.body.data.note.folderId).toBe(folderId);

    const cleared = await a.patch(`/api/notes/${created.body.data.note._id}`, { folderId: null });
    expect(cleared.body.data.note.folderId).toBeNull();

    expect(
      (await a.patch(`/api/notes/${created.body.data.note._id}`, {
        folderId: '0123456789abcdef01234567',
      })).status,
    ).toBe(404);
  });

  it('archives and restores a note', async () => {
    const created = await createNote(a, { title: 'Old' });
    const id = created.body.data.note._id;

    const archived = await a.patch(`/api/notes/${id}/archive`, { archived: true });
    expect(archived.body.data.note.archivedAt).toBeTruthy();
    expect((await listNotes(a)).body.data.notes).toHaveLength(0);
    expect((await listNotes(a, 'archived=true')).body.data.notes).toHaveLength(1);

    await a.patch(`/api/notes/${id}/archive`, { archived: false });
    expect((await listNotes(a)).body.data.notes).toHaveLength(1);
  });

  it('deletes a note permanently', async () => {
    const created = await createNote(a, { title: 'Trash me' });
    const id = created.body.data.note._id;

    expect((await a.delete(`/api/notes/${id}`)).status).toBe(204);
    expect((await a.get(`/api/notes/${id}`)).status).toBe(404);
  });
});

describe('notes: search, filters and sorting', () => {
  beforeEach(async () => {
    const folder = await createFolder(a, 'Work');
    const folderId = folder.body.data.folder._id;

    await createNote(a, {
      title: 'Standup notes',
      content: 'Discussed the release train',
      tags: ['work'],
      folderId,
    });
    await createNote(a, { title: 'Gift ideas', content: 'Socks, books', tags: ['personal'] });
    await createNote(a, { title: 'Unfiled thought', content: 'Nothing due' });
    const pinned = await createNote(a, { title: 'Pinned reminder', content: 'Call bank' });
    await a.patch(`/api/notes/${pinned.body.data.note._id}`, { pinned: true });
  });

  it('searches title, content and tags, case-insensitively', async () => {
    expect((await listNotes(a, 'q=STANDUP')).body.data.notes.map((n) => n.title)).toEqual([
      'Standup notes',
    ]);
    expect((await listNotes(a, 'q=release')).body.data.notes.map((n) => n.title)).toEqual([
      'Standup notes',
    ]);
    expect((await listNotes(a, 'q=personal')).body.data.notes.map((n) => n.title)).toEqual([
      'Gift ideas',
    ]);
  });

  it('treats the search term literally', async () => {
    expect((await listNotes(a, `q=${encodeURIComponent('.*')}`)).body.data.notes).toHaveLength(0);
  });

  it('filters by folder, unfiled and tag', async () => {
    const folders = (await a.get('/api/folders')).body.data.folders;
    const filed = await listNotes(a, `folderId=${folders[0]._id}`);
    expect(filed.body.data.notes.map((n) => n.title)).toEqual(['Standup notes']);

    const unfiled = await listNotes(a, 'folderId=none');
    expect(unfiled.body.data.notes.map((n) => n.title)).toEqual([
      'Pinned reminder',
      'Unfiled thought',
      'Gift ideas',
    ]);

    const tagged = await listNotes(a, 'tag=personal');
    expect(tagged.body.data.notes.map((n) => n.title)).toEqual(['Gift ideas']);
  });

  it('keeps pinned notes on top, then newest edit first', async () => {
    const titles = (await listNotes(a)).body.data.notes.map((n) => n.title);
    expect(titles[0]).toBe('Pinned reminder');
    expect(titles).toHaveLength(4);
  });

  it('lists the user\'s tags and ignores archived notes', async () => {
    const notes = (await listNotes(a)).body.data.notes;
    const archived = notes.find((n) => n.title === 'Unfiled thought');
    await a.patch(`/api/notes/${archived._id}/archive`, { archived: true });

    const tags = await a.get('/api/notes/tags');
    expect(tags.status).toBe(200);
    expect(tags.body.data.tags).toEqual(['personal', 'work']);
  });
});

describe('notes: folders', () => {
  it('creates, renames and lists folders alphabetically', async () => {
    await createFolder(a, 'Zebra');
    await createFolder(a, 'alpha');

    const listed = await a.get('/api/folders');
    expect(listed.body.data.folders.map((f) => f.name)).toEqual(['alpha', 'Zebra']);
  });

  it('rejects a duplicate name regardless of case', async () => {
    await createFolder(a, 'Work');
    expect((await createFolder(a, 'work')).status).toBe(409);
    expect((await createFolder(a, '   ')).status).toBe(400);
  });

  it('renames a folder and blocks a clash', async () => {
    await createFolder(a, 'Work');
    const personal = await createFolder(a, 'Personal');
    const id = personal.body.data.folder._id;

    const renamed = await a.patch(`/api/folders/${id}`, { name: 'Life' });
    expect(renamed.body.data.folder.name).toBe('Life');

    expect((await a.patch(`/api/folders/${id}`, { name: 'WORK' })).status).toBe(409);
  });

  it('deletes a folder and keeps its notes', async () => {
    const folder = await createFolder(a, 'Temporary');
    const folderId = folder.body.data.folder._id;
    await createNote(a, { title: 'Keep me', folderId });

    expect((await a.delete(`/api/folders/${folderId}`)).status).toBe(204);

    const notes = (await listNotes(a)).body.data.notes;
    expect(notes).toHaveLength(1);
    expect(notes[0].folderId).toBeNull();
    expect((await a.get('/api/folders')).body.data.folders).toHaveLength(0);
  });
});
