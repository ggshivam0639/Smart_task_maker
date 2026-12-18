import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockApi, ok, fail, testUser } from './helpers/mockApi.js';
import { renderApp } from './helpers/renderApp.jsx';

const doc = {
  _id: '507f1f77bcf86cd799439055',
  userId: testUser._id,
  title: 'Launch plan',
  contentHtml: '<h2>Goals</h2><p>Ship the release</p>',
  contentText: 'Goals Ship the release',
  folderId: null,
  archivedAt: null,
  createdAt: '2026-06-01T09:00:00.000Z',
  updatedAt: '2026-06-01T09:00:00.000Z',
};

afterEach(() => {
  vi.restoreAllMocks();
});

function documentsApi(extra = [], documents = [doc]) {
  return mockApi({
    user: testUser,
    handlers: [
      [/^GET \/api\/documents(\?|$)/, () => ok({ documents })],
      ...extra,
    ],
  });
}

describe('documents list', () => {
  it('renders documents with excerpt and word count', async () => {
    documentsApi();
    renderApp('/documents');

    expect(await screen.findByText('Launch plan')).toBeInTheDocument();
    expect(screen.getByText('Goals Ship the release')).toBeInTheDocument();
    expect(screen.getByText('4 words')).toBeInTheDocument();
  });

  it('search is sent to the API', async () => {
    const fetchMock = documentsApi();
    renderApp('/documents');

    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Search documents'), 'release');

    await waitFor(
      () => {
        expect(
          fetchMock.mock.calls.some(([url]) => String(url).includes('/api/documents?q=release')),
        ).toBe(true);
      },
      { timeout: 2500 },
    );
  });

  it('shows an empty state when there are no documents', async () => {
    documentsApi([], []);
    renderApp('/documents');

    expect(await screen.findByText('No documents here')).toBeInTheDocument();
    expect(screen.getByText('Blank')).toBeInTheDocument();
  });

  it('shows an error state when the list fails', async () => {
    mockApi({
      user: testUser,
      handlers: [
        [/^GET \/api\/documents(\?|$)/, () => fail(500, 'INTERNAL_ERROR', 'Boom')],
      ],
    });
    renderApp('/documents');

    expect(await screen.findByText('Could not load documents')).toBeInTheDocument();
    expect(screen.getByText('Boom')).toBeInTheDocument();
  });
});

describe('document editor', () => {
  it('creates a blank document and opens the editor', async () => {
    const created = { ...doc, _id: '507f1f77bcf86cd799439056', title: '', contentHtml: '' };
    const fetchMock = documentsApi([[/^POST \/api\/documents$/, () => ok({ document: created }, 201)]]);
    renderApp('/documents');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'New document' }));

    expect(await screen.findByLabelText('Document title')).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url, init]) => init.method === 'POST');
    expect(JSON.parse(call[1].body)).toEqual({ title: '', contentHtml: '', folderId: null });
  });

  it('creates a document from a template', async () => {
    const created = {
      ...doc,
      _id: '507f1f77bcf86cd799439057',
      title: 'Meeting notes',
      contentHtml: '<h2>Attendees</h2>',
    };
    const fetchMock = documentsApi([[/^POST \/api\/documents$/, () => ok({ document: created }, 201)]]);
    renderApp('/documents');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Meeting notes/ }));

    expect(await screen.findByLabelText('Document title')).toHaveValue('Meeting notes');
    const call = fetchMock.mock.calls.find(([url, init]) => init.method === 'POST');
    const body = JSON.parse(call[1].body);
    expect(body.title).toBe('Meeting notes');
    expect(body.contentHtml).toContain('<h2>Attendees</h2>');
  });

  it('autosaves an edited title', async () => {
    let current = { ...doc };
    const fetchMock = mockApi({
      user: testUser,
      handlers: [
        [/^GET \/api\/documents(\?|$)/, () => ok({ documents: [current] })],
        [
          /^PATCH \/api\/documents\/[^/]+$/,
          ({ init }) => {
            current = { ...current, ...JSON.parse(init.body), updatedAt: new Date().toISOString() };
            return ok({ document: current });
          },
        ],
      ],
    });
    renderApp('/documents');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Launch plan/ }));
    const title = await screen.findByLabelText('Document title');
    await user.type(title, ' 2026');

    await waitFor(
      () => {
        const call = fetchMock.mock.calls.find(([url, init]) => init.method === 'PATCH');
        expect(JSON.parse(call[1].body).title).toBe('Launch plan 2026');
      },
      { timeout: 3000 },
    );
  });

  it('edits rich content through the toolbar and autosaves', async () => {
    let current = { ...doc };
    const fetchMock = mockApi({
      user: testUser,
      handlers: [
        [/^GET \/api\/documents(\?|$)/, () => ok({ documents: [current] })],
        [
          /^PATCH \/api\/documents\/[^/]+$/,
          ({ init }) => {
            current = { ...current, ...JSON.parse(init.body), updatedAt: new Date().toISOString() };
            return ok({ document: current });
          },
        ],
      ],
    });
    renderApp('/documents');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Launch plan/ }));
    const toolbar = await screen.findByRole('toolbar', { name: 'Formatting' });
    expect(toolbar).toBeInTheDocument();
    expect(screen.getByLabelText('Document content')).toHaveTextContent('Ship the release');
    expect(screen.getAllByText('4 words').length).toBeGreaterThanOrEqual(2);

    await user.click(screen.getByRole('button', { name: 'Divider' }));

    await waitFor(
      () => {
        const call = fetchMock.mock.calls.find(([url, init]) => init.method === 'PATCH');
        expect(JSON.parse(call[1].body).contentHtml).toContain('<hr>');
      },
      { timeout: 3000 },
    );
    expect(screen.getAllByText('4 words').length).toBeGreaterThanOrEqual(2);
  });

  it('shows the formatting toolbar', async () => {
    documentsApi();
    renderApp('/documents');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Launch plan/ }));

    const toolbar = await screen.findByRole('toolbar', { name: 'Formatting' });
    expect(toolbar).toBeInTheDocument();
    for (const label of ['Bold', 'Italic', 'Underline', 'Heading 1', 'Bullet list', 'Quote', 'Undo']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
  });

  it('downloads the current draft as markdown', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:test');
    URL.revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    documentsApi();
    renderApp('/documents');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Launch plan/ }));
    await screen.findByLabelText('Document title');
    await user.click(screen.getByRole('button', { name: 'Export as Markdown' }));

    expect(URL.createObjectURL).toHaveBeenCalledOnce();
    expect(clickSpy).toHaveBeenCalledOnce();
    const anchor = clickSpy.mock.instances[0];
    expect(anchor.download).toBe('launch-plan.md');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test');
  });
});
