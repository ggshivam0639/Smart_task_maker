import { describe, it, expect } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  addDays,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  set,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { fail, mockApi, ok, testUser } from './helpers/mockApi.js';
import { renderApp } from './helpers/renderApp.jsx';
import { formatDateRange } from '../src/lib/productivity.js';

const now = new Date();
const today = startOfDay(now);
const weekStart = startOfWeek(now, { weekStartsOn: 1 });
const weekEnd = endOfWeek(now, { weekStartsOn: 1 });
const monthStart = startOfMonth(now);
const monthEnd = endOfMonth(now);

// A day in the current month that is never today (today is always inside this week).
let monthDay = monthStart;
for (let day = monthStart; day <= monthEnd; day = addDays(day, 1)) {
  if (day < weekStart || day > weekEnd) {
    monthDay = day;
    break;
  }
}

const at = (day, hours) => set(day, { hours, minutes: 0, seconds: 0, milliseconds: 0 });

function makeTask(overrides) {
  return {
    _id: 't0',
    userId: testUser._id,
    title: 'Task',
    description: '',
    priority: 'medium',
    status: 'pending',
    dueDate: null,
    completedAt: null,
    archivedAt: null,
    subtasks: [],
    recurrence: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    ...overrides,
  };
}

const tasks = [
  makeTask({
    _id: 't-today',
    title: 'Pay rent',
    description: 'Monthly rent',
    priority: 'high',
    dueDate: at(today, 12).toISOString(),
  }),
  makeTask({
    _id: 't-tomorrow',
    title: 'Call plumber',
    dueDate: at(addDays(today, 1), 10).toISOString(),
  }),
  makeTask({
    _id: 't-done',
    title: 'Finished report',
    status: 'completed',
    completedAt: now.toISOString(),
    dueDate: at(addDays(today, 1), 11).toISOString(),
  }),
  makeTask({
    _id: 't-far',
    title: 'Plan trip',
    dueDate: at(addDays(today, 10), 9).toISOString(),
  }),
  makeTask({
    _id: 't-month',
    title: 'Month planning',
    dueDate: at(monthDay, 12).toISOString(),
  }),
];

/** Behaves like the list endpoint for the filters the calendar sends. */
function taskApi(list = tasks) {
  return mockApi({
    user: testUser,
    handlers: [
      [
        /^GET \/api\/tasks/,
        ({ url }) => {
          const { searchParams } = new URL(url, 'http://localhost');
          const status = searchParams.get('status')?.split(',');
          const dueFrom = searchParams.get('dueFrom');
          const dueTo = searchParams.get('dueTo');
          const filtered = list.filter((task) => {
            if (status && !status.includes(task.status)) return false;
            if (dueFrom && new Date(task.dueDate) < new Date(dueFrom)) return false;
            if (dueTo && new Date(task.dueDate) > new Date(dueTo)) return false;
            return true;
          });
          return ok({ tasks: filtered });
        },
      ],
    ],
  });
}

