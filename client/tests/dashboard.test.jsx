import { describe, it, expect } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockApi, ok, testUser } from './helpers/mockApi.js';
import { renderApp } from './helpers/renderApp.jsx';

const todayTask = {
  _id: '507f1f77bcf86cd799439088',
  userId: testUser._id,
  title: 'Pay rent',
  description: '',
  priority: 'high',
  status: 'pending',
  dueDate: new Date().toISOString(),
  completedAt: null,
  archivedAt: null,
  subtasks: [],
  recurrence: null,
  createdAt: '2026-06-01T09:00:00.000Z',
  updatedAt: '2026-06-01T09:00:00.000Z',
};

function summary(overrides = {}) {
  return {
    total: 12,
    open: 9,
    pending: 6,
    inProgress: 3,
    completed: 3,
    overdue: 2,
    dueToday: 1,
    upcoming: 4,
    trend: [{ date: '2026-06-14', completed: 0 }],
    ...overrides,
  };
}

function dashboardApi({ stats = summary(), tasks = [todayTask], extra = [] } = {}) {
  return mockApi({
    user: testUser,
    handlers: [
      [/^GET \/api\/stats\/summary/, () => ok(stats)],
      [/^GET \/api\/tasks/, () => ok({ tasks })],
      ...extra,
    ],
  });
}

describe('dashboard', () => {
  it('shows the real counters from the stats endpoint', async () => {
    dashboardApi();
    renderApp('/');

    expect(await screen.findByText('Scheduled for today')).toBeInTheDocument();
    expect(screen.getByText('Past their due date')).toBeInTheDocument();
    expect(screen.getByText('Coming up soon')).toBeInTheDocument();
    expect(await screen.findByText('12 tasks in total')).toBeInTheDocument();

    // 9 open tasks counted by the server, rendered as the Overdue value (2).
    const overdueCard = screen.getByText('Past their due date').closest('div');
    expect(overdueCard).toHaveTextContent('2');
    expect(screen.getByText('12 tasks in total').closest('div')).toHaveTextContent('6');
    expect(screen.getByText('Started, not finished').closest('div')).toHaveTextContent('3');
  });

  it('shows All day for a date-only task due today', async () => {
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    dashboardApi({
      tasks: [{ ...todayTask, dueDate: endOfToday.toISOString(), hasDueTime: false }],
    });
    renderApp('/');

    const row = (await screen.findByText('Pay rent')).closest('li');
    expect(within(row).getByText('All day')).toBeInTheDocument();
  });

  it('lists tasks due today and completes one', async () => {
    const fetchMock = dashboardApi({
      extra: [
        [
          /^PATCH \/api\/tasks\/[^/]+\/status/,
          () => ok({ task: { ...todayTask, status: 'completed' }, spawned: null }),
        ],
      ],
    });
    renderApp('/');

    expect(await screen.findByText('Pay rent')).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Complete Pay rent' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/status'));
      expect(JSON.parse(call[1].body)).toEqual({ status: 'completed' });
    });
  });

  it('searches from the topbar and lands on the filtered task list', async () => {
    const fetchMock = dashboardApi();
    renderApp('/');

    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Search all tasks'), 'invoice{Enter}');

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) => String(url).includes('/api/tasks?q=invoice')),
      ).toBe(true);
    });
  });

  it('opens the new task dialog from the topbar', async () => {
    dashboardApi();
    renderApp('/');

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Alice');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'New task' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('New task');
    expect(within(dialog).getByLabelText('Title')).toBeInTheDocument();
  });

  it('lists due tasks in the notifications menu', async () => {
    dashboardApi();
    renderApp('/');

    const user = userEvent.setup();
    const bell = await screen.findByRole('button', { name: /Notifications/ });
    await user.click(bell);

    expect((await screen.findAllByText('Pay rent')).length).toBeGreaterThan(0);
  });
});
