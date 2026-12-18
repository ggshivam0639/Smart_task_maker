import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockApi, ok, fail } from './helpers/mockApi.js';
import { renderApp } from './helpers/renderApp.jsx';
import {
  applyProposal,
  findAction,
  proposalActionLabel,
  proposalConfirmTitle,
} from '../src/lib/ai.js';

const now = new Date().toISOString();

function chatList(conversations) {
  return [/^GET \/api\/ai\/conversations$/, () => ok({ conversations })];
}

function openConversationHandler(conversation) {
  return [
    new RegExp(`^GET /api/ai/conversations/${conversation._id}$`),
    () => ok({ conversation }),
  ];
}

const launchChat = {
  _id: 'c1',
  title: 'Launch plan',
  mode: 'ask',
  usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
  createdAt: now,
  updatedAt: now,
  messages: [
    { _id: 'm1', role: 'user', content: 'What is next?', createdAt: now },
    {
      _id: 'm2',
      role: 'assistant',
      action: 'ask',
      provider: 'stub',
      content: 'Ship **phase seven** next.',
      result: null,
      proposals: [],
      createdAt: now,
    },
  ],
};

describe('assistant page', () => {
  it('lists history, opens a conversation and renders markdown replies', async () => {
    mockApi({
      handlers: [
        chatList([{ _id: 'c1', title: 'Launch plan', mode: 'ask', createdAt: now, updatedAt: now }]),
        openConversationHandler(launchChat),
      ],
    });
    renderApp('/assistant');

    expect(await screen.findByText('Launch plan')).toBeInTheDocument();
    expect(screen.getByText('Ask mode')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /^Launch plan/ }));

    expect(await screen.findByText('What is next?')).toBeInTheDocument();
    expect(screen.getByText('phase seven').tagName).toBe('STRONG');
    expect(screen.getByText('Demo provider')).toBeInTheDocument();
    expect(screen.queryByText('Ask mode')).not.toBeInTheDocument();

    // Starting a new chat clears the thread again.
    await user.click(screen.getByRole('button', { name: 'New chat' }));
    expect(await screen.findByText('Ask mode')).toBeInTheDocument();
  });

  it('sends a message, shows the reply and clears the composer', async () => {
    const created = {
      _id: 'c2',
      title: 'Hello there',
      mode: 'ask',
      usage: {},
      createdAt: now,
      updatedAt: now,
      messages: [
        { _id: 'a1', role: 'user', content: 'Hello there', createdAt: now },
        {
          _id: 'a2',
          role: 'assistant',
          action: 'ask',
          provider: 'stub',
          content: 'Hi! I only use your workspace.',
          result: null,
          proposals: [],
          createdAt: now,
        },
      ],
    };
    const fetchMock = mockApi({
      handlers: [
        [/^POST \/api\/ai\/chat$/, () => ok({ conversation: created })],
        openConversationHandler(created),
      ],
    });
    renderApp('/assistant');

    const user = userEvent.setup();
    const textbox = await screen.findByLabelText('Message');
    const sendButton = screen.getByRole('button', { name: 'Send' });
    expect(sendButton).toBeDisabled();

    await user.type(textbox, 'Hello there');
    expect(sendButton).toBeEnabled();
    await user.click(sendButton);

    expect(await screen.findByText('Hi! I only use your workspace.')).toBeInTheDocument();
    expect(screen.getByText('Hello there')).toBeInTheDocument();
    expect(textbox).toHaveValue('');

    const chatCall = fetchMock.mock.calls.find(
      ([url, init]) => init?.method === 'POST' && String(url).endsWith('/api/ai/chat'),
    );
    expect(JSON.parse(chatCall[1].body)).toEqual({
      mode: 'ask',
      action: 'ask',
      message: 'Hello there',
    });
  });

  it('shows an inline error when the assistant request fails', async () => {
    mockApi({
      handlers: [
        [
          /^POST \/api\/ai\/chat$/,
          () => fail(429, 'RATE_LIMITED', 'Too many assistant requests. Wait a moment and try again.'),
        ],
      ],
    });
    renderApp('/assistant');

    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Message'), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many assistant requests. Wait a moment and try again.',
    );
    // No conversation was opened, so the welcome state stays.
    expect(screen.getByText('Ask mode')).toBeInTheDocument();
  });

  it('sends action-specific context: note, date, task and selected notes', async () => {
    const note = { _id: 'n1', title: 'Kickoff note', content: 'Points' };
    const task = { _id: 't1', title: 'Launch website', priority: 'high', status: 'pending' };
    let counter = 0;
    const conversations = new Map();
    const fetchMock = mockApi({
      handlers: [
        chatList([]),
        [/^GET \/api\/notes\?limit=30$/, () => ok({ notes: [note] })],
        [
          /^GET \/api\/tasks\?status=pending,in_progress&limit=50&sort=dueDate&dir=asc$/,
          () => ok({ tasks: [task] }),
        ],
        [
          /^POST \/api\/ai\/chat$/,
          ({ init }) => {
            counter += 1;
            const conversation = {
              _id: `c${counter}`,
              title: 'Chat',
              mode: JSON.parse(init.body).mode,
              usage: {},
              createdAt: now,
              updatedAt: now,
              messages: [
                {
                  _id: `r${counter}`,
                  role: 'assistant',
                  provider: 'stub',
                  content: `Reply ${counter}`,
                  result: null,
                  proposals: [],
                  createdAt: now,
                },
              ],
            };
            conversations.set(conversation._id, conversation);
            return ok({ conversation });
          },
        ],
        [
          /^GET \/api\/ai\/conversations\/c\d+$/,
          ({ url }) => {
            const id = url.split('/').pop();
            return ok({ conversation: conversations.get(id) ?? { _id: id, messages: [] } });
          },
        ],
      ],
    });
    renderApp('/assistant');

    const user = userEvent.setup();
    const sentBodies = () =>
      fetchMock.mock.calls
        .filter(([url, init]) => init?.method === 'POST' && String(url).endsWith('/api/ai/chat'))
        .map(([, init]) => JSON.parse(init.body));

    // Write -> Summarize with a picked note and no typed message.
    await user.click(await screen.findByRole('button', { name: 'Write' }));
    await user.click(screen.getByRole('button', { name: 'Summarize' }));
    const noteSelect = await screen.findByLabelText('Note to summarize (optional)');
    await within(noteSelect).findByRole('option', { name: 'Kickoff note' });
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await user.selectOptions(noteSelect, 'n1');
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Reply 1');
    expect(sentBodies().at(-1)).toMatchObject({ mode: 'write', action: 'summarize', noteId: 'n1' });
    expect(sentBodies().at(-1).message).toBeUndefined();

    // Plan -> break down a picked task.
    await user.click(screen.getByRole('button', { name: 'Plan' }));
    await user.click(screen.getByRole('button', { name: 'Break down' }));
    const taskSelect = await screen.findByLabelText('Task to break down (optional)');
    await within(taskSelect).findByRole('option', { name: 'Launch website' });
    await user.selectOptions(taskSelect, 't1');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Reply 2');
    expect(sentBodies().at(-1)).toMatchObject({
      mode: 'plan',
      action: 'breakdown',
      taskId: 't1',
    });

    // Plan -> schedule with a chosen day and no typed message.
    await user.click(screen.getByRole('button', { name: 'Schedule' }));
    const dateInput = screen.getByLabelText('Day to plan (optional)');
    await user.type(dateInput, '2026-12-20');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Reply 3');
    expect(sentBodies().at(-1)).toMatchObject({
      mode: 'plan',
      action: 'schedule',
      date: '2026-12-20',
    });

    // Workspace -> notes to tasks with picked notes.
    await user.click(screen.getByRole('button', { name: 'Workspace' }));
    await user.click(screen.getByRole('button', { name: 'Notes → tasks' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Kickoff note' }));
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Reply 4');
    expect(sentBodies().at(-1)).toMatchObject({
      mode: 'workspace',
      action: 'notes_to_tasks',
      noteIds: ['n1'],
    });
  });

  it('applies a task proposal only after the confirm dialog and through normal endpoints', async () => {
    const proposal = {
      id: 'p1',
      type: 'create_tasks',
      label: 'Add 2 tasks',
      appliedAt: null,
      data: {
        tasks: [
          {
            title: 'Pay rent',
            description: '',
            priority: 'high',
            dueDate: '2026-12-20T11:30:00.000Z',
            subtasks: [],
          },
          {
            title: 'Email Sam',
            description: 'About the launch',
            priority: 'medium',
            dueDate: null,
            subtasks: [{ title: 'Draft message' }],
            sourceNoteTitle: 'Kickoff note',
          },
        ],
      },
    };
    let conversation = {
      _id: 'c1',
      title: 'Plan my day',
      mode: 'plan',
      usage: {},
      createdAt: now,
      updatedAt: now,
      messages: [
        { _id: 'm1', role: 'user', content: 'Pay rent; email Sam', createdAt: now },
        {
          _id: 'm2',
          role: 'assistant',
          action: 'tasks',
          provider: 'stub',
          content: 'I found 2 tasks.',
          result: null,
          proposals: [proposal],
          createdAt: now,
        },
      ],
    };
    const fetchMock = mockApi({
      handlers: [
        chatList([{ _id: 'c1', title: 'Plan my day', mode: 'plan', createdAt: now, updatedAt: now }]),
        [
          /^GET \/api\/ai\/conversations\/c1$/,
          () => ok({ conversation }),
        ],
        [/^POST \/api\/tasks$/, () => ok({ task: { _id: 'new-task' } }, 201)],
        [
          /^POST \/api\/ai\/conversations\/c1\/proposals\/p1\/apply$/,
          () => {
            conversation = {
              ...conversation,
              messages: conversation.messages.map((message) =>
                message._id === 'm2'
                  ? {
                      ...message,
                      proposals: [{ ...proposal, appliedAt: '2026-12-16T10:00:00.000Z' }],
                    }
                  : message,
              ),
            };
            return ok({ conversation });
          },
        ],
      ],
    });
    renderApp('/assistant');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Plan my day/ }));

    expect(await screen.findByText('Proposed change')).toBeInTheDocument();
    expect(screen.getByText('Nothing is saved until you confirm.')).toBeInTheDocument();
    expect(screen.getByText('Pay rent')).toBeInTheDocument();
    expect(screen.getByText('Draft message')).toBeInTheDocument();

    const mutationCalls = () =>
      fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST').map(([url]) => String(url));

    // Cancelling the dialog must not write anything.
    await user.click(screen.getByRole('button', { name: 'Add tasks' }));
    let dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Add 2 tasks to your workspace?')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(mutationCalls()).toEqual([]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Confirming creates the tasks, marks the proposal applied, and shows the Applied badge.
    await user.click(screen.getByRole('button', { name: 'Add tasks' }));
    dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Add tasks' }));

    expect(await screen.findByText('Applied')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add tasks' })).not.toBeInTheDocument();

    const postCalls = fetchMock.mock.calls.filter(
      ([, init]) => init?.method === 'POST',
    );
    const urls = postCalls.map(([url]) => String(url));
    expect(urls).toEqual([
      '/api/tasks',
      '/api/tasks',
      '/api/ai/conversations/c1/proposals/p1/apply',
    ]);
    expect(JSON.parse(postCalls[0][1].body)).toEqual({
      title: 'Pay rent',
      description: '',
      priority: 'high',
      dueDate: '2026-12-20T11:30:00.000Z',
    });
    expect(JSON.parse(postCalls[1][1].body)).toEqual({
      title: 'Email Sam',
      description: 'About the launch',
      priority: 'medium',
      dueDate: null,
      subtasks: [{ title: 'Draft message' }],
    });
  });

  it('keeps the proposal unapplied and shows the error when applying fails', async () => {
    const proposal = {
      id: 'p2',
      type: 'create_note',
      label: 'Save note "Kickoff"',
      appliedAt: null,
      data: { title: 'Kickoff', content: '# Kickoff\n- Agenda' },
    };
    const conversation = {
      _id: 'c1',
      title: 'Draft a note',
      mode: 'write',
      usage: {},
      createdAt: now,
      updatedAt: now,
      messages: [
        {
          _id: 'm1',
          role: 'assistant',
          action: 'note',
          provider: 'stub',
          content: 'I drafted a note.',
          result: { kind: 'note', title: 'Kickoff', content: '# Kickoff\n- Agenda' },
          proposals: [proposal],
          createdAt: now,
        },
      ],
    };
    mockApi({
      handlers: [
        chatList([{ _id: 'c1', title: 'Draft a note', mode: 'write', createdAt: now, updatedAt: now }]),
        openConversationHandler(conversation),
        [/^POST \/api\/notes$/, () => fail(500, 'INTERNAL_ERROR', 'Could not save note')],
      ],
    });
    renderApp('/assistant');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Draft a note/ }));
    expect(await screen.findByText('Kickoff')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save note' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Save this note?')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save note' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save note');
    expect(screen.getByRole('button', { name: 'Save note' })).toBeInTheDocument();
    expect(screen.queryByText('Applied')).not.toBeInTheDocument();
  });

  it('deletes a conversation after confirmation', async () => {
    let deleted = false;
    const fetchMock = mockApi({
      handlers: [
        chatList([{ _id: 'c1', title: 'Launch plan', mode: 'ask', createdAt: now, updatedAt: now }]),
        openConversationHandler(launchChat),
        [
          /^DELETE \/api\/ai\/conversations\/c1$/,
          () => {
            deleted = true;
            return { ok: true, status: 204, json: async () => ({}) };
          },
        ],
      ],
    });
    // After the delete the list refetch must not show the removed chat.
    const baseFetch = global.fetch;
    global.fetch = vi.fn(async (input, init = {}) => {
      const key = `${(init.method ?? 'GET').toUpperCase()} ${input}`;
      if (key === 'GET /api/ai/conversations' && deleted) return ok({ conversations: [] });
      return baseFetch(input, init);
    });
    renderApp('/assistant');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Launch plan/ }));
    expect(await screen.findByText('What is next?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete conversation "Launch plan"' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Delete conversation?')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => init?.method === 'DELETE' && String(url) === '/api/ai/conversations/c1',
        ),
      ).toBe(true);
    });
    expect(
      await screen.findByText('No conversations yet. Send a message to start one.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Ask mode')).toBeInTheDocument();
  });

  it('shows a demo-mode banner with setup guidance when no live provider is configured', async () => {
    mockApi();
    renderApp('/assistant');

    expect(await screen.findByRole('region', { name: 'AI provider status' })).toBeInTheDocument();
    expect(await screen.findByText('Demo mode')).toBeInTheDocument();
    expect(screen.getByText(/built-in deterministic stub/)).toBeInTheDocument();
    expect(screen.getByText(/Setup:/)).toBeInTheDocument();
    expect(screen.getByText(/AI_PROVIDER=openai-compatible and AI_API_KEY/)).toBeInTheDocument();
    expect(screen.getByText(/Grammar correction and summarization are unavailable/)).toBeInTheDocument();
    expect(screen.queryByText('Live AI')).not.toBeInTheDocument();
  });

  it('shows live provider status without credentials when the server reports live AI', async () => {
    mockApi({
      handlers: [
        [
          /^GET \/api\/ai\/status$/,
          () =>
            ok({
              status: {
                provider: 'openai-compatible',
                mode: 'live',
                live: true,
                model: 'gpt-test',
                missing: [],
                message: 'Live AI is enabled through the server-side openai-compatible provider (gpt-test).',
                setup: null,
              },
            }),
        ],
      ],
    });
    renderApp('/assistant');

    expect(await screen.findByText('Live AI · gpt-test')).toBeInTheDocument();
    expect(screen.getByText(/Credentials stay on the server/)).toBeInTheDocument();
    expect(screen.queryByText('Demo mode')).not.toBeInTheDocument();
  });

  it('shows an unconfigured warning when AI_PROVIDER is live but the key is missing', async () => {
    mockApi({
      handlers: [
        [
          /^GET \/api\/ai\/status$/,
          () =>
            ok({
              status: {
                provider: 'openai-compatible',
                mode: 'unconfigured',
                live: false,
                model: 'gpt-test',
                missing: ['AI_API_KEY'],
                message: 'AI_PROVIDER is set to openai-compatible, but the server has no AI_API_KEY.',
                setup: 'Add AI_API_KEY to server/.env, then restart the API.',
              },
            }),
        ],
      ],
    });
    renderApp('/assistant');

    expect(await screen.findByText('Live AI not configured')).toBeInTheDocument();
    expect(screen.getByText(/server has no AI_API_KEY/)).toBeInTheDocument();
    expect(screen.getByText(/Add AI_API_KEY to server\/\.env/)).toBeInTheDocument();
  });

  it('sends the grammar style and supports Copy, Show original, Replace original and Clear', async () => {
    const raw = 'i has a apple';
    const corrected = 'I have an apple.';
    const conversation = {
      _id: 'cg1',
      title: 'Grammar chat',
      mode: 'write',
      usage: {},
      createdAt: now,
      updatedAt: now,
      messages: [
        { _id: 'g1', role: 'user', content: raw, createdAt: now },
        {
          _id: 'g2',
          role: 'assistant',
          action: 'grammar',
          provider: 'stub',
          content: corrected,
          result: {
            kind: 'text',
            label: 'Corrected text',
            text: corrected,
            original: raw,
            variant: 'professional',
          },
          proposals: [],
          createdAt: now,
        },
      ],
    };
    const fetchMock = mockApi({
      handlers: [
        chatList([]),
        [/^POST \/api\/ai\/chat$/, () => ok({ conversation })],
        openConversationHandler(conversation),
      ],
    });
    const originalClipboard = navigator.clipboard;
    const writeText = vi.fn().mockResolvedValue(undefined);

    try {
      renderApp('/assistant');
      const user = userEvent.setup();
      // userEvent.setup() installs its own clipboard stub, so replace it afterwards.
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
      });

      await user.click(await screen.findByRole('button', { name: 'Write' }));
      await user.click(screen.getByRole('button', { name: 'Grammar' }));
      const styleSelect = screen.getByLabelText('Grammar style');
      expect(styleSelect).toHaveValue('basic');
      expect(
        within(styleSelect)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(['Basic Correction', 'Professional', 'Natural', 'Simple English']);
      await user.selectOptions(styleSelect, 'professional');
      await user.type(screen.getByLabelText('Message'), raw);
      await user.click(screen.getByRole('button', { name: 'Send' }));

      expect(await screen.findByText(corrected)).toBeInTheDocument();
      expect(screen.getByText('Corrected text')).toBeInTheDocument();
      const chatCall = fetchMock.mock.calls.find(
        ([url, init]) => init?.method === 'POST' && String(url).endsWith('/api/ai/chat'),
      );
      expect(JSON.parse(chatCall[1].body)).toEqual({
        mode: 'write',
        action: 'grammar',
        message: raw,
        variant: 'professional',
      });

      // Copy sends the corrected text to the clipboard.
      await user.click(screen.getByRole('button', { name: 'Copy' }));
      expect(writeText).toHaveBeenCalledWith(corrected);
      expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();

      // Show original reveals the source text; the toggle flips back.
      expect(screen.queryByText('Original')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Show original' }));
      expect(screen.getByText('Original')).toBeInTheDocument();
      expect(screen.getAllByText(raw)).toHaveLength(2);
      await user.click(screen.getByRole('button', { name: 'Hide original' }));
      expect(screen.queryByText('Original')).not.toBeInTheDocument();

      // Replace original drops the result into the composer; Clear empties it.
      const textbox = screen.getByLabelText('Message');
      expect(textbox).toHaveValue('');
      await user.click(screen.getByRole('button', { name: 'Replace original' }));
      expect(textbox).toHaveValue(corrected);
      await user.click(screen.getByRole('button', { name: 'Clear' }));
      expect(textbox).toHaveValue('');
    } finally {
      Object.defineProperty(navigator, 'clipboard', {
        value: originalClipboard,
        configurable: true,
      });
      vi.restoreAllMocks();
    }
  });

  it('sends the summary style and renders all summary style options', async () => {
    const source = 'The launch moved to March. The team finished the beta. Marketing prepared three campaigns.';
    const summary = '- The launch moved to March\n- The team finished the beta\n- Marketing prepared three campaigns';
    const conversation = {
      _id: 'cs1',
      title: 'Summary chat',
      mode: 'write',
      usage: {},
      createdAt: now,
      updatedAt: now,
      messages: [
        { _id: 's1', role: 'user', content: source, createdAt: now },
        {
          _id: 's2',
          role: 'assistant',
          action: 'summarize',
          provider: 'stub',
          content: summary,
          result: {
            kind: 'text',
            label: 'Summary',
            text: summary,
            original: source,
            variant: 'bullets',
          },
          proposals: [],
          createdAt: now,
        },
      ],
    };
    const fetchMock = mockApi({
      handlers: [
        chatList([]),
        [/^POST \/api\/ai\/chat$/, () => ok({ conversation })],
        openConversationHandler(conversation),
      ],
    });
    renderApp('/assistant');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Write' }));
    await user.click(screen.getByRole('button', { name: 'Summarize' }));
    const styleSelect = screen.getByLabelText('Summary style');
    expect(
      within(styleSelect)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([
      'Short Summary',
      'Detailed Summary',
      'Bullet Summary',
      'Simple Summary',
      'Academic Summary',
    ]);
    await user.selectOptions(styleSelect, 'bullets');
    await user.type(screen.getByLabelText('Message'), source);
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('Summary')).toBeInTheDocument();
    expect(screen.getByText('The launch moved to March').tagName).toBe('LI');
    expect(screen.getByText('The team finished the beta').tagName).toBe('LI');
    expect(screen.getByText('Marketing prepared three campaigns').tagName).toBe('LI');

    const chatCall = fetchMock.mock.calls.find(
      ([url, init]) => init?.method === 'POST' && String(url).endsWith('/api/ai/chat'),
    );
    expect(JSON.parse(chatCall[1].body)).toEqual({
      mode: 'write',
      action: 'summarize',
      message: source,
      variant: 'bullets',
    });
    expect(screen.getByRole('button', { name: 'Show original' })).toBeInTheDocument();
  });

  it('shows a history error state and retries', async () => {
    let attempts = 0;
    mockApi({
      handlers: [
        [
          /^GET \/api\/ai\/conversations$/,
          () => {
            attempts += 1;
            return attempts === 1
              ? fail(500, 'INTERNAL_ERROR', 'Database unavailable')
              : ok({
                  conversations: [
                    { _id: 'c1', title: 'Recovered chat', mode: 'ask', createdAt: now, updatedAt: now },
                  ],
                });
          },
        ],
      ],
    });
    renderApp('/assistant');

    expect(await screen.findByText('Could not load history.')).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Recovered chat')).toBeInTheDocument();
  });
});

