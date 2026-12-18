import { describe, it, expect } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { mockApi, ok, testUser } from './helpers/mockApi.js';
import { renderApp } from './helpers/renderApp.jsx';

const task = {
  _id: '507f1f77bcf86cd799439055',
  userId: testUser._id,
  title: 'Move me',
  description: '',
  priority: 'medium',
  status: 'pending',
  dueDate: null,
  hasDueTime: false,
  completedAt: null,
  archivedAt: null,
  subtasks: [],
  recurrence: null,
  createdAt: '2026-06-01T09:00:00.000Z',
  updatedAt: '2026-06-01T09:00:00.000Z',
};

describe('board', () => {
  it('moves a task between columns through the normal status endpoint', async () => {
    const fetchMock = mockApi({
      user: testUser,
      handlers: [
        [/^GET \/api\/tasks/, () => ok({ tasks: [task] })],
        [
          /^PATCH \/api\/tasks\/[^/]+\/status$/,
          () => ok({ task: { ...task, status: 'in_progress' }, spawned: null }),
        ],
      ],
    });
    renderApp('/board');

    const card = await screen.findByText('Move me');
    const column = screen.getByRole('region', { name: 'In progress' });
    const store = new Map();
    const dataTransfer = {
      setData: (type, value) => store.set(type, value),
      getData: (type) => store.get(type) ?? '',
      effectAllowed: 'all',
      dropEffect: 'move',
    };

    fireEvent.dragStart(card.closest('li'), { dataTransfer });
    fireEvent.dragOver(column, { dataTransfer });
    fireEvent.drop(column, { dataTransfer });

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/status'));
      expect(call).toBeTruthy();
      expect(JSON.parse(call[1].body)).toEqual({ status: 'in_progress' });
    });
  });

  it('does nothing when a task is dropped on its current column', async () => {
    const fetchMock = mockApi({
      user: testUser,
      handlers: [[/^GET \/api\/tasks/, () => ok({ tasks: [task] })]],
    });
    renderApp('/board');

    const card = await screen.findByText('Move me');
    const column = screen.getByRole('region', { name: 'Pending' });
    const store = new Map();
    const dataTransfer = {
      setData: (type, value) => store.set(type, value),
      getData: (type) => store.get(type) ?? '',
    };

    fireEvent.dragStart(card.closest('li'), { dataTransfer });
    fireEvent.drop(column, { dataTransfer });

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/status'))).toBe(false);
  });
});
