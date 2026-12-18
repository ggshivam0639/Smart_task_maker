import { describe, it, expect } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { endOfDay } from 'date-fns';
import { mockApi, ok, testUser } from './helpers/mockApi.js';
import { renderApp } from './helpers/renderApp.jsx';

const baseTask = {
  _id: '507f1f77bcf86cd799439077',
  userId: testUser._id,
  title: 'Task',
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

function setup({ tasks = [], extra = [] } = {}) {
  return mockApi({
    user: testUser,
    handlers: [
      [/^GET \/api\/tasks/, () => ok({ tasks })],
      [/^POST \/api\/tasks$/, () => ok({ task: baseTask }, 201)],
      [/^PATCH \/api\/tasks\/[^/]+$/, () => ok({ task: baseTask })],
      ...extra,
    ],
  });
}

async function openNewTask(user) {
  const buttons = await screen.findAllByRole('button', { name: 'New task' });
  await user.click(buttons.at(-1));
  return screen.findByRole('dialog');
}

function sentBody(fetchMock, method) {
  const call = fetchMock.mock.calls.find(([url, init]) => String(url).startsWith('/api/tasks') && init?.method === method);
  return call ? JSON.parse(call[1].body) : null;
}

async function openEdit(user, title) {
  await user.click(await screen.findByRole('button', { name: title }));
  const details = await screen.findByRole('dialog');
  await user.click(within(details).getByRole('button', { name: 'Edit' }));
  const heading = await screen.findByText('Edit task');
  return heading.closest('[role="dialog"]');
}

describe('task form deadlines', () => {
  it('creates a task without a deadline', async () => {
    const fetchMock = setup();
    renderApp('/tasks');
    const user = userEvent.setup();
    const dialog = await openNewTask(user);

    await user.type(within(dialog).getByLabelText('Title'), 'No deadline task');
    await user.click(within(dialog).getByRole('button', { name: 'Create task' }));

    await waitFor(() => {
      expect(sentBody(fetchMock, 'POST')).toMatchObject({
        title: 'No deadline task',
        dueDate: null,
        hasDueTime: false,
      });
    });
  });

  it('saves a date-only deadline at the end of the selected local day', async () => {
    const fetchMock = setup();
    renderApp('/tasks');
    const user = userEvent.setup();
    const dialog = await openNewTask(user);

    await user.type(within(dialog).getByLabelText('Title'), 'Pay rent');
    fireEvent.change(within(dialog).getByLabelText('Due date'), {
      target: { value: '2099-05-06' },
    });
    expect(within(dialog).queryByLabelText('Due time')).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Create task' }));
    await waitFor(() => {
      expect(sentBody(fetchMock, 'POST')).toMatchObject({
        dueDate: endOfDay(new Date(2099, 4, 6)).toISOString(),
        hasDueTime: false,
      });
    });
  });

  it('saves a date with an optional time when Add time is enabled', async () => {
    const fetchMock = setup();
    renderApp('/tasks');
    const user = userEvent.setup();
    const dialog = await openNewTask(user);

    await user.type(within(dialog).getByLabelText('Title'), 'Dentist');
    fireEvent.change(within(dialog).getByLabelText('Due date'), {
      target: { value: '2099-05-06' },
    });
    await user.click(within(dialog).getByLabelText('Add time'));
    fireEvent.change(within(dialog).getByLabelText('Due time'), {
      target: { value: '14:30' },
    });

    await user.click(within(dialog).getByRole('button', { name: 'Create task' }));
    await waitFor(() => {
      expect(sentBody(fetchMock, 'POST')).toMatchObject({
        dueDate: new Date(2099, 4, 6, 14, 30).toISOString(),
        hasDueTime: true,
      });
    });
  });

  it('requires a time when Add time is on', async () => {
    const fetchMock = setup();
    renderApp('/tasks');
    const user = userEvent.setup();
    const dialog = await openNewTask(user);

    await user.type(within(dialog).getByLabelText('Title'), 'Timed but blank');
    fireEvent.change(within(dialog).getByLabelText('Due date'), {
      target: { value: '2099-05-06' },
    });
    await user.click(within(dialog).getByLabelText('Add time'));
    await user.click(within(dialog).getByRole('button', { name: 'Create task' }));

    expect(await within(dialog).findByText('Pick a time or turn off Add time')).toBeInTheDocument();
    expect(sentBody(fetchMock, 'POST')).toBeNull();
  });

  it('warns about a past deadline but still allows creating the task', async () => {
    const fetchMock = setup();
    renderApp('/tasks');
    const user = userEvent.setup();
    const dialog = await openNewTask(user);

    await user.type(within(dialog).getByLabelText('Title'), 'Late task');
    fireEvent.change(within(dialog).getByLabelText('Due date'), {
      target: { value: '2020-01-02' },
    });
    expect(within(dialog).getByRole('status')).toHaveTextContent('in the past');

    await user.click(within(dialog).getByRole('button', { name: 'Create task' }));
    await waitFor(() => {
      expect(sentBody(fetchMock, 'POST')).toMatchObject({
        dueDate: endOfDay(new Date(2020, 0, 2)).toISOString(),
        hasDueTime: false,
      });
    });
  });

  it('opens a date-only task without a time and can add one when editing', async () => {
    const dueDate = endOfDay(new Date(2099, 4, 6)).toISOString();
    const task = { ...baseTask, title: 'Date only', dueDate, hasDueTime: false };
    const fetchMock = setup({ tasks: [task] });
    renderApp('/tasks');
    const user = userEvent.setup();
    const form = await openEdit(user, 'Date only');

    expect(within(form).getByLabelText('Due date')).toHaveValue('2099-05-06');
    expect(within(form).getByLabelText('Add time')).not.toBeChecked();
    expect(within(form).queryByLabelText('Due time')).not.toBeInTheDocument();

    await user.click(within(form).getByLabelText('Add time'));
    fireEvent.change(within(form).getByLabelText('Due time'), {
      target: { value: '09:15' },
    });
    await user.click(within(form).getByRole('button', { name: 'Save task' }));

    await waitFor(() => {
      expect(sentBody(fetchMock, 'PATCH')).toMatchObject({
        dueDate: new Date(2099, 4, 6, 9, 15).toISOString(),
        hasDueTime: true,
      });
    });
  });

  it('clears a deadline completely', async () => {
    const task = {
      ...baseTask,
      title: 'Timed task',
      dueDate: new Date(2099, 4, 6, 9, 15).toISOString(),
      hasDueTime: true,
    };
    const fetchMock = setup({ tasks: [task] });
    renderApp('/tasks');
    const user = userEvent.setup();
    const form = await openEdit(user, 'Timed task');

    expect(within(form).getByLabelText('Due time')).toHaveValue('09:15');
    await user.click(within(form).getByRole('button', { name: 'Clear' }));
    expect(within(form).getByLabelText('Due date')).toHaveValue('');
    expect(within(form).queryByLabelText('Due time')).not.toBeInTheDocument();

    await user.click(within(form).getByRole('button', { name: 'Save task' }));
    await waitFor(() => {
      expect(sentBody(fetchMock, 'PATCH')).toMatchObject({ dueDate: null, hasDueTime: false });
    });
  });
});
