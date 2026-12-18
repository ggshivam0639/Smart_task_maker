import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { app } from '../src/app.js';
import { connectTestDB, clearTestDB, disconnectTestDB } from './helpers/db.js';
import { makeClient } from './helpers/client.js';
import { AiConversation } from '../src/models/AiConversation.js';
import { User } from '../src/models/User.js';
import { ApiError } from '../src/utils/ApiError.js';
import {
  addDaysToDateString,
  localDateInTimeZone,
  zonedTimeToUtc,
} from '../src/utils/dates.js';
import { callProvider, providerStatus } from '../src/services/ai/provider.js';
import { createOpenAiProvider } from '../src/services/ai/openai.provider.js';
import { createStubProvider, extractTasks } from '../src/services/ai/stub.provider.js';
import { chat } from '../src/services/ai.service.js';
import { classifyIntent } from '../src/services/ai/intent.js';
import { createAiLimiter } from '../src/middleware/aiRateLimit.js';

const TZ = 'Asia/Kolkata';
const alice = { name: 'Alice', email: 'alice@example.com', password: 'password123', timezone: TZ };
const bob = { name: 'Bob', email: 'bob@example.com', password: 'password456', timezone: 'UTC' };

let a;
let b;
let aliceId;

beforeAll(connectTestDB);
afterAll(disconnectTestDB);

beforeEach(async () => {
  await clearTestDB();
  a = await makeClient(app);
  b = await makeClient(app);
  aliceId = (await a.post('/api/auth/register', alice)).body.data.user._id;
  await b.post('/api/auth/register', bob);
});

const send = (client, body) => client.post('/api/ai/chat', body);
const lastReply = (res) => res.body.data.conversation.messages.at(-1);
const istDate = (offsetDays = 0) =>
  addDaysToDateString(localDateInTimeZone(new Date(), TZ), offsetDays);
const istAt = (dateString, time) => zonedTimeToUtc(dateString, time, TZ).toISOString();

function fakeProvider(handler, name = 'fake') {
  return {
    name,
    complete: vi.fn(handler),
  };
}

async function seedAlice() {
  await a.post('/api/tasks', { title: 'Renew passport', priority: 'urgent', dueDate: istAt(istDate(1), '09:00') });
  await a.post('/api/tasks', { title: 'Water plants', priority: 'low' });
  await a.post('/api/notes', { title: 'Garden notes', content: 'Water the tomatoes daily.' });
  await a.post('/api/documents', { title: 'Trip plan', contentHtml: '<p>Book flights.</p>' });
  await b.post('/api/tasks', { title: 'Bob secret task', priority: 'urgent' });
  await b.post('/api/notes', { title: 'Bob secret note', content: 'confidential budget' });
}

