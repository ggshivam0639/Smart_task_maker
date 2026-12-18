import { describe, it, expect, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { mockApi } from './helpers/mockApi.js';
import { renderApp } from './helpers/renderApp.jsx';

beforeEach(() => {
  mockApi();
});

describe('app shell', () => {
  it('renders the dashboard with the sidebar navigation', async () => {
    renderApp('/');

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      /Good (morning|afternoon|evening), Alice/,
    );
    expect(document.querySelector('.app-backdrop')).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('.app-backdrop')).toHaveClass('app-backdrop');
    expect(screen.getByRole('link', { name: /All Tasks/ })).toHaveAttribute('href', '/tasks');
    expect(await screen.findByText('API connected')).toBeInTheDocument();
  });

  it('renders the calendar page and productivity link', async () => {
    renderApp('/calendar');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Calendar');
    expect(screen.getByRole('button', { name: 'Week' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('link', { name: /Productivity/ })).toHaveAttribute('href', '/productivity');
  });

  it('renders not-found for an unknown route', async () => {
    renderApp('/does-not-exist');
    expect(await screen.findByText('Page not found')).toBeInTheDocument();
  });
});