describe('ai helpers', () => {
  it('maps each proposal type to a confirm label and title', () => {
    expect(proposalActionLabel('create_tasks')).toBe('Add tasks');
    expect(proposalActionLabel('add_subtasks')).toBe('Add subtasks');
    expect(proposalActionLabel('create_note')).toBe('Save note');
    expect(proposalActionLabel('create_document')).toBe('Save document');
    expect(proposalConfirmTitle({ type: 'create_tasks', data: { tasks: [{}, {}] } })).toBe(
      'Add 2 tasks to your workspace?',
    );
    expect(proposalConfirmTitle({ type: 'add_subtasks', data: { subtasks: ['a'] } })).toBe(
      'Add 1 subtask to this task?',
    );
    expect(findAction('plan', 'schedule').context).toBe('date');
    expect(findAction('workspace', 'search').context).toBeUndefined();
  });

  it('applies all proposal types through the ordinary CRUD endpoints', async () => {
    const fetchMock = mockApi({
      handlers: [
        [/^POST \/api\/(tasks|notes|documents)/, () => ok({}, 201)],
      ],
    });

    await applyProposal({
      type: 'create_tasks',
      data: {
        tasks: [
          {
            title: 'Task A',
            description: '',
            priority: 'medium',
            dueDate: null,
            subtasks: [],
            sourceNoteTitle: 'Note',
          },
        ],
      },
    });
    await applyProposal({
      type: 'add_subtasks',
      data: { taskId: 't1', taskTitle: 'Task A', subtasks: ['Step 1', 'Step 2'] },
    });
    await applyProposal({
      type: 'create_note',
      data: { title: 'Note title', content: 'Note body' },
    });
    await applyProposal({
      type: 'create_document',
      data: { title: 'Doc title', contentHtml: '<p>Doc body</p>' },
    });
    await expect(applyProposal({ type: 'unknown', data: {} })).rejects.toThrow('Unknown proposal type');

    const calls = fetchMock.mock.calls.map(([url, init]) => ({
      url: String(url),
      method: init.method,
      body: init.body ? JSON.parse(init.body) : undefined,
    }));
    expect(calls).toEqual([
      {
        url: '/api/tasks',
        method: 'POST',
        body: { title: 'Task A', description: '', priority: 'medium', dueDate: null },
      },
      { url: '/api/tasks/t1/subtasks', method: 'POST', body: { title: 'Step 1' } },
      { url: '/api/tasks/t1/subtasks', method: 'POST', body: { title: 'Step 2' } },
      { url: '/api/notes', method: 'POST', body: { title: 'Note title', content: 'Note body' } },
      {
        url: '/api/documents',
        method: 'POST',
        body: { title: 'Doc title', contentHtml: '<p>Doc body</p>' },
      },
    ]);
  });
});