describe('ai: auth and input validation', () => {
  it('requires authentication and a CSRF token', async () => {
    const anonymous = await makeClient(app);
    expect((await anonymous.post('/api/ai/chat', { mode: 'ask', action: 'ask', message: 'hi' })).status).toBe(401);
    expect((await anonymous.get('/api/ai/conversations')).status).toBe(401);
    expect(
      (await a.postWithoutCsrf('/api/ai/chat', { mode: 'ask', action: 'ask', message: 'hi' })).status,
    ).toBe(403);
  });

  it('rejects malformed chat input', async () => {
    const bad = [
      { mode: 'ask', action: 'note', message: 'wrong mode' },
      { mode: 'ask', action: 'ask', message: 'hi', userId: 'forged' },
      { mode: 'ask', action: 'ask' },
      { mode: 'ask', action: 'ask', message: '   ' },
      { mode: 'ask', action: 'ask', message: 'x'.repeat(4001) },
      { mode: 'plan', action: 'summarize', message: 'x' },
      { mode: 'write', action: 'summarize' },
      { mode: 'write', action: 'grammar', message: 'hi', variant: 'short' },
      { mode: 'write', action: 'summarize', message: 'hi', variant: 'basic' },
      { mode: 'ask', action: 'ask', message: 'hi', variant: 'professional' },
      { mode: 'write', action: 'grammar', message: 'hi', variant: 'unknown' },
      { mode: 'plan', action: 'breakdown' },
      { mode: 'plan', action: 'schedule', date: '2026-13-40' },
      { mode: 'ask', action: 'ask', message: 'hi', conversationId: 'nope' },
      { mode: 'workspace', action: 'notes_to_tasks', noteIds: [] },
      { mode: 'plan', action: 'schedule', dayFrom: '2026-12-20T00:00:00Z', dayTo: '2026-12-19T00:00:00Z' },
    ];
    for (const body of bad) {
      const res = await send(a, body);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(await AiConversation.countDocuments()).toBe(0);
  });
});

describe('ai: ask mode and context', () => {
  it('classifies feature, workspace, general, action and ambiguous questions', () => {
    expect(classifyIntent('What is the Productivity section?')).toMatchObject({
      category: 'feature_question',
      feature: { id: 'productivity' },
    });
    expect(classifyIntent('What is My Day?')).toMatchObject({
      category: 'feature_question',
      feature: { id: 'my-day' },
    });
    expect(classifyIntent('Explain the Board section.')).toMatchObject({
      category: 'feature_question',
      feature: { id: 'board' },
    });
    expect(classifyIntent('How does Calendar work?')).toMatchObject({
      category: 'feature_question',
      feature: { id: 'calendar' },
    });
    expect(classifyIntent('How many open tasks do I have?')).toEqual({
      category: 'workspace_question',
      scope: { type: 'open_task_count' },
    });
    expect(classifyIntent('Which tasks are due tomorrow?')).toEqual({
      category: 'workspace_question',
      scope: { type: 'tasks_due_tomorrow' },
    });
    expect(classifyIntent('Find my Java notes.')).toEqual({
      category: 'workspace_question',
      scope: { type: 'notes_search', query: 'Java' },
    });
    expect(classifyIntent('What documents have I created?')).toEqual({
      category: 'workspace_question',
      scope: { type: 'documents_list', query: '' },
    });
    expect(classifyIntent('What is React?')).toEqual({ category: 'general_question' });
    expect(classifyIntent('How can I improve my productivity?')).toEqual({
      category: 'general_question',
    });
    expect(classifyIntent('Create a task for tomorrow.')).toMatchObject({
      category: 'action_request',
      action: 'tasks',
      supported: true,
      normalizedMessage: 'New task for tomorrow',
    });
    expect(classifyIntent('Mark my rent task as completed.')).toMatchObject({
      category: 'action_request',
      supported: false,
    });
    expect(classifyIntent('Help me with that')).toEqual({ category: 'ambiguous' });
  });

  it('explains features from documentation even when the workspace is empty', async () => {
    // Bob's records must never leak into Alice's feature explanations either.
    await b.post('/api/tasks', { title: 'Bob secret task', priority: 'urgent' });
    await b.post('/api/notes', { title: 'Bob secret note', content: 'confidential budget' });

    const cases = [
      ['What is the Productivity section?', 'Focus timer'],
      ['What is My Day?', 'local timezone'],
      ['Explain the Board section.', 'Pending, In Progress and Completed'],
      ['How does Calendar work?', 'Day, Week and Month'],
    ];
    for (const [question, expected] of cases) {
      const res = await send(a, { mode: 'ask', action: 'ask', message: question });
      expect(res.status, question).toBe(200);
      const reply = lastReply(res);
      expect(reply.proposals).toEqual([]);
      expect(reply.content, question).toContain(expected);
      expect(reply.content).not.toContain('Workspace snapshot');
      expect(reply.content).not.toContain('Top open tasks');
      expect(reply.content).not.toContain('Bob secret');
    }
  });

  it('answers workspace questions from only the relevant owned records', async () => {
    await seedAlice();
    await b.post('/api/tasks', {
      title: 'Bob tomorrow secret',
      priority: 'urgent',
      dueDate: istAt(istDate(1), '09:00'),
    });
    await b.post('/api/notes', { title: 'Java secret notes', content: 'Bob Java secret' });

    const count = await send(a, { mode: 'ask', action: 'ask', message: 'How many open tasks do I have?' });
    expect(count.status).toBe(200);
    expect(lastReply(count).content).toContain('**2 open tasks**');
    expect(lastReply(count).content).toContain('2 pending');
    expect(lastReply(count).content).not.toContain('Renew passport');
    expect(lastReply(count).content).not.toContain('Garden notes');
    expect(lastReply(count).content).not.toContain('Trip plan');
    expect(lastReply(count).content).not.toContain('Bob');

    const tomorrow = await send(a, {
      mode: 'ask',
      action: 'ask',
      message: 'Which tasks are due tomorrow?',
    });
    expect(tomorrow.status).toBe(200);
    expect(lastReply(tomorrow).content).toContain('Renew passport');
    expect(lastReply(tomorrow).content).toContain(istDate(1));
    expect(lastReply(tomorrow).content).not.toContain('Water plants');
    expect(lastReply(tomorrow).content).not.toContain('Garden notes');
    expect(lastReply(tomorrow).content).not.toContain('Bob');

    await a.post('/api/notes', { title: 'Java collections', content: 'ArrayList and HashMap notes.' });
    await a.post('/api/notes', { title: 'Garden notes', content: 'Water the tomatoes daily.' });
    const notes = await send(a, { mode: 'ask', action: 'ask', message: 'Find my Java notes.' });
    expect(notes.status).toBe(200);
    expect(lastReply(notes).content).toContain('Java collections');
    expect(lastReply(notes).content).toContain('ArrayList and HashMap');
    expect(lastReply(notes).content).not.toContain('Garden notes');
    expect(lastReply(notes).content).not.toContain('Bob');
    expect(lastReply(notes).content).not.toContain('Renew passport');

    const documents = await send(a, {
      mode: 'ask',
      action: 'ask',
      message: 'What documents have I created?',
    });
    expect(documents.status).toBe(200);
    expect(lastReply(documents).content).toContain('Trip plan');
    expect(lastReply(documents).content).not.toContain('Renew passport');
    expect(lastReply(documents).content).not.toContain('Garden notes');
    expect(lastReply(documents).content).not.toContain('Bob');
  });

  it('lists completed and overdue tasks only for the authenticated user', async () => {
    const done = await a.post('/api/tasks', { title: 'Finish taxes' });
    await a.patch(`/api/tasks/${done.body.data.task._id}/status`, { status: 'completed' });
    await a.post('/api/tasks', {
      title: 'Late report',
      dueDate: istAt(istDate(-2), '09:00'),
    });
    await b.post('/api/tasks', { title: 'Bob done secret' });
    const bobs = await b.post('/api/tasks', { title: 'Bob late secret' });
    await b.patch(`/api/tasks/${bobs.body.data.task._id}/status`, { status: 'completed' });

    const completed = await send(a, {
      mode: 'ask',
      action: 'ask',
      message: 'Show my completed tasks.',
    });
    expect(completed.status).toBe(200);
    expect(lastReply(completed).content).toContain('Finish taxes');
    expect(lastReply(completed).content).toContain('**1 task**');
    expect(lastReply(completed).content).not.toContain('Bob');

    const overdue = await send(a, { mode: 'ask', action: 'ask', message: 'Which tasks are overdue?' });
    expect(overdue.status).toBe(200);
    expect(lastReply(overdue).content).toContain('Late report');
    expect(lastReply(overdue).content).not.toContain('Bob');
    expect(lastReply(overdue).content).not.toContain('Finish taxes');
  });

  it('answers general knowledge directly without attaching workspace data', async () => {
    await seedAlice();

    const react = await send(a, { mode: 'ask', action: 'ask', message: 'What is React?' });
    expect(react.status).toBe(200);
    const reply = lastReply(react);
    expect(reply.proposals).toEqual([]);
    expect(reply.content).toContain('JavaScript library');
    expect(reply.content).not.toContain('Renew passport');
    expect(reply.content).not.toContain('Garden notes');
    expect(reply.content).not.toContain('Trip plan');
    expect(reply.content).not.toContain('Open tasks');
    expect(reply.content).not.toContain('Bob secret');
    expect(reply.content).not.toContain('Workspace snapshot');
  });

  it('routes Ask-mode action requests through proposals and confirmation', async () => {
    const res = await send(a, {
      mode: 'ask',
      action: 'ask',
      message: 'Create a task for tomorrow.',
    });
    expect(res.status).toBe(200);
    const conversation = res.body.data.conversation;
    const reply = lastReply(res);
    expect(reply.action).toBe('tasks');
    expect(reply.content).toContain('confirm to add it');
    expect(reply.proposals).toHaveLength(1);
    const [proposal] = reply.proposals;
    expect(proposal).toMatchObject({ type: 'create_tasks', appliedAt: null });
    expect(proposal.data.tasks).toHaveLength(1);
    expect(proposal.data.tasks[0]).toMatchObject({
      title: 'New task',
      dueDate: istAt(istDate(1), '17:00'),
      priority: 'medium',
    });
    // Not written until the user confirms through the ordinary endpoint.
    expect((await a.get('/api/tasks')).body.data.tasks).toHaveLength(0);
    const created = await a.post('/api/tasks', proposal.data.tasks[0]);
    expect(created.status).toBe(201);
    const applied = await a.post(
      `/api/ai/conversations/${conversation._id}/proposals/${proposal.id}/apply`,
    );
    expect(applied.status).toBe(200);
    expect(lastReply(applied).proposals[0].appliedAt).toBeTruthy();

    const note = await send(a, {
      mode: 'ask',
      action: 'ask',
      message: 'Create a note about Java.',
    });
    expect(note.status).toBe(200);
    const noteReply = lastReply(note);
    expect(noteReply.action).toBe('note');
    expect(noteReply.proposals[0]).toMatchObject({ type: 'create_note', appliedAt: null });
    expect(noteReply.proposals[0].data.title).toBe('Java');
    expect(noteReply.proposals[0].data.content).toContain('Java');
    expect((await a.get('/api/notes')).body.data.notes).toHaveLength(0);
  });

  it('handles unsupported actions and ambiguous requests without dumping data or inventing success', async () => {
    await seedAlice();

    const unsupported = await send(a, {
      mode: 'ask',
      action: 'ask',
      message: 'Mark my rent task as completed.',
    });
    expect(unsupported.status).toBe(200);
    expect(lastReply(unsupported).proposals).toEqual([]);
    expect(lastReply(unsupported).content).toContain("can't change existing tasks");
    expect(lastReply(unsupported).content).not.toContain('Renew passport');
    expect(lastReply(unsupported).content).not.toContain('Workspace snapshot');

    const vague = await send(a, { mode: 'ask', action: 'ask', message: 'Help me with that' });
    expect(vague.status).toBe(200);
    expect(lastReply(vague).proposals).toEqual([]);
    expect(lastReply(vague).content).toContain('clarify');
    expect(lastReply(vague).content).not.toContain('Renew passport');
    expect(lastReply(vague).content).not.toContain('Workspace snapshot');
    expect((await a.get('/api/tasks')).body.data.tasks).toHaveLength(2);
  });

  it('sends only the selected context to the provider for each intent', async () => {
    await seedAlice();
    const user = await User.findById(aliceId);
    const provider = fakeProvider(async () => ({
      text: JSON.stringify({ answer: 'Provider reply' }),
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
    }));

    await chat(user, { mode: 'ask', action: 'ask', message: 'What is the Productivity section?' }, provider);
    const featureRequest = provider.complete.mock.calls[0][0];
    expect(featureRequest.system).toContain('feature documentation');
    expect(featureRequest.input).toMatchObject({
      intent: { category: 'feature_question' },
      feature: { name: 'Productivity' },
    });
    expect(JSON.stringify(featureRequest.input)).not.toContain('Renew passport');
    expect(JSON.stringify(featureRequest.input)).not.toContain('Garden notes');

    await chat(user, { mode: 'ask', action: 'ask', message: 'How many open tasks do I have?' }, provider);
    const countRequest = provider.complete.mock.calls[1][0];
    expect(countRequest.system).toContain('scoped data');
    expect(countRequest.input.data).toEqual({
      type: 'open_task_count',
      pending: 2,
      inProgress: 0,
      total: 2,
    });
    expect(JSON.stringify(countRequest.input)).not.toContain('Renew passport');
    expect(JSON.stringify(countRequest.input)).not.toContain('Garden notes');
    expect(JSON.stringify(countRequest.input)).not.toContain('Trip plan');

    await chat(user, { mode: 'ask', action: 'ask', message: 'What is React?' }, provider);
    const generalRequest = provider.complete.mock.calls[2][0];
    expect(generalRequest.system).toContain('general knowledge');
    expect(generalRequest.input.data).toBeUndefined();
    expect(JSON.stringify(generalRequest.input)).not.toContain('Renew passport');
    expect(JSON.stringify(generalRequest.input)).not.toContain('Garden notes');
  });
});

describe('ai: provider status, writing modes and product knowledge', () => {
  const USER_INPUT =
    'hello my name is shivam and i am currently pursuing my mca from gnims. i have completed my graduation from mehta college and i am very interested in learning new technologies specially artificial intelligence and web development. i enjoy coding but sometimes i find it difficult to manage my studies and personal projects together. recently i started working on a project called smart task maker which help users to manage there daily tasks and improve productivity. my goal is to become a good software developer and build applications which can solve real world problems.';
  const AI_PARAGRAPH =
    'Artificial Intelligence is a branch of computer science that focuses on developing machines capable of performing tasks that normally require human intelligence. These tasks include learning, reasoning, problem-solving, understanding language and recognizing patterns.';

  it('classifies product, Avatar Gallery, general and writing questions', () => {
    expect(classifyIntent('What is Smart Task Maker?')).toMatchObject({
      category: 'feature_question',
      feature: { id: 'smart-task-maker' },
    });
    expect(classifyIntent('What is Productivity?')).toMatchObject({
      category: 'feature_question',
      feature: { id: 'productivity' },
    });
    expect(classifyIntent('What is Avatar Gallery?')).toMatchObject({
      category: 'feature_question',
      feature: { id: 'avatar-gallery' },
    });
    expect(classifyIntent('What is the purpose of the Avatar Gallery setting?')).toMatchObject({
      category: 'feature_question',
      feature: { id: 'avatar-gallery' },
    });
    expect(classifyIntent('Explain Python')).toEqual({ category: 'general_question' });
    expect(classifyIntent('Correct my grammar: i has a apple')).toMatchObject({
      category: 'action_request',
      action: 'grammar',
      supported: true,
      normalizedMessage: 'i has a apple',
    });
    expect(classifyIntent('Correct my grammar')).toMatchObject({
      category: 'writing_request',
      action: 'grammar',
    });
    expect(classifyIntent('Summarize my notes.')).toEqual({
      category: 'workspace_question',
      scope: { type: 'notes_summary' },
    });
    expect(classifyIntent('Make this message professional')).toMatchObject({
      category: 'writing_request',
      action: 'grammar',
      variant: 'professional',
    });
    expect(classifyIntent('Rewrite this in simple English: i love to code')).toMatchObject({
      category: 'action_request',
      action: 'grammar',
      variant: 'simple',
      normalizedMessage: 'i love to code',
    });
  });

  it('answers product and Avatar Gallery questions without leaking workspace data', async () => {
    await seedAlice();
    const cases = [
      ['What is Smart Task Maker?', 'personal productivity'],
      ['What is Productivity?', 'Focus timer'],
      ['What is Avatar Gallery?', 'built-in'],
      ['What is the purpose of the Avatar Gallery setting?', 'Change Avatar'],
      ['What is Settings?', 'IANA timezone'],
    ];
    for (const [question, expected] of cases) {
      const res = await send(a, { mode: 'ask', action: 'ask', message: question });
      expect(res.status, question).toBe(200);
      const reply = lastReply(res);
      expect(reply.proposals, question).toEqual([]);
      expect(reply.content, question).toContain(expected);
      expect(reply.content, question).not.toContain('Renew passport');
      expect(reply.content, question).not.toContain('Garden notes');
      expect(reply.content, question).not.toContain('Bob secret');
    }
  });

  it('answers Explain Python directly without attaching workspace data', async () => {
    await seedAlice();
    const res = await send(a, { mode: 'ask', action: 'ask', message: 'Explain Python' });
    expect(res.status).toBe(200);
    const reply = lastReply(res);
    expect(reply.content).toContain('**Python**');
    expect(reply.content).toContain('programming language');
    expect(reply.content).not.toContain('Renew passport');
    expect(reply.content).not.toContain('Bob secret');
    expect(reply.proposals).toEqual([]);
  });

  it('reports safe provider status and never exposes credentials', async () => {
    const anonymous = await makeClient(app);
    expect((await anonymous.get('/api/ai/status')).status).toBe(401);

    const res = await a.get('/api/ai/status');
    expect(res.status).toBe(200);
    const status = res.body.data.status;
    expect(status).toMatchObject({ provider: 'stub', mode: 'demo', live: false });
    expect(status.message).toContain('Demo mode');
    expect(status).not.toHaveProperty('apiKey');
    expect(status).not.toHaveProperty('baseUrl');

    expect(
      providerStatus({ provider: 'openai-compatible', hasKey: true, model: 'gpt-test' }),
    ).toMatchObject({ provider: 'openai-compatible', mode: 'live', live: true, model: 'gpt-test', missing: [] });
    expect(
      providerStatus({ provider: 'openai-compatible', hasKey: false, model: 'gpt-test' }),
    ).toMatchObject({ mode: 'unconfigured', live: false, missing: ['AI_API_KEY'] });
    expect(providerStatus({ provider: 'stub', hasKey: false, model: 'gpt-test' })).toMatchObject({
      mode: 'demo',
      live: false,
    });
    // providerStatus accepts only a boolean, so no secret can reach the returned object.
    expect(JSON.stringify(providerStatus({ provider: 'openai-compatible', hasKey: true, model: 'm' }))).not.toMatch(
      /sk-|apiKey|Bearer/i,
    );
  });

  it('maps upstream provider errors to safe messages without leaking the key or body', async () => {
    const cases = [
      [401, 'API key'],
      [403, 'API key'],
      [404, 'endpoint or model'],
      [429, 'rate-limiting'],
      [500, 'HTTP 500'],
    ];
    for (const [status, expected] of cases) {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({
          ok: false,
          status,
          json: async () => ({ error: { message: 'sk-secret upstream account detail' } }),
        })),
      );
      try {
        const provider = createOpenAiProvider({
          baseUrl: 'https://llm.example.test/v1',
          apiKey: 'sk-secret-key',
          model: 'm',
        });
        const error = await provider
          .complete({ operation: 'ask', system: '', messages: [], json: true, maxTokens: 10 })
          .catch((err) => err);
        expect(error).toMatchObject({ status: 502, code: 'AI_PROVIDER_ERROR' });
        expect(error.message).toContain(expected);
        expect(error.message).not.toContain('sk-secret');
        expect(error.message).not.toContain('account detail');
      } finally {
        vi.unstubAllGlobals();
      }
    }
  });

  it('refuses grammar correction and summarization without a live provider instead of returning stub output', async () => {
    const grammar = await send(a, { mode: 'write', action: 'grammar', message: USER_INPUT });
    expect(grammar.status).toBe(503);
    expect(grammar.body.error.code).toBe('AI_NOT_CONFIGURED');
    expect(grammar.body.error.message).toMatch(/Grammar correction needs a live AI provider/);
    expect(grammar.body.error.message).toContain('AI_PROVIDER=openai-compatible');
    expect(grammar.body.error.message).toContain('AI_API_KEY');
    expect(grammar.body.data).toBeUndefined();

    const grammarVariant = await send(a, {
      mode: 'write',
      action: 'grammar',
      message: USER_INPUT,
      variant: 'professional',
    });
    expect(grammarVariant.status).toBe(503);
    expect(grammarVariant.body.error.code).toBe('AI_NOT_CONFIGURED');

    const summary = await send(a, { mode: 'write', action: 'summarize', message: AI_PARAGRAPH });
    expect(summary.status).toBe(503);
    expect(summary.body.error.code).toBe('AI_NOT_CONFIGURED');
    expect(summary.body.error.message).toMatch(/Summarization needs a live AI provider/);
    expect(summary.body.error.message).toContain('AI_PROVIDER=openai-compatible');
    expect(summary.body.error.message).toContain('AI_API_KEY');
    expect(summary.body.data).toBeUndefined();

    // Refused turns leave no conversation or stub output behind.
    expect(await AiConversation.countDocuments()).toBe(0);
  });

  // Live provider calls are mocked here: this verifies the request/response plumbing and
  // per-mode instructions. Real model output requires a configured key.
  it('sends the same grammar paragraph through four distinct mode prompts to a mocked live provider', async () => {
    const user = await User.findById(aliceId);
    const modes = {
      basic: { marker: 'Mode: Basic Correction', label: 'Basic Correction' },
      professional: { marker: 'Mode: Professional', label: 'Professional' },
      natural: { marker: 'Mode: Natural', label: 'Natural' },
      simple: { marker: 'Mode: Simple English', label: 'Simple English' },
    };

    const systems = new Set();
    const texts = new Set();
    for (const [variant, { marker, label }] of Object.entries(modes)) {
      const expected = `Mocked ${label} correction of the paragraph.`;
      const provider = fakeProvider(async (request) => {
        expect(request.operation).toBe('grammar');
        expect(request.json).toBe(true);
        expect(request.system).toContain(marker);
        expect(request.system).toContain('Follow the requested mode strictly');
        expect(request.system).toContain('must not be identical to the input');
        expect(request.input).toMatchObject({ message: USER_INPUT, variant });
        expect(request.messages.at(-1)).toMatchObject({ role: 'user', content: USER_INPUT });
        systems.add(request.system);
        return { text: JSON.stringify({ text: expected }), usage: { promptTokens: 3, completionTokens: 2, totalTokens: 5 } };
      });

      const { conversation } = await chat(
        user,
        { mode: 'write', action: 'grammar', message: USER_INPUT, variant },
        provider,
      );
      expect(provider.complete).toHaveBeenCalledTimes(1);

      const reply = conversation.messages.at(-1);
      expect(reply).toMatchObject({
        role: 'assistant',
        action: 'grammar',
        provider: 'fake',
        content: expected,
        proposals: [],
        result: {
          kind: 'text',
          label: 'Corrected text',
          text: expected,
          original: USER_INPUT,
          variant,
        },
      });
      expect(reply.content).not.toBe(USER_INPUT);
      expect(conversation.messages.at(-2)).toMatchObject({
        role: 'user',
        action: 'grammar',
        content: USER_INPUT,
      });

      const saved = await AiConversation.findById(conversation._id);
      expect(saved.messages.at(-1).result).toMatchObject({
        label: 'Corrected text',
        text: expected,
        original: USER_INPUT,
        variant,
      });
      texts.add(saved.messages.at(-1).content);
    }

    expect(systems.size).toBe(4);
    expect(texts.size).toBe(4);
  });

  it('rejects unchanged or empty grammar output and saves nothing for rejected turns', async () => {
    const user = await User.findById(aliceId);
    for (const echoed of [USER_INPUT, `  ${USER_INPUT}  `]) {
      const provider = fakeProvider(async () => ({ text: JSON.stringify({ text: echoed }), usage: {} }));
      await expect(
        chat(user, { mode: 'write', action: 'grammar', message: USER_INPUT, variant: 'basic' }, provider),
      ).rejects.toMatchObject({ status: 502, code: 'AI_UNCHANGED' });
    }
    expect(await AiConversation.countDocuments()).toBe(0);

    const blank = await send(a, { mode: 'write', action: 'grammar', message: '   ' });
    expect(blank.status).toBe(400);
    expect(await AiConversation.countDocuments()).toBe(0);
  });

  it('passes the chosen grammar and summary modes to a mocked live provider', async () => {
    const user = await User.findById(aliceId);
    const provider = fakeProvider(async ({ operation }) => ({
      text: JSON.stringify(operation === 'grammar' ? { text: 'Corrected.' } : { summary: 'Short.' }),
      usage: {},
    }));

    const grammar = await chat(
      user,
      { mode: 'write', action: 'grammar', message: 'i has a apple', variant: 'professional' },
      provider,
    );
    const grammarRequest = provider.complete.mock.calls[0][0];
    expect(grammarRequest.system).toContain('Mode: Professional');
    expect(grammarRequest.input).toMatchObject({ variant: 'professional' });
    expect(grammar.conversation.messages.at(-1).result).toMatchObject({
      kind: 'text',
      text: 'Corrected.',
      original: 'i has a apple',
      variant: 'professional',
    });

    const summary = await chat(
      user,
      { mode: 'write', action: 'summarize', message: 'One. Two. Three.', variant: 'bullets' },
      provider,
    );
    const summaryRequest = provider.complete.mock.calls[1][0];
    expect(summaryRequest.system).toContain('Mode: Bullet Summary');
    expect(summaryRequest.input).toMatchObject({ variant: 'bullets', source: 'One. Two. Three.' });
    expect(summary.conversation.messages.at(-1).result).toMatchObject({
      kind: 'text',
      label: 'Summary',
      text: 'Short.',
      original: 'One. Two. Three.',
      variant: 'bullets',
    });
  });

  it('sends the same AI paragraph through five distinct summary mode prompts to a mocked live provider', async () => {
    const user = await User.findById(aliceId);
    const modes = {
      short: { marker: 'Mode: Short Summary', output: 'Short summary of artificial intelligence.' },
      detailed: {
        marker: 'Mode: Detailed Summary',
        output: 'Detailed summary covering all points about artificial intelligence.',
      },
      bullets: {
        marker: 'Mode: Bullet Summary',
        output: '- Defines artificial intelligence\n- Lists learning and reasoning tasks',
      },
      simple: { marker: 'Mode: Simple Summary', output: 'Simple summary in everyday words.' },
      academic: {
        marker: 'Mode: Academic Summary',
        output: 'Academic summary suitable for study notes.',
      },
    };

    const systems = new Set();
    const texts = new Set();
    for (const [variant, { marker, output }] of Object.entries(modes)) {
      const provider = fakeProvider(async (request) => {
        expect(request.operation).toBe('summarize');
        expect(request.json).toBe(true);
        expect(request.system).toContain(marker);
        expect(request.system).toContain('Follow the requested summary mode strictly');
        expect(request.input).toMatchObject({
          message: AI_PARAGRAPH,
          source: AI_PARAGRAPH,
          variant,
        });
        expect(request.messages.at(-1)).toMatchObject({ role: 'user', content: AI_PARAGRAPH });
        systems.add(request.system);
        return { text: JSON.stringify({ summary: output }), usage: {} };
      });

      const { conversation } = await chat(
        user,
        { mode: 'write', action: 'summarize', message: AI_PARAGRAPH, variant },
        provider,
      );
      expect(provider.complete).toHaveBeenCalledTimes(1);

      const reply = conversation.messages.at(-1);
      expect(reply).toMatchObject({
        role: 'assistant',
        action: 'summarize',
        provider: 'fake',
        content: output,
        proposals: [],
        result: {
          kind: 'text',
          label: 'Summary',
          text: output,
          original: AI_PARAGRAPH,
          variant,
        },
      });
      expect(reply.content).not.toBe(AI_PARAGRAPH);

      const saved = await AiConversation.findById(conversation._id);
      expect(saved.messages.at(-1)).toMatchObject({
        content: output,
        result: { kind: 'text', label: 'Summary', text: output, original: AI_PARAGRAPH, variant },
      });
      texts.add(saved.messages.at(-1).content);
    }

    expect(systems.size).toBe(5);
    expect(texts.size).toBe(5);
    expect([...texts].find((text) => text.startsWith('- '))).toMatch(/^- .+\n- /);
  });

  it('rejects empty summary sources and keeps note summaries ownership-scoped', async () => {
    const empty = await send(a, { mode: 'write', action: 'summarize' });
    expect(empty.status).toBe(400);
    expect(JSON.stringify(empty.body.error.details)).toContain('Provide text or a note');

    const emptyNote = await a.post('/api/notes', { title: 'Blank note', content: '' });
    const fromEmpty = await send(a, {
      mode: 'write',
      action: 'summarize',
      noteId: emptyNote.body.data.note._id,
    });
    expect(fromEmpty.status).toBe(400);

    await a.post('/api/notes', {
      title: 'My study notes',
      content: 'Python is a programming language. It is used for automation and data analysis.',
    });
    const bobsNote = await b.post('/api/notes', {
      title: 'Bob private note',
      content: 'Bob secret launch code. Do not share.',
    });
    const summary = await send(a, { mode: 'ask', action: 'ask', message: 'Summarize my notes.' });
    expect(summary.status).toBe(200);
    const reply = lastReply(summary);
    expect(reply.content).toContain('My study notes');
    expect(reply.content).toContain('Python is a programming language.');
    expect(reply.content).not.toContain(bobsNote.body.data.note.title);
    expect(reply.content).not.toContain('Bob secret');
  });

  it('routes inline Ask writing requests through live-only operations and asks for missing text', async () => {
    const grammar = await send(a, {
      mode: 'ask',
      action: 'ask',
      message: 'Correct my grammar: i has a apple',
    });
    expect(grammar.status).toBe(503);
    expect(grammar.body.error).toMatchObject({ code: 'AI_NOT_CONFIGURED' });
    expect(grammar.body.error.message).toMatch(/Grammar correction needs a live AI provider/);

    const summary = await send(a, {
      mode: 'ask',
      action: 'ask',
      message: 'Summarize this paragraph: The launch moved to March. The team finished the beta.',
    });
    expect(summary.status).toBe(503);
    expect(summary.body.error).toMatchObject({ code: 'AI_NOT_CONFIGURED' });
    expect(summary.body.error.message).toMatch(/Summarization needs a live AI provider/);
    expect(await AiConversation.countDocuments()).toBe(0);

    // With a live provider, inline Ask writing reuses the grammar operation and variant.
    const user = await User.findById(aliceId);
    const provider = fakeProvider(async () => ({
      text: JSON.stringify({ text: 'I have an apple.' }),
      usage: {},
    }));
    const live = await chat(
      user,
      { mode: 'ask', action: 'ask', message: 'Correct my grammar: i has a apple', variant: 'natural' },
      provider,
    );
    expect(provider.complete.mock.calls[0][0]).toMatchObject({ operation: 'grammar' });
    expect(provider.complete.mock.calls[0][0].system).toContain('Mode: Natural');
    expect(live.conversation.messages.at(-1)).toMatchObject({
      action: 'grammar',
      content: 'I have an apple.',
      result: { kind: 'text', text: 'I have an apple.', original: 'i has a apple', variant: 'natural' },
    });

    const missing = await send(a, { mode: 'ask', action: 'ask', message: 'Correct my grammar' });
    expect(missing.status).toBe(200);
    const missingReply = lastReply(missing);
    expect(missingReply.action).toBe('ask');
    expect(missingReply.content).toContain('Paste the text');
    expect(missingReply.proposals).toEqual([]);
  });
});