describe('calendar', () => {
  it('shows the week, lists upcoming reminders and opens task details', async () => {
    taskApi();
    renderApp('/calendar');

    const calendar = await screen.findByRole('region', { name: 'Calendar' });
    expect(await within(calendar).findByText('Pay rent')).toBeInTheDocument();
    expect(within(calendar).queryByText('Plan trip')).not.toBeInTheDocument();
    expect(within(calendar).queryByText('Month planning')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Week' })).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('heading', { level: 2, name: formatDateRange(weekStart, weekEnd) }),
    ).toBeInTheDocument();

    const reminders = await screen.findByRole('region', { name: 'Upcoming reminders' });
    expect(await within(reminders).findByText('Call plumber')).toBeInTheDocument();
    expect(within(reminders).queryByText('Finished report')).not.toBeInTheDocument();
    expect(within(reminders).queryByText('Plan trip')).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(within(calendar).getByText('Pay rent'));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Pay rent');
    expect(dialog).toHaveTextContent('Monthly rent');

    await user.click(within(dialog).getByRole('button', { name: 'Edit' }));
    expect(await screen.findByText('Edit task')).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('Pay rent');
  });

  it('places date-only tasks on their date without showing a time', async () => {
    taskApi([
      makeTask({
        _id: 't-date-only',
        title: 'Renew insurance',
        dueDate: endOfDay(today).toISOString(),
        hasDueTime: false,
      }),
    ]);
    renderApp('/calendar');

    const calendar = await screen.findByRole('region', { name: 'Calendar' });
    const chip = (await within(calendar).findByText('Renew insurance')).closest('button');
    expect(chip).not.toHaveTextContent(/\d{2}:\d{2}/);
    expect(chip.getAttribute('title')).not.toMatch(/\d{2}:\d{2}/);
  });

  it('switches to the day view and lists only that day', async () => {
    taskApi();
    renderApp('/calendar');

    const calendar = await screen.findByRole('region', { name: 'Calendar' });
    await within(calendar).findByText('Pay rent');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Day' }));
    expect(screen.getByRole('button', { name: 'Day' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Week' })).toHaveAttribute('aria-pressed', 'false');

    expect(await within(calendar).findByText('Pay rent')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(calendar).queryByText('Call plumber')).not.toBeInTheDocument();
    });
    expect(within(calendar).queryByText('Plan trip')).not.toBeInTheDocument();
    expect(within(calendar).queryByText('Month planning')).not.toBeInTheDocument();

    // Tomorrow's task is still surfaced by the reminders panel.
    const reminders = screen.getByRole('region', { name: 'Upcoming reminders' });
    expect(await within(reminders).findByText('Call plumber')).toBeInTheDocument();
  });

  it('shows a month grid and opens a specific day from it', async () => {
    taskApi();
    renderApp('/calendar');

    const calendar = await screen.findByRole('region', { name: 'Calendar' });
    await within(calendar).findByText('Pay rent');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Month' }));
    expect(screen.getByRole('button', { name: 'Month' })).toHaveAttribute('aria-pressed', 'true');

    expect(await within(calendar).findByText('Month planning')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: format(now, 'MMMM yyyy') }),
    ).toBeInTheDocument();

    await user.click(
      within(calendar).getByRole('button', {
        name: `Open ${format(monthDay, 'EEEE d MMMM yyyy')}`,
      }),
    );

    expect(screen.getByRole('button', { name: 'Day' })).toHaveAttribute('aria-pressed', 'true');
    expect(await within(calendar).findByText('Month planning')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: format(monthDay, 'EEEE, d MMMM yyyy') }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(within(calendar).queryByText('Pay rent')).not.toBeInTheDocument();
    });
  });

  it('loads the next week when navigating forward', async () => {
    const fetchMock = taskApi();
    renderApp('/calendar');

    const calendar = await screen.findByRole('region', { name: 'Calendar' });
    await within(calendar).findByText('Pay rent');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Next' }));

    const nextStart = formatDateRange(addDays(weekStart, 7), addDays(weekEnd, 7));
    expect(screen.getByRole('heading', { level: 2, name: nextStart })).toBeInTheDocument();

    await waitFor(() => {
      const encoded = encodeURIComponent(addDays(weekStart, 7).toISOString());
      expect(
        fetchMock.mock.calls.some(
          ([url]) => String(url).startsWith('/api/tasks') && String(url).includes(`dueFrom=${encoded}`),
        ),
      ).toBe(true);
    });
  });

  it('shows empty states for a free day and for reminders', async () => {
    mockApi({ user: testUser });
    renderApp('/calendar');

    const calendar = await screen.findByRole('region', { name: 'Calendar' });
    expect(await screen.findByText('Nothing due in the next 7 days.')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Day' }));
    expect(await within(calendar).findByText('Nothing due on this day')).toBeInTheDocument();
  });

  it('shows an error state when the calendar fails to load', async () => {
    mockApi({
      user: testUser,
      handlers: [[/^GET \/api\/tasks/, () => fail(500, 'INTERNAL_ERROR', 'Boom')]],
    });
    renderApp('/calendar');

    expect(await screen.findByText('Could not load calendar')).toBeInTheDocument();
    expect(screen.getAllByText(/Boom/).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Try again' }).length).toBeGreaterThan(0);
  });
});
