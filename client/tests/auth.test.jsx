import { describe, it, expect } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { testUser, mockApi, ok } from './helpers/mockApi.js';
import { renderApp } from './helpers/renderApp.jsx';

describe('route protection', () => {
  it('sends a signed-out visitor to the login page', async () => {
    mockApi({ user: null });
    renderApp('/tasks');

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(document.querySelector('.auth-backdrop')).toHaveAttribute('aria-hidden', 'true');
  });

  it('lets a signed-in user through to protected routes', async () => {
    mockApi({ user: testUser });
    renderApp('/tasks');

    expect(await screen.findByRole('heading', { level: 1, name: 'All Tasks' })).toBeInTheDocument();
  });
});

describe('login form', () => {
  it('shows validation errors instead of calling the API', async () => {
    const fetchMock = mockApi({ user: null });
    renderApp('/login');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining('/auth/login'),
      expect.anything(),
    );
  });

  it('signs in and lands on the dashboard', async () => {
    mockApi({
      user: null,
      handlers: [[/^POST \/api\/auth\/login$/, () => ok({ user: testUser })]],
    });
    renderApp('/login');

    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), testUser.email);
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      /Good (morning|afternoon|evening), Alice/,
    );
  });

  it('surfaces the server error for bad credentials', async () => {
    mockApi({
      user: null,
      handlers: [[/^POST \/api\/auth\/login$/, () => ({ ok: false, status: 401, json: async () => ({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } }) })]],
    });
    renderApp('/login');

    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), testUser.email);
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });
});

describe('session', () => {
  it('clears the session on sign out', async () => {
    mockApi({
      user: testUser,
      handlers: [[/^POST \/api\/auth\/logout$/, () => ({ ok: true, status: 204, json: async () => null })]],
    });
    renderApp('/');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Open profile menu' }));
    await user.click(await screen.findByRole('menuitem', { name: /Sign out/ }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument(),
    );
  });
});