describe('ai: plan mode', () => {
  it('extracts tasks with priorities and deadlines and only applies after confirmation', async () => {
    const res = await send(a, {
      mode: 'plan',
      action: 'tasks',
      message: 'Pay rent tomorrow; Email Sam about the launch urgently; Water the plants',
    });

    expect(res.status).toBe(200);
    const { conversation } = res.body.data;
    const reply = lastReply(res);
    expect(reply.proposals).toHaveLength(1);
    const [proposal] = reply.proposals;
    expect(proposal).toMatchObject({ type: 'create_tasks', appliedAt: null });
    expect(proposal.id).toMatch(/^[0-9a-f-]{36}$/);

    const tasks = proposal.data.tasks;
    expect(tasks).toHaveLength(3);
    expect(tasks[0]).toMatchObject({
      title: 'Pay rent',
      priority: 'medium',
      dueDate: istAt(istDate(1), '17:00'),
    });
    expect(tasks[1]).toMatchObject({ title: 'Email Sam about the launch', priority: 'urgent', dueDate: null });
    expect(tasks[2]).toMatchObject({ title: 'Water the plants', priority: 'medium', dueDate: null });

    // Proposals never touch workspace data on their own.
    expect((await a.get('/api/tasks')).body.data.tasks).toHaveLength(0);

    // The client applies the proposal through the ordinary task endpoint...
    for (const task of tasks) {
      const created = await a.post('/api/tasks', task);
      expect(created.status).toBe(201);
      expect(created.body.data.task.title).toBe(task.title);
    }
    expect((await a.get('/api/tasks')).body.data.tasks).toHaveLength(3);

    // ...then marks it applied. Applying twice is harmless.
    const applied = await a.post(`/api/ai/conversations/${conversation._id}/proposals/${proposal.id}/apply`);
    expect(applied.status).toBe(200);
    const appliedAt = lastReply(applied).proposals[0].appliedAt;
    expect(appliedAt).toBeTruthy();

    const again = await a.post(`/api/ai/conversations/${conversation._id}/proposals/${proposal.id}/apply`);
    expect(again.status).toBe(200);
    expect(lastReply(again).proposals[0].appliedAt).toBe(appliedAt);

    const reloaded = await a.get(`/api/ai/conversations/${conversation._id}`);
    expect(lastReply(reloaded).proposals[0].appliedAt).toBe(appliedAt);
  });

  it('resolves relative deadlines in the user timezone', async () => {
    const cases = [
      ['Submit report tonight', istAt(istDate(0), '20:00')],
      ['Submit report today', istAt(istDate(0), '17:00')],
      ['Review budget in 3 days', istAt(istDate(3), '17:00')],
      ['Plan offsite next week', istAt(istDate(7), '17:00')],
      ['File taxes on 2027-03-31', zonedTimeToUtc('2027-03-31', '17:00', TZ).toISOString()],
    ];
    for (const [message, expected] of cases) {
      const res = await send(a, { mode: 'plan', action: 'tasks', message });
      expect(res.status).toBe(200);
      const [task] = lastReply(res).proposals[0].data.tasks;
      expect(task.dueDate, message).toBe(expected);
    }

    // Friday 17:00 in Kolkata is 11:30 UTC — proves the user's timezone is used, not the server's.
    const friday = await send(a, { mode: 'plan', action: 'tasks', message: 'Call the bank on Friday high priority' });
    const [task] = lastReply(friday).proposals[0].data.tasks;
    expect(task.priority).toBe('high');
    expect(task.title).toBe('Call the bank');
    expect(task.dueDate.endsWith('T11:30:00.000Z')).toBe(true);
  });

  it('reports when no tasks were found', async () => {
    const res = await send(a, { mode: 'plan', action: 'tasks', message: '   ' });
    // A blank message is rejected at the boundary.
    expect(res.status).toBe(400);

    const res2 = await send(a, { mode: 'plan', action: 'tasks', message: '...' });
    expect(res2.status).toBe(200);
    expect(lastReply(res2).proposals).toEqual([]);
  });

  it('breaks down an owned task into subtasks without applying them', async () => {
    const created = await a.post('/api/tasks', { title: 'Launch website' });
    const taskId = created.body.data.task._id;

    const res = await send(a, { mode: 'plan', action: 'breakdown', taskId });
    expect(res.status).toBe(200);
    const reply = lastReply(res);
    expect(reply.result.kind).toBe('list');
    expect(reply.result.items.length).toBeGreaterThanOrEqual(3);
    expect(reply.proposals[0]).toMatchObject({
      type: 'add_subtasks',
      data: { taskId, taskTitle: 'Launch website' },
    });

    // Still untouched until confirmed.
    expect((await a.get(`/api/tasks/${taskId}`)).body.data.task.subtasks).toHaveLength(0);

    const proposal = reply.proposals[0];
    for (const title of proposal.data.subtasks) {
      expect((await a.post(`/api/tasks/${taskId}/subtasks`, { title })).status).toBe(201);
    }
    expect((await a.get(`/api/tasks/${taskId}`)).body.data.task.subtasks).toHaveLength(
      proposal.data.subtasks.length,
    );
    const applied = await a.post(
      `/api/ai/conversations/${res.body.data.conversation._id}/proposals/${proposal.id}/apply`,
    );
    expect(lastReply(applied).proposals[0].appliedAt).toBeTruthy();
  });

  it('breaks down a described task by proposing a new task with subtasks', async () => {
    const res = await send(a, { mode: 'plan', action: 'breakdown', message: 'Organise a team offsite' });
    expect(res.status).toBe(200);
    const proposal = lastReply(res).proposals[0];
    expect(proposal.type).toBe('create_tasks');
    expect(proposal.data.tasks).toHaveLength(1);
    expect(proposal.data.tasks[0].title).toBe('Organise a team offsite');
    expect(proposal.data.tasks[0].subtasks.length).toBeGreaterThanOrEqual(3);
    expect((await a.post('/api/tasks', proposal.data.tasks[0])).status).toBe(201);
  });

  it('refuses to break down another user\'s task', async () => {
    const bobs = await b.post('/api/tasks', { title: 'Bob private task' });
    const res = await send(a, { mode: 'plan', action: 'breakdown', taskId: bobs.body.data.task._id });
    expect(res.status).toBe(404);
    expect(await AiConversation.countDocuments()).toBe(0);
  });

  it('suggests a schedule from the user\'s own open tasks only', async () => {
    await seedAlice();

    const res = await send(a, { mode: 'plan', action: 'schedule' });
    expect(res.status).toBe(200);
    const reply = lastReply(res);
    expect(reply.result.kind).toBe('schedule');
    expect(reply.result.blocks).toEqual([
      { start: '09:00', end: '10:00', title: 'Renew passport' },
      { start: '10:15', end: '11:00', title: 'Water plants' },
    ]);
    expect(reply.content).toContain('09:00–10:00');
    expect(JSON.stringify(reply)).not.toContain('Bob secret');
  });

  it('filters schedule tasks by the requested day window and rejects impossible dates', async () => {
    await seedAlice();

    const futureFrom = new Date(Date.now() + 30 * 86400000).toISOString();
    const futureTo = new Date(Date.now() + 31 * 86400000).toISOString();
    const res = await send(a, { mode: 'plan', action: 'schedule', dayFrom: futureFrom, dayTo: futureTo });
    expect(res.status).toBe(200);
    expect(lastReply(res).result.blocks).toEqual([]);
    expect(lastReply(res).content).toContain('No open tasks');

    expect((await send(a, { mode: 'plan', action: 'schedule', date: '2026-02-31' })).status).toBe(400);
    expect(
      (await send(a, { mode: 'plan', action: 'schedule', dayFrom: futureTo, dayTo: futureFrom })).status,
    ).toBe(400);
  });
});

