import { describe, it, expect } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockApi, ok, testUser } from './helpers/mockApi.js';
import { renderApp } from './helpers/renderApp.jsx';

const task = {
  _id: '507f1f77bcf86cd799439099',
  userId: testUser._id,
  title: 'Buy milk',
  description: '',
  priority: 'high',
  status: 'pending',
  dueDate: null,
  completedAt: null,
  archivedAt: null,
  subtasks: [],
  recurrence: null,
  createdAt: '2026-06-01T09:00:00.000Z',
  updatedAt: '2026-06-01T09:00:00.000Z',
};

function withTask(handlers = []) {
  return mockApi({
    user: testUser,
    handlers: [[/^GET \/api\/tasks/, () => ok({ tasks: [task] })], ...handlers],
  });
}

describe('task list', () => {
  it('renders tasks from the API', async () => {
    withTask();
    renderApp('/tasks');

    expect(await screen.findByText('Buy milk')).toBeInTheDocument();
    // The filter dropdown also contains the word "High", so target the badge span.
    expect(screen.getByText('High', { selector: 'span' })).toBeInTheDocument();
  });

  it('marks a task complete through the API', async () => {
    const fetchMock = withTask([
      [/^PATCH \/api\/tasks\/[^/]+\/status/, () => ok({ task: { ...task, status: 'completed' } })],
    ]);
    renderApp('/tasks');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Complete Buy milk' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/status'));
      expect(call).toBeTruthy();
      expect(JSON.parse(call[1].body)).toEqual({ status: 'completed' });
    });
  });

  it('creates a task from quick add', async () => {
    const fetchMock = withTask([
      [/^POST \/api\/tasks$/, () => ok({ task: { ...task, title: 'Call plumber' } })],
    ]);
    renderApp('/tasks');

    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Quick add task'), 'Call plumber{Enter}');

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url, init]) => init.method === 'POST');
      expect(JSON.parse(call[1].body)).toEqual({ title: 'Call plumber' });
    });
  });
});

describe('URL search', () => {
  it('starts filtered when ?q= is in the URL', async () => {
    const fetchMock = withTask();
    renderApp('/tasks?q=milk');

    expect(await screen.findByDisplayValue('milk')).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('q=milk'))).toBe(true);
    });
  });
});

describe('empty and error states', () => {
  it('shows an empty state when there are no tasks', async () => {
    mockApi({ user: testUser });
    renderApp('/tasks');

    expect(await screen.findByText('No tasks here')).toBeInTheDocument();
  });

  it('shows an error state when the list fails', async () => {
    mockApi({
      user: testUser,
      handlers: [
        [
          /^GET \/api\/tasks/,
          () => ({ ok: false, status: 500, json: async () => ({ error: { code: 'INTERNAL_ERROR', message: 'Boom' } }) }),
        ],
      ],
    });
    renderApp('/tasks');

    expect(await screen.findByText('Could not load tasks')).toBeInTheDocument();
    expect(screen.getByText('Boom')).toBeInTheDocument();
  });
});
