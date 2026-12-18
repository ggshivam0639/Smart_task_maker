import { describe, it, expect } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockApi, ok, testUser } from './helpers/mockApi.js';
import { renderApp } from './helpers/renderApp.jsx';

const note = {
  _id: '507f1f77bcf86cd799439077',
  userId: testUser._id,
  title: 'Standup notes',
  content: 'Discussed the release train',
  folderId: null,
  tags: ['work'],
  pinned: false,
  archivedAt: null,
  createdAt: '2026-06-01T09:00:00.000Z',
  updatedAt: '2026-06-01T09:00:00.000Z',
};

function notesApi(extra = []) {
  return mockApi({
    user: testUser,
    handlers: [[/^GET \/api\/notes(\?|$)/, () => ok({ notes: [note] })], ...extra],
  });
}

describe('notes list', () => {
  it('renders notes from the API', async () => {
    notesApi();
    renderApp('/notes');

    expect(await screen.findByText('Standup notes')).toBeInTheDocument();
    expect(screen.getByText('Discussed the release train')).toBeInTheDocument();
    expect(screen.getByText('#work')).toBeInTheDocument();
  });

  it('search is sent to the API', async () => {
    const fetchMock = notesApi();
    renderApp('/notes');

    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Search notes'), 'release');

    await waitFor(
      () => {
        expect(
          fetchMock.mock.calls.some(([url]) => String(url).includes('/api/notes?q=release')),
        ).toBe(true);
      },
      { timeout: 2500 },
    );
  });

  it('shows an empty state when there are no notes', async () => {
    mockApi({ user: testUser });
    renderApp('/notes');

    expect(await screen.findByText('No notes here')).toBeInTheDocument();
  });

  it('shows an error state when the list fails', async () => {
    mockApi({
      user: testUser,
      handlers: [
        [
          /^GET \/api\/notes(\?|$)/,
          () => ({
            ok: false,
            status: 500,
            json: async () => ({ error: { code: 'INTERNAL_ERROR', message: 'Boom' } }),
          }),
        ],
      ],
    });
    renderApp('/notes');

    expect(await screen.findByText('Could not load notes')).toBeInTheDocument();
    expect(screen.getByText('Boom')).toBeInTheDocument();
  });
});

describe('note editor', () => {
  it('creates a note and opens the editor', async () => {
    const created = { ...note, _id: '507f1f77bcf86cd799439078', title: '', content: '' };
    const fetchMock = notesApi([
      [/^POST \/api\/notes$/, () => ok({ note: created }, 201)],
    ]);
    renderApp('/notes');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'New note' }));

    expect(await screen.findByLabelText('Note title')).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url, init]) => init.method === 'POST');
    expect(JSON.parse(call[1].body)).toEqual({ title: '', content: '', folderId: null });
  });

  it('autosaves edited content', async () => {
    let current = { ...note };
    const fetchMock = mockApi({
      user: testUser,
      handlers: [
        [/^GET \/api\/notes(\?|$)/, () => ok({ notes: [current] })],
        [
          /^PATCH \/api\/notes\/[^/]+$/,
          ({ init }) => {
            current = { ...current, ...JSON.parse(init.body), updatedAt: new Date().toISOString() };
            return ok({ note: current });
          },
        ],
      ],
    });
    renderApp('/notes');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Standup notes/ }));
    await user.type(await screen.findByLabelText('Note content'), ' and more');

    await waitFor(
      () => {
        const call = fetchMock.mock.calls.find(([url, init]) => init.method === 'PATCH');
        expect(JSON.parse(call[1].body).content).toContain('and more');
      },
      { timeout: 3000 },
    );
  });

  it('switches between writing and preview', async () => {
    notesApi();
    renderApp('/notes');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Standup notes/ }));
    expect(await screen.findByLabelText('Note content')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(screen.queryByLabelText('Note content')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Write' })).toBeInTheDocument();
  });

  it('creates a folder from the sidebar', async () => {
    const fetchMock = notesApi([
      [
        /^POST \/api\/folders$/,
        () => ok({ folder: { _id: '507f1f77bcf86cd799439079', name: 'Work' } }, 201),
      ],
    ]);
    renderApp('/notes');

    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('New folder name'), 'Work');
    await user.click(screen.getByRole('button', { name: 'Create folder' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([, init]) => init.method === 'POST');
      expect(call[0]).toContain('/api/folders');
      expect(JSON.parse(call[1].body)).toEqual({ name: 'Work' });
    });
  });
});