describe('ai: write mode', () => {
  it('drafts a note that is saved only after confirmation', async () => {
    const res = await send(a, { mode: 'write', action: 'note', message: 'Write a note about the product launch' });
    expect(res.status).toBe(200);
    const reply = lastReply(res);
    expect(reply.result.kind).toBe('note');
    expect(reply.result.title.length).toBeGreaterThan(0);
    expect(reply.proposals[0]).toMatchObject({ type: 'create_note', appliedAt: null });
    expect(reply.proposals[0].data.title).toBe(reply.result.title);
    expect((await a.get('/api/notes')).body.data.notes).toHaveLength(0);

    const saved = await a.post('/api/notes', reply.proposals[0].data);
    expect(saved.status).toBe(201);
    expect(saved.body.data.note.title).toBe(reply.result.title);

    const applied = await a.post(
      `/api/ai/conversations/${res.body.data.conversation._id}/proposals/${reply.proposals[0].id}/apply`,
    );
    expect(lastReply(applied).proposals[0].appliedAt).toBeTruthy();
    expect((await a.get('/api/notes')).body.data.notes).toHaveLength(1);
  });

  it('drafts a document as html and saves it only after confirmation', async () => {
    const res = await send(a, { mode: 'write', action: 'document', message: 'Create a document about onboarding' });
    expect(res.status).toBe(200);
    const reply = lastReply(res);
    expect(reply.result.kind).toBe('document');
    expect(reply.result.contentHtml).toContain('<h1>');
    expect(reply.proposals[0].type).toBe('create_document');
    expect((await a.get('/api/documents')).body.data.documents).toHaveLength(0);

    const saved = await a.post('/api/documents', reply.proposals[0].data);
    expect(saved.status).toBe(201);
    expect(saved.body.data.document.contentHtml).toBe(reply.result.contentHtml);
    expect(saved.body.data.document.contentText).toContain('onboarding');
  });

  it('refuses grammar correction without a live provider and returns copyable text from a mocked live one', async () => {
    const refused = await send(a, {
      mode: 'write',
      action: 'grammar',
      message: 'i dont recieve teh report ,can you send it again',
    });
    expect(refused.status).toBe(503);
    expect(refused.body.error).toMatchObject({ code: 'AI_NOT_CONFIGURED' });
    expect(refused.body.error.message).toMatch(/Grammar correction needs a live AI provider/);
    expect(await AiConversation.countDocuments()).toBe(0);

    const user = await User.findById(aliceId);
    const provider = fakeProvider(async () => ({
      text: JSON.stringify({ text: "I don't receive the report, can you send it again." }),
      usage: {},
    }));
    const { conversation } = await chat(
      user,
      {
        mode: 'write',
        action: 'grammar',
        message: 'i dont recieve teh report ,can you send it again',
      },
      provider,
    );
    const reply = conversation.messages.at(-1);
    expect(reply.content).toBe("I don't receive the report, can you send it again.");
    expect(reply.proposals).toEqual([]);
    expect(reply.result).toEqual({
      kind: 'text',
      label: 'Corrected text',
      text: "I don't receive the report, can you send it again.",
      original: 'i dont recieve teh report ,can you send it again',
      variant: 'basic',
    });
  });

  it('summarizes an owned note with a mocked live provider and hides other users\' notes', async () => {
    const text =
      'The launch moved to March. The team finished the beta. Marketing prepared three campaigns. Support hired two new agents.';
    const refused = await send(a, { mode: 'write', action: 'summarize', message: text });
    expect(refused.status).toBe(503);
    expect(refused.body.error).toMatchObject({ code: 'AI_NOT_CONFIGURED' });
    expect(refused.body.error.message).toMatch(/Summarization needs a live AI provider/);
    expect(await AiConversation.countDocuments()).toBe(0);

    const noteContent = 'First key point here. Second key point here. Third point with extra detail.';
    const note = await a.post('/api/notes', { title: 'Long note', content: noteContent });
    const bobsNote = await b.post('/api/notes', { title: 'Bob note', content: 'Bob first. Bob second.' });

    // Another user's note is rejected as not found before any provider is called.
    const foreign = await send(a, { mode: 'write', action: 'summarize', noteId: bobsNote.body.data.note._id });
    expect(foreign.status).toBe(404);
    expect(JSON.stringify(foreign.body)).not.toContain('Bob first');

    // The default stub is refused for note summaries too.
    const stubNote = await send(a, { mode: 'write', action: 'summarize', noteId: note.body.data.note._id });
    expect(stubNote.status).toBe(503);
    expect(stubNote.body.error.code).toBe('AI_NOT_CONFIGURED');

    const user = await User.findById(aliceId);
    const provider = fakeProvider(async (request) => {
      expect(request.operation).toBe('summarize');
      expect(request.input).toMatchObject({
        source: noteContent,
        variant: 'short',
        noteTitle: 'Long note',
      });
      expect(request.messages.at(-1).content).toContain('Long note');
      return { text: JSON.stringify({ summary: 'Mocked summary of the note.' }), usage: {} };
    });
    const { conversation } = await chat(
      user,
      { mode: 'write', action: 'summarize', noteId: note.body.data.note._id },
      provider,
    );
    const reply = conversation.messages.at(-1);
    expect(reply.result).toEqual({
      kind: 'text',
      label: 'Summary',
      text: 'Mocked summary of the note.',
      original: '',
      variant: 'short',
    });
    expect(reply.content).toBe('Mocked summary of the note.');
    expect(JSON.stringify(conversation)).not.toContain('Bob first');
  });
});

