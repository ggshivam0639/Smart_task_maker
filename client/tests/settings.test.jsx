import { describe, it, expect } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fail, mockApi, ok, testUser } from './helpers/mockApi.js';
import { renderApp } from './helpers/renderApp.jsx';
import { AVATARS } from '../src/lib/avatar.js';

const AVATAR_NAME = "Alice Smith's avatar";

function profileGroup() {
  return screen.getByRole('group', { name: 'Profile avatar' });
}

function previewGroup() {
  return screen.getByRole('group', { name: 'Avatar preview' });
}

function topbarAvatar() {
  return within(screen.getByRole('button', { name: 'Open profile menu' })).getByRole('img', {
    name: AVATAR_NAME,
  });
}

function patchCalls(fetchMock) {
  return fetchMock.mock.calls.filter(
    ([url, init]) => init?.method === 'PATCH' && String(url) === '/api/auth/profile',
  );
}

describe('settings avatar gallery', () => {
  it('has no Avatar URL field and opens a gallery with preview, selection, Cancel and Save', async () => {
    let currentUser = { ...testUser, avatar: null };
    const fetchMock = mockApi({
      user: currentUser,
      handlers: [
        [
          /^PATCH \/api\/auth\/profile$/,
          ({ init }) => {
            const body = JSON.parse(init.body);
            currentUser = { ...currentUser, ...body };
            return ok({ user: currentUser });
          },
        ],
      ],
    });
    renderApp('/settings');
    const user = userEvent.setup();

    expect(await screen.findByText('Default avatar (initials)')).toBeInTheDocument();
    expect(screen.queryByLabelText('Avatar URL')).not.toBeInTheDocument();
    expect(screen.queryByText(/Avatar URL/i)).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/https:\/\//)).not.toBeInTheDocument();
    expect(topbarAvatar().tagName).toBe('SPAN');
    expect(topbarAvatar()).toHaveTextContent('AS');

    // Open the gallery: Default plus every curated avatar, with Default selected.
    await user.click(screen.getByRole('button', { name: 'Change Avatar' }));
    const gallery = screen.getByRole('group', { name: 'Avatar gallery' });
    expect(within(gallery).getAllByRole('button')).toHaveLength(AVATARS.length + 1);
    expect(within(gallery).getByRole('button', { name: 'Default avatar' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    for (const avatar of AVATARS) {
      expect(within(gallery).getByRole('button', { name: avatar.label })).toBeInTheDocument();
      expect(within(gallery).getByAltText(`${avatar.label}'s avatar`)).toHaveAttribute(
        'src',
        `/avatars/${avatar.id}.svg`,
      );
    }

    // Selecting an avatar previews it and marks it selected.
    await user.click(within(gallery).getByRole('button', { name: 'Orbit' }));
    expect(within(gallery).getByRole('button', { name: 'Orbit' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(gallery).getByRole('button', { name: 'Default avatar' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(within(previewGroup()).getByText('Orbit — Minimal geometric')).toBeInTheDocument();
    expect(within(previewGroup()).getByAltText(AVATAR_NAME)).toHaveAttribute(
      'src',
      '/avatars/orbit.svg',
    );

    // Cancel closes without saving or changing the current avatar.
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('group', { name: 'Avatar gallery' })).not.toBeInTheDocument();
    expect(screen.getByText('Default avatar (initials)')).toBeInTheDocument();
    expect(patchCalls(fetchMock)).toHaveLength(0);
    expect(topbarAvatar().tagName).toBe('SPAN');

    // Reopen, select Nova, Save sends the gallery id and updates the shared topbar avatar.
    await user.click(screen.getByRole('button', { name: 'Change Avatar' }));
    await user.click(
      within(screen.getByRole('group', { name: 'Avatar gallery' })).getByRole('button', {
        name: 'Nova',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Save avatar' }));
    await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(1));
    expect(JSON.parse(patchCalls(fetchMock)[0][1].body)).toEqual({ avatar: 'nova' });
    await waitFor(() =>
      expect(screen.queryByRole('group', { name: 'Avatar gallery' })).not.toBeInTheDocument(),
    );
    expect(await screen.findByText('Nova — Modern illustrated')).toBeInTheDocument();
    expect(screen.getByText('Avatar saved')).toBeInTheDocument();
    expect(topbarAvatar().tagName).toBe('IMG');
    expect(topbarAvatar()).toHaveAttribute('src', '/avatars/nova.svg');

    // Reset to default saves null and restores the initials avatar.
    await user.click(screen.getByRole('button', { name: 'Change Avatar' }));
    expect(
      within(screen.getByRole('group', { name: 'Avatar gallery' })).getByRole('button', {
        name: 'Nova',
      }),
    ).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Reset to default' }));
    await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(2));
    expect(JSON.parse(patchCalls(fetchMock)[1][1].body)).toEqual({ avatar: null });
    expect(await screen.findByText('Default avatar (initials)')).toBeInTheDocument();
    await waitFor(() => {
      expect(topbarAvatar().tagName).toBe('SPAN');
      expect(topbarAvatar()).toHaveTextContent('AS');
    });

    // The profile form no longer submits any avatar URL field.
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(3));
    expect(JSON.parse(patchCalls(fetchMock)[2][1].body)).toEqual({
      name: 'Alice Smith',
      timezone: 'UTC',
    });
  });

  it('shows a saved gallery avatar on load and reports save errors without losing the gallery', async () => {
    const fetchMock = mockApi({
      user: { ...testUser, avatar: 'sky' },
      handlers: [
        [
          /^PATCH \/api\/auth\/profile$/,
          () => fail(503, 'AI_NOT_CONFIGURED', 'Avatar save is temporarily unavailable.'),
        ],
      ],
    });
    renderApp('/settings');
    const user = userEvent.setup();

    expect(await screen.findByText('Sky — Modern illustrated')).toBeInTheDocument();
    expect(within(profileGroup()).getByAltText(AVATAR_NAME)).toHaveAttribute(
      'src',
      '/avatars/sky.svg',
    );
    expect(topbarAvatar()).toHaveAttribute('src', '/avatars/sky.svg');

    await user.click(screen.getByRole('button', { name: 'Change Avatar' }));
    await user.click(
      within(screen.getByRole('group', { name: 'Avatar gallery' })).getByRole('button', {
        name: 'Atlas',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Save avatar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Avatar save is temporarily unavailable.',
    );
    expect(screen.getByRole('group', { name: 'Avatar gallery' })).toBeInTheDocument();
    expect(topbarAvatar()).toHaveAttribute('src', '/avatars/sky.svg');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Sky — Modern illustrated')).toBeInTheDocument();
    expect(patchCalls(fetchMock)).toHaveLength(1);
  });

  it('falls back to initials when a saved avatar image fails to load', async () => {
    mockApi({ user: { ...testUser, avatar: 'bloom' } });
    renderApp('/settings');

    expect(await screen.findByText('Bloom — Friendly illustrated')).toBeInTheDocument();
    const image = topbarAvatar();
    expect(image.tagName).toBe('IMG');
    fireEvent.error(image);

    await waitFor(() => {
      const fallback = topbarAvatar();
      expect(fallback.tagName).toBe('SPAN');
      expect(fallback).toHaveTextContent('AS');
    });
  });
});
