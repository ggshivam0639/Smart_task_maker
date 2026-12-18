import { describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addDays, addWeeks, format, startOfWeek } from 'date-fns';
import { fail, mockApi, ok } from './helpers/mockApi.js';
import { renderApp } from './helpers/renderApp.jsx';
import { formatDateRange } from '../src/lib/productivity.js';

const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
const mondayKey = format(weekStart, 'yyyy-MM-dd');
const sundayKey = format(addDays(weekStart, 6), 'yyyy-MM-dd');

beforeEach(() => {
  localStorage.clear();
});

function makeReport() {
  return {
    from: mondayKey,
    to: sundayKey,
    tz: 'UTC',
    totals: { tasksCompleted: 3, tasksCreated: 7, focusMinutes: 70, focusSessions: 3, habitsChecked: 5 },
    days: Array.from({ length: 7 }, (_, index) => ({
      date: format(addDays(weekStart, index), 'yyyy-MM-dd'),
      tasksCompleted: index === 0 ? 3 : 0,
      tasksCreated: index === 0 ? 7 : 0,
      focusMinutes: index === 0 ? 70 : 0,
      focusSessions: index === 0 ? 3 : 0,
      habitsChecked: index === 0 ? 5 : 0,
    })),
  };
}

function productivityApi(extra = []) {
  return mockApi({
    handlers: [
      ...extra,
      [/^GET \/api\/habits/, () => ok({ habits: [] })],
      [/^GET \/api\/stats\/report/, () => ok(makeReport())],
    ],
  });
}

describe('focus timer', () => {
  it('selects a preset, starts, pauses, resets and persists to localStorage', async () => {
    productivityApi();
    renderApp('/productivity');

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Productivity');
    expect(screen.getByRole('timer')).toHaveTextContent('25:00');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '15 min' }));
    expect(screen.getByRole('timer')).toHaveTextContent('15:00');
    expect(screen.getByRole('button', { name: '15 min' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('stm_focus_timer'));
      expect(stored.minutes).toBe(15);
      expect(typeof stored.endsAt).toBe('number');
    });

    // Wait for the countdown to actually tick once, then pause it.
    await waitFor(() => expect(screen.getByRole('timer')).toHaveTextContent('14:59'), {
      timeout: 2500,
    });
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('stm_focus_timer'));
      expect(stored.endsAt).toBeNull();
      expect(stored.remaining).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveTextContent('15:00');
  });

  it('logs a completed session and resets the timer', async () => {
    localStorage.setItem(
      'stm_focus_timer',
      JSON.stringify({ minutes: 15, remaining: 1, endsAt: Date.now() + 300 }),
    );
    const fetchMock = mockApi({
      handlers: [
        [/^POST \/api\/focus\/sessions$/, () => ok({ session: { _id: 's1', minutes: 15 } }, 201)],
        [/^GET \/api\/habits/, () => ok({ habits: [] })],
        [/^GET \/api\/stats\/report/, () => ok(makeReport())],
      ],
    });
    renderApp('/productivity');

    await waitFor(
      () => {
        const call = fetchMock.mock.calls.find(
          ([url, init]) => init?.method === 'POST' && String(url).endsWith('/api/focus/sessions'),
        );
        expect(call).toBeTruthy();
        expect(JSON.parse(call[1].body)).toEqual({ minutes: 15 });
      },
      { timeout: 3000 },
    );

    expect(screen.getByRole('timer')).toHaveTextContent('15:00');
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });
});

describe('habit tracker', () => {
  const habit = {
    _id: 'h1',
    name: 'Read',
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
    checkins: [mondayKey],
  };

  it('lists habits, toggles check-ins, adds one and deletes after confirmation', async () => {
    const fetchMock = mockApi({
      handlers: [
        [/^GET \/api\/habits/, () => ok({ habits: [habit] })],
        [
          /^POST \/api\/habits$/,
          () => ok({ habit: { ...habit, _id: 'h2', name: 'Walk', checkins: [] } }, 201),
        ],
        [
          /^PATCH \/api\/habits\/h1\/checkins$/,
          () => ok({ habitId: 'h1', date: mondayKey, done: false }),
        ],
        [/^DELETE \/api\/habits\/h1$/, () => ok(null, 204)],
        [/^GET \/api\/stats\/report/, () => ok(makeReport())],
      ],
    });
    renderApp('/productivity');

    expect(await screen.findByText('Read')).toBeInTheDocument();
    const mondayButton = screen.getByRole('button', {
      name: `Read on ${format(weekStart, 'EEE d MMM')}`,
    });
    expect(mondayButton).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('1/7 this week')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(mondayButton);
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
      expect(call).toBeTruthy();
      expect(JSON.parse(call[1].body)).toEqual({ date: mondayKey, done: false });
    });

    await user.type(screen.getByLabelText('New habit'), 'Walk');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) => init?.method === 'POST' && String(url).endsWith('/api/habits'),
      );
      expect(call).toBeTruthy();
      expect(JSON.parse(call[1].body)).toEqual({ name: 'Walk' });
    });
    expect(screen.getByLabelText('New habit')).toHaveValue('');

    await user.click(screen.getByRole('button', { name: 'Delete habit Read' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Delete habit?');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'DELETE');
      expect(call).toBeTruthy();
      expect(String(call[0])).toContain('/api/habits/h1');
    });
  });
});

describe('weekly report', () => {
  it('shows real totals and loads another week', async () => {
    const fetchMock = productivityApi();
    renderApp('/productivity');

    expect(await screen.findByText('No habits yet')).toBeInTheDocument();
    expect(await screen.findByText('Weekly report')).toBeInTheDocument();
    expect(await screen.findByText('1h 10m')).toBeInTheDocument();
    expect(screen.getByText('3 sessions')).toBeInTheDocument();
    expect(screen.getByText('Tasks completed')).toBeInTheDocument();
    expect(screen.getByText('Habit check-ins')).toBeInTheDocument();
    expect(
      screen.getByText(formatDateRange(weekStart, addDays(weekStart, 6))),
    ).toBeInTheDocument();

    const reportCalls = () =>
      fetchMock.mock.calls.filter(([url]) => String(url).startsWith('/api/stats/report'));

    await waitFor(() => {
      expect(reportCalls().length).toBeGreaterThan(0);
      expect(String(reportCalls()[0][0])).toContain(`from=${mondayKey}`);
      expect(String(reportCalls()[0][0])).toContain(`to=${sundayKey}`);
      expect(String(reportCalls()[0][0])).toContain('tz=');
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Previous week' }));
    const prevMonday = addWeeks(weekStart, -1);
    expect(
      screen.getByText(formatDateRange(prevMonday, addDays(prevMonday, 6))),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        reportCalls().some(([url]) =>
          String(url).includes(`from=${format(prevMonday, 'yyyy-MM-dd')}`),
        ),
      ).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: 'This week' }));
    expect(
      screen.getByText(formatDateRange(weekStart, addDays(weekStart, 6))),
    ).toBeInTheDocument();
  });

  it('shows an error state when the report fails', async () => {
    mockApi({
      handlers: [
        [/^GET \/api\/habits/, () => ok({ habits: [] })],
        [/^GET \/api\/stats\/report/, () => fail(500, 'INTERNAL_ERROR', 'Boom')],
      ],
    });
    renderApp('/productivity');

    expect(await screen.findByText('Could not load your weekly report')).toBeInTheDocument();
    expect(screen.getByText('Boom')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