describe('ai: workspace mode', () => {
  it('searches only the user\'s own tasks, notes and documents', async () => {
    await a.post('/api/tasks', { title: 'Quarterly budget review', description: 'Check budget numbers' });
    const note = await a.post('/api/notes', { title: 'Budget notes', content: 'Plan the budget carefully.' });
    const doc = await a.post('/api/documents', { title: 'Budget memo', contentHtml: '<p>Budget summary</p>' });
    const bobsNote = await b.post('/api/notes', { title: 'Budget secret', content: 'Bob budget secret' });

    const res = await send(a, { mode: 'workspace', action: 'search', message: 'budget' });
    expect(res.status).toBe(200);
    const reply = lastReply(res);
    expect(reply.result.kind).toBe('search');
    const matches = reply.result.matches;
    expect(matches.map((match) => match.type).sort()).toEqual(['document', 'note', 'task']);

    const ids = matches.map((match) => match.id);
    expect(ids).toContain(note.body.data.note._id);
    expect(ids).toContain(doc.body.data.document._id);
    expect(ids).not.toContain(bobsNote.body.data.note._id);
    expect(reply.content).toContain('Quarterly budget review');
    expect(reply.content).toContain('Budget notes');
    expect(JSON.stringify(reply)).not.toContain('Bob budget secret');
    expect(JSON.stringify(reply)).not.toContain('Bob secret');
  });

  it('says so when nothing matches', async () => {
    const res = await send(a, { mode: 'workspace', action: 'search', message: 'zzzz-nothing' });
    expect(res.status).toBe(200);
    expect(lastReply(res).result.matches).toEqual([]);
    expect(lastReply(res).content).toContain('No tasks, notes or documents');
  });

  it('converts actionable note lines into tasks and skips narrative', async () => {
    const note = await a.post('/api/notes', {
      title: 'Event planning',
      content: [
        '# Event planning',
        '',
        'The team discussed the venue and agreed it should feel informal.',
        '- [ ] Email Sam about the venue tomorrow',
        '- [x] Book the photographer',
        'Call the caterer urgent',
        'The budget still needs a final review.',
      ].join('\n'),
    });
    await b.post('/api/notes', { title: 'Bob plans', content: '- [ ] Transfer Bob money' });

    const res = await send(a, { mode: 'workspace', action: 'notes_to_tasks' });
    expect(res.status).toBe(200);
    const reply = lastReply(res);
    expect(reply.proposals).toHaveLength(1);
    const tasks = reply.proposals[0].data.tasks;
    expect(tasks.map((task) => task.title)).toEqual([
      'Email Sam about the venue',
      'Call the caterer',
    ]);
    expect(tasks[0]).toMatchObject({
      priority: 'medium',
      dueDate: istAt(istDate(1), '17:00'),
      sourceNoteTitle: 'Event planning',
    });
    expect(tasks[1]).toMatchObject({ priority: 'urgent', dueDate: null });
    expect(JSON.stringify(reply)).not.toContain('Transfer Bob money');

    // Creating through the normal endpoint accepts the proposal payload as-is.
    for (const task of tasks) {
      const body = { title: task.title, priority: task.priority, dueDate: task.dueDate };
      expect((await a.post('/api/tasks', body)).status).toBe(201);
    }

    // Converting a specific non-actionable note yields no proposal.
    const calm = await a.post('/api/notes', { title: 'Thoughts', content: 'Just some thoughts.\nMore thoughts here.' });
    const none = await send(a, {
      mode: 'workspace',
      action: 'notes_to_tasks',
      noteIds: [calm.body.data.note._id],
    });
    expect(none.status).toBe(200);
    expect(lastReply(none).proposals).toEqual([]);
    expect(lastReply(none).content).toContain("didn't find any actionable items");

    // An explicit selection still accepts owned notes.
    const selected = await send(a, {
      mode: 'workspace',
      action: 'notes_to_tasks',
      noteIds: [note.body.data.note._id],
    });
    expect(lastReply(selected).proposals[0].data.tasks).toHaveLength(2);
  });

  it('refuses foreign note ids and explains when there are no notes', async () => {
    const noNotes = await send(a, { mode: 'workspace', action: 'notes_to_tasks' });
    expect(noNotes.status).toBe(400);

    const bobs = await b.post('/api/notes', { title: 'Bob', content: '- [ ] Call Bob lawyer' });
    const foreign = await send(a, {
      mode: 'workspace',
      action: 'notes_to_tasks',
      noteIds: [bobs.body.data.note._id],
    });
    expect(foreign.status).toBe(404);
    expect(JSON.stringify(foreign.body)).not.toContain('Bob lawyer');
  });
});

