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

const createDoc = (client, body = {}) => client.post('/api/documents', body);
const listDocs = (client, qs = '') => client.get(`/api/documents${qs ? `?${qs}` : ''}`);
const createFolder = (client, name) => client.post('/api/folders', { name });

describe('documents: ownership', () => {
  it('keeps one user out of another user\'s document', async () => {
    const created = await createDoc(a, { title: 'Private', contentHtml: '<p>Secret</p>' });
    const id = created.body.data.document._id;

    expect((await b.get(`/api/documents/${id}`)).status).toBe(404);
    expect((await b.patch(`/api/documents/${id}`, { title: 'Hijack' })).status).toBe(404);
    expect((await b.delete(`/api/documents/${id}`)).status).toBe(404);
    expect((await b.patch(`/api/documents/${id}/archive`, { archived: true })).status).toBe(404);

    const owned = await a.get(`/api/documents/${id}`);
    expect(owned.body.data.document.title).toBe('Private');
    expect((await listDocs(b)).body.data.documents).toHaveLength(0);
  });

  it('refuses a foreign folder id', async () => {
    const folder = await createFolder(a, 'Work');
    const folderId = folder.body.data.folder._id;

    expect((await createDoc(b, { title: 'x', folderId })).status).toBe(404);
    expect((await b.get(`/api/documents?folderId=${folderId}`)).body.data.documents).toHaveLength(0);
  });

  it('requires authentication', async () => {
    const anonymous = await makeClient(app);
    expect((await anonymous.get('/api/documents')).status).toBe(401);
    expect((await anonymous.post('/api/documents', { title: 'x' })).status).toBe(401);
  });
});

describe('documents: create and update', () => {
  it('derives plain text from the html and trims the title', async () => {
    const res = await createDoc(a, {
      title: '  Launch plan  ',
      contentHtml: '<h1>Launch</h1><p>Ship <strong>phase six</strong> &amp; relax</p>',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.document).toMatchObject({
      title: 'Launch plan',
      contentHtml: '<h1>Launch</h1><p>Ship <strong>phase six</strong> &amp; relax</p>',
      contentText: 'Launch Ship phase six & relax',
      folderId: null,
      archivedAt: null,
    });
  });

  it('recomputes the plain text when the html changes', async () => {
    const created = await createDoc(a, { title: 'Doc', contentHtml: '<p>First draft</p>' });
    const id = created.body.data.document._id;

    const updated = await a.patch(`/api/documents/${id}`, {
      contentHtml: '<p>Second draft</p>',
    });

    expect(updated.body.data.document.contentText).toBe('Second draft');
    expect((await listDocs(a, 'q=first')).body.data.documents).toHaveLength(0);
    expect((await listDocs(a, 'q=second')).body.data.documents).toHaveLength(1);
  });

  it('rejects bad input instead of guessing', async () => {
    expect((await createDoc(a, { title: 'x'.repeat(201) })).status).toBe(400);
    expect((await a.get('/api/documents/not-an-id')).status).toBe(400);
    expect((await createDoc(a, { title: 'x', owner: 'me' })).status).toBe(201);
  });

  it('rejects an empty update', async () => {
    const created = await createDoc(a, { title: 'Doc' });
    const id = created.body.data.document._id;
    expect((await a.patch(`/api/documents/${id}`, {})).status).toBe(400);
  });

  it('files a document into a folder and clears it with null', async () => {
    const folder = await createFolder(a, 'Ideas');
    const folderId = folder.body.data.folder._id;
    const created = await createDoc(a, { title: 'Filed', folderId });
    const id = created.body.data.document._id;

    expect(created.body.data.document.folderId).toBe(folderId);

    const cleared = await a.patch(`/api/documents/${id}`, { folderId: null });
    expect(cleared.body.data.document.folderId).toBeNull();
  });

  it('archives and restores a document', async () => {
    const created = await createDoc(a, { title: 'Old' });
    const id = created.body.data.document._id;

    const archived = await a.patch(`/api/documents/${id}/archive`, { archived: true });
    expect(archived.body.data.document.archivedAt).toBeTruthy();
    expect((await listDocs(a)).body.data.documents).toHaveLength(0);
    expect((await listDocs(a, 'archived=true')).body.data.documents).toHaveLength(1);

    await a.patch(`/api/documents/${id}/archive`, { archived: false });
    expect((await listDocs(a)).body.data.documents).toHaveLength(1);
  });

  it('deletes a document permanently', async () => {
    const created = await createDoc(a, { title: 'Trash me' });
    const id = created.body.data.document._id;

    expect((await a.delete(`/api/documents/${id}`)).status).toBe(204);
    expect((await a.get(`/api/documents/${id}`)).status).toBe(404);
  });
});

describe('documents: search and filters', () => {
  beforeEach(async () => {
    const folder = await createFolder(a, 'Work');
    const folderId = folder.body.data.folder._id;

    await createDoc(a, {
      title: 'Launch plan',
      contentHtml: '<h1>Launch</h1><p>Ship the <strong>release</strong> train</p>',
      folderId,
    });
    await createDoc(a, { title: 'Gift list', contentHtml: '<p>Socks and books</p>' });
  });

  it('searches the title and the visible text, case-insensitively', async () => {
    expect((await listDocs(a, 'q=LAUNCH')).body.data.documents.map((d) => d.title)).toEqual([
      'Launch plan',
    ]);
    expect((await listDocs(a, 'q=release')).body.data.documents.map((d) => d.title)).toEqual([
      'Launch plan',
    ]);
  });

  it('never matches markup names', async () => {
    expect((await listDocs(a, 'q=strong')).body.data.documents).toHaveLength(0);
    expect((await listDocs(a, 'q=h1')).body.data.documents).toHaveLength(0);
  });

  it('treats the search term literally', async () => {
    expect((await listDocs(a, `q=${encodeURIComponent('.*')}`)).body.data.documents).toHaveLength(0);
  });

  it('filters by folder and unfiled', async () => {
    const folders = (await a.get('/api/folders')).body.data.folders;
    const filed = await listDocs(a, `folderId=${folders[0]._id}`);
    expect(filed.body.data.documents.map((d) => d.title)).toEqual(['Launch plan']);

    const unfiled = await listDocs(a, 'folderId=none');
    expect(unfiled.body.data.documents.map((d) => d.title)).toEqual(['Gift list']);
  });
});

describe('documents: folders', () => {
  it('deleting a folder detaches documents and notes but keeps both', async () => {
    const folder = await createFolder(a, 'Temporary');
    const folderId = folder.body.data.folder._id;
    const doc = await createDoc(a, { title: 'Keep me', folderId });
    await a.post('/api/notes', { title: 'Note too', folderId });

    expect((await a.delete(`/api/folders/${folderId}`)).status).toBe(204);

    const documents = (await listDocs(a)).body.data.documents;
    expect(documents).toHaveLength(1);
    expect(documents[0]._id).toBe(doc.body.data.document._id);
    expect(documents[0].folderId).toBeNull();

    const notes = (await a.get('/api/notes')).body.data.notes;
    expect(notes).toHaveLength(1);
    expect(notes[0].folderId).toBeNull();
  });
});