describe('ai: conversations', () => {
  it('keeps history, accumulates usage, and scopes conversations to their owner', async () => {
    const first = await send(a, { mode: 'ask', action: 'ask', message: 'First question' });
    const id = first.body.data.conversation._id;

    const second = await send(a, {
      mode: 'write',
      action: 'note',
      message: 'Draft a note about the launch',
      conversationId: id,
    });
    expect(second.status).toBe(200);
    const conversation = second.body.data.conversation;
    expect(conversation._id).toBe(id);
    expect(conversation.title).toBe('First question');
    expect(conversation.mode).toBe('write');
    expect(conversation.messages.map((message) => message.role)).toEqual([
      'user',
      'assistant',
      'user',
      'assistant',
    ]);
    expect(conversation.usage.totalTokens).toBeGreaterThan(first.body.data.conversation.usage.totalTokens);

    const list = await a.get('/api/ai/conversations');
    expect(list.status).toBe(200);
    expect(list.body.data.conversations.map((item) => item._id)).toEqual([id]);
    expect((await b.get('/api/ai/conversations')).body.data.conversations).toEqual([]);

    // Bob cannot read, continue, delete or mark Alice's conversation.
    expect((await b.get(`/api/ai/conversations/${id}`)).status).toBe(404);
    expect((await b.delete(`/api/ai/conversations/${id}`)).status).toBe(404);
    expect(
      (await send(b, { mode: 'ask', action: 'ask', message: 'hijack', conversationId: id })).status,
    ).toBe(404);
    expect(
      (await b.post(`/api/ai/conversations/${id}/proposals/any-id/apply`)).status,
    ).toBe(404);
    expect((await b.get('/api/ai/conversations')).body.data.conversations).toEqual([]);

    expect((await a.post(`/api/ai/conversations/${id}/proposals/missing/apply`)).status).toBe(404);
    expect((await a.delete(`/api/ai/conversations/${id}`)).status).toBe(204);
    expect((await a.get(`/api/ai/conversations/${id}`)).status).toBe(404);
  });

  it('lists the most recently updated conversation first', async () => {
    const first = await send(a, { mode: 'ask', action: 'ask', message: 'Older chat' });
    await send(a, { mode: 'ask', action: 'ask', message: 'Newer chat' });
    await new Promise((resolve) => setTimeout(resolve, 15));
    await send(a, {
      mode: 'write',
      action: 'note',
      message: 'Draft a note to bump the conversation',
      conversationId: first.body.data.conversation._id,
    });

    const list = await a.get('/api/ai/conversations');
    expect(list.body.data.conversations).toHaveLength(2);
    expect(list.body.data.conversations[0]._id).toBe(first.body.data.conversation._id);
  });
});

describe('ai: provider boundary', () => {
  it('passes history and the current prompt to the provider and stores validated output', async () => {
    const user = await User.findById(aliceId);
    let call = 0;
    const provider = fakeProvider(async () => {
      call += 1;
      return {
        text: JSON.stringify({ answer: `Reply ${call}` }),
        usage: { promptTokens: 5, completionTokens: 7, totalTokens: 12 },
      };
    });

    const first = await chat(user, { mode: 'ask', action: 'ask', message: 'Hello there' }, provider);
    const conversationId = String(first.conversation._id);
    const second = await chat(
      user,
      { mode: 'ask', action: 'ask', message: 'Follow up', conversationId },
      provider,
    );

    expect(second.conversation.messages.map((message) => message.content)).toEqual([
      'Hello there',
      'Reply 1',
      'Follow up',
      'Reply 2',
    ]);
    expect(second.conversation.usage.totalTokens).toBe(24);

    const request = provider.complete.mock.calls[1][0];
    expect(request.operation).toBe('ask');
    expect(request.json).toBe(true);
    expect(request.system).toContain('JSON');
    expect(request.messages.map((message) => message.role)).toEqual(['user', 'assistant', 'user']);
    expect(request.messages[0].content).toBe('Hello there');
    expect(request.messages[1].content).toBe('Reply 1');
    expect(request.messages[2].content).toContain('Follow up');
    expect(request.signal).toBeInstanceOf(AbortSignal);
  });

  it('turns unreadable or wrongly shaped model output into 502 without saving anything', async () => {
    const user = await User.findById(aliceId);
    const replies = ['not json at all', '{"answer": 42}', '{"unexpected": true}'];
    for (const text of replies) {
      const provider = fakeProvider(async () => ({ text, usage: {} }));
      await expect(
        chat(user, { mode: 'ask', action: 'ask', message: 'hi' }, provider),
      ).rejects.toMatchObject({ status: 502, code: 'AI_INVALID_OUTPUT' });
    }
    expect(await AiConversation.countDocuments()).toBe(0);
  });

  it('accepts fenced json from the model', async () => {
    const user = await User.findById(aliceId);
    const provider = fakeProvider(async () => ({
      text: '```json\n{"answer":"Fenced answer"}\n```',
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
    }));
    const result = await chat(user, { mode: 'ask', action: 'ask', message: 'hi' }, provider);
    expect(result.conversation.messages[1].content).toBe('Fenced answer');
  });

  it('sanitizes model-generated document html before proposing it', async () => {
    const user = await User.findById(aliceId);
    const provider = fakeProvider(async () => ({
      text: JSON.stringify({
        title: 'Unsafe draft',
        contentHtml:
          '<h1>Hi</h1><script>alert(1)</script><p onclick="steal()">Body</p><img src="x" onerror="alert(2)"><a href="javascript:alert(3)">link</a>',
      }),
      usage: {},
    }));

    const { conversation } = await chat(
      user,
      { mode: 'write', action: 'document', message: 'draft' },
      provider,
    );
    const reply = conversation.messages[1];
    const html = reply.proposals[0].data.contentHtml;
    expect(html).toContain('<h1>Hi</h1>');
    expect(html).toContain('<p>Body</p>');
    expect(html).not.toMatch(/<script|onclick|onerror|<img|javascript:/i);
    expect(reply.result.contentHtml).toBe(html);
  });

  it('maps timeouts to 504 and provider failures to 502', async () => {
    const request = { operation: 'ask', system: '', messages: [], input: {}, json: true };

    const hanging = {
      complete: ({ signal }) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    };
    await expect(callProvider(hanging, request, 20)).rejects.toMatchObject({
      status: 504,
      code: 'AI_TIMEOUT',
    });

    const failing = {
      complete: async () => {
        throw new Error('upstream 500');
      },
    };
    await expect(callProvider(failing, request, 200)).rejects.toMatchObject({
      status: 502,
      code: 'AI_UNAVAILABLE',
    });

    const unconfigured = {
      complete: async () => {
        throw new ApiError(503, 'AI_NOT_CONFIGURED', 'no key');
      },
    };
    await expect(callProvider(unconfigured, request, 200)).rejects.toMatchObject({
      status: 503,
      code: 'AI_NOT_CONFIGURED',
    });

    // A failing provider call does not leave a half-written conversation behind.
    const user = await User.findById(aliceId);
    await expect(
      chat(user, { mode: 'ask', action: 'ask', message: 'hi' }, failing),
    ).rejects.toMatchObject({ status: 502 });
    expect(await AiConversation.countDocuments()).toBe(0);
  });

  it('calls an OpenAI-compatible endpoint with server-side credentials and parses usage', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: '{"answer":"From the provider"}' } }],
        usage: { prompt_tokens: 11, completion_tokens: 4, total_tokens: 15 },
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      const provider = createOpenAiProvider({
        baseUrl: 'https://llm.example.test/v1/',
        apiKey: 'secret-key',
        model: 'test-model',
        reasoningEffort: 'none',
      });
      const result = await provider.complete({
        operation: 'ask',
        system: 'system rules',
        messages: [{ role: 'user', content: 'hi' }],
        json: true,
        maxTokens: 300,
        signal: new AbortController().signal,
      });

      expect(result).toEqual({
        text: '{"answer":"From the provider"}',
        usage: { promptTokens: 11, completionTokens: 4, totalTokens: 15 },
      });
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://llm.example.test/v1/chat/completions');
      expect(init.headers.Authorization).toBe('Bearer secret-key');
      const body = JSON.parse(init.body);
      expect(body).toMatchObject({
        model: 'test-model',
        max_tokens: 300,
        response_format: { type: 'json_object' },
        reasoning_effort: 'none',
      });
      expect(body.messages).toEqual([
        { role: 'system', content: 'system rules' },
        { role: 'user', content: 'hi' },
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('reports a missing API key as 503 AI_NOT_CONFIGURED before calling the network', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const provider = createOpenAiProvider({ baseUrl: 'https://llm.example.test/v1', apiKey: '', model: 'm' });
      await expect(
        provider.complete({ system: '', messages: [], json: true, maxTokens: 100 }),
      ).rejects.toMatchObject({ status: 503, code: 'AI_NOT_CONFIGURED' });
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('ai: limits, helpers and stub rules', () => {
  it('enforces per-user request and daily limits', () => {
    const limiter = createAiLimiter({ windowMs: 60_000, max: 2, dailyMax: 10 });
    const run = (userId) => {
      const req = { user: { id: userId } };
      const res = {
        headers: {},
        statusCode: 200,
        body: null,
        set(name, value) {
          this.headers[name] = value;
        },
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(payload) {
          this.body = payload;
          return this;
        },
      };
      let passed = false;
      limiter(req, res, () => {
        passed = true;
      });
      return { passed, res };
    };

    expect(run('user-1').passed).toBe(true);
    expect(run('user-1').passed).toBe(true);
    const third = run('user-1');
    expect(third.passed).toBe(false);
    expect(third.res.statusCode).toBe(429);
    expect(third.res.body.error.code).toBe('RATE_LIMITED');
    expect(Number(third.res.headers['Retry-After'])).toBeGreaterThanOrEqual(1);
    // Other users are unaffected.
    expect(run('user-2').passed).toBe(true);

    const daily = createAiLimiter({ windowMs: 60_000, max: 100, dailyMax: 1 });
    const dailyRes = {
      headers: {},
      set(name, value) {
        this.headers[name] = value;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };
    let dailyPassed = 0;
    daily({ user: { id: 'u' } }, dailyRes, () => {
      dailyPassed += 1;
    });
    daily({ user: { id: 'u' } }, dailyRes, () => {
      dailyPassed += 1;
    });
    expect(dailyPassed).toBe(1);
    expect(dailyRes.statusCode).toBe(429);
    expect(dailyRes.body.error.message).toContain('Daily');
    // The daily quota resets at 00:00 UTC, so Retry-After points at that moment.
    const retryAfter = Number(dailyRes.headers['Retry-After']);
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(86_400);
  });

  it('converts local wall-clock times to UTC correctly, including DST', () => {
    expect(zonedTimeToUtc('2026-12-20', '17:00', 'Asia/Kolkata').toISOString()).toBe(
      '2026-12-20T11:30:00.000Z',
    );
    // New York is UTC-5 in January and UTC-4 in July.
    expect(zonedTimeToUtc('2026-01-15', '09:00', 'America/New_York').toISOString()).toBe(
      '2026-01-15T14:00:00.000Z',
    );
    expect(zonedTimeToUtc('2026-07-01', '09:00', 'America/New_York').toISOString()).toBe(
      '2026-07-01T13:00:00.000Z',
    );
    expect(localDateInTimeZone(new Date('2026-12-16T20:00:00Z'), 'Asia/Kolkata')).toBe('2026-12-17');
    expect(localDateInTimeZone(new Date('2026-12-16T20:00:00Z'), 'UTC')).toBe('2026-12-16');
    expect(addDaysToDateString('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('stub task extraction handles priority words, titles and empty input', async () => {
    const provider = createStubProvider();
    const now = new Date('2026-12-16T08:00:00Z');
    const tasks = extractTasks(
      'Urgent: Fix the login bug\n- [ ] low priority: tidy desktop\nFinish slides by 2026-12-24',
      now.toISOString(),
      'UTC',
    );
    expect(tasks).toEqual([
      { title: 'Fix the login bug', description: '', priority: 'urgent', dueDate: null, subtasks: [] },
      { title: 'tidy desktop', description: '', priority: 'low', dueDate: null, subtasks: [] },
      {
        title: 'Finish slides',
        description: '',
        priority: 'medium',
        dueDate: '2026-12-24T17:00:00.000Z',
        subtasks: [],
      },
    ]);
    // "by 2026-12-24" leaves a dangling preposition; the date is still extracted.
    const empty = await provider.complete({
      operation: 'task_extract',
      input: { message: '   ', now: now.toISOString(), timezone: 'UTC' },
      messages: [],
    });
    expect(JSON.parse(empty.text)).toEqual({ tasks: [] });
  });
});
