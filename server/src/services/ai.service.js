import crypto from 'node:crypto';
import { AiConversation } from '../models/AiConversation.js';
import { ApiError } from '../utils/ApiError.js';
import { localDateInTimeZone } from '../utils/dates.js';
import { OUTPUT_SCHEMAS, PROPOSAL_DATA_SCHEMAS, toProposalTasks } from './ai/outputs.js';
import { callProvider, getProvider, providerStatus } from './ai/provider.js';
import { buildSystemPrompt, buildUserPrompt } from './ai/prompts.js';
import { variantOrDefault } from './ai/variants.js';
import {
  loadNotesForConversion,
  loadOpenTasks,
  loadWorkspaceAnswer,
  searchWorkspace,
} from './ai/context.js';
import { classifyIntent } from './ai/intent.js';
import { getNote } from './note.service.js';
import { getTask } from './task.service.js';

const HISTORY_LIMIT = 10;
const HISTORY_MESSAGE_CHARS = 1500;
const MAX_MESSAGES = 100;
const LIST_LIMIT = 50;
const NOTE_PROMPT_CHARS = 4000;
const SUMMARY_SOURCE_CHARS = 12_000;
// The stub is a deterministic demo for workspace operations, never a substitute for model writing.
const LIVE_ONLY_OPERATIONS = new Set(['grammar', 'summarize']);

function assertLiveProvider(provider, operation) {
  if (!LIVE_ONLY_OPERATIONS.has(operation) || provider?.name !== 'stub') return;
  const label = operation === 'grammar' ? 'Grammar correction' : 'Summarization';
  throw new ApiError(
    503,
    'AI_NOT_CONFIGURED',
    `${label} needs a live AI provider. Set AI_PROVIDER=openai-compatible and AI_API_KEY in server/.env, then restart the API.`,
  );
}

export function getProviderStatus() {
  return providerStatus();
}

export const OPERATION_BY_ACTION = {
  ask: 'ask',
  note: 'note',
  document: 'document',
  grammar: 'grammar',
  summarize: 'summarize',
  tasks: 'task_extract',
  breakdown: 'breakdown',
  schedule: 'schedule',
  search: 'workspace_search',
  notes_to_tasks: 'notes_to_tasks',
};

function short(text, max = 60) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function conversationTitle(text) {
  return short(text, 60) || 'New conversation';
}

function parseOutput(operation, text) {
  const cleaned = String(text ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  let raw;
  try {
    raw = JSON.parse(cleaned);
  } catch {
    throw new ApiError(502, 'AI_INVALID_OUTPUT', 'The assistant returned a response that could not be read. Please try again.');
  }

  const parsed = OUTPUT_SCHEMAS[operation].safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(502, 'AI_INVALID_OUTPUT', 'The assistant returned a response in an unexpected format. Please try again.');
  }
  return parsed.data;
}

function makeProposal(type, label, data) {
  const checked = PROPOSAL_DATA_SCHEMAS[type].safeParse(data);
  if (!checked.success) {
    throw new ApiError(502, 'AI_INVALID_OUTPUT', 'The assistant proposed a change that failed validation. Please try again.');
  }
  return { id: crypto.randomUUID(), type, label, data: checked.data, appliedAt: null };
}

/** Runs the scoped read-only tools an action or ask intent needs. Nothing is written here. */
async function prepare(user, input, clock, askIntent) {
  const { message, action } = input;

  switch (action) {
    case 'ask': {
      const base = { message, today: clock.today, timezone: clock.timezone };

      if (askIntent?.category === 'workspace_question') {
        const data = await loadWorkspaceAnswer(user.id, askIntent.scope, clock);
        return {
          toolInput: {
            ...base,
            intent: { category: 'workspace_question', scope: askIntent.scope.type },
            data,
          },
        };
      }

      if (askIntent?.category === 'feature_question') {
        const { feature } = askIntent;
        return {
          toolInput: {
            ...base,
            intent: { category: 'feature_question' },
            feature: {
              name: feature.name,
              summary: feature.summary,
              details: feature.details,
            },
          },
        };
      }

      if (askIntent?.category === 'writing_request') {
        return {
          toolInput: {
            ...base,
            intent: {
              category: 'writing_request',
              action: askIntent.action,
              ...(askIntent.variant ? { variant: askIntent.variant } : {}),
            },
          },
        };
      }

      if (askIntent?.category === 'action_request') {
        return {
          toolInput: {
            ...base,
            intent: { category: 'action_request', supported: Boolean(askIntent.supported) },
          },
        };
      }

      return {
        toolInput: {
          ...base,
          intent: {
            category: askIntent?.category === 'general_question' ? 'general_question' : 'ambiguous',
            ...(askIntent?.greeting ? { greeting: true } : {}),
          },
        },
      };
    }

    case 'tasks':
      return { toolInput: { message, now: clock.now.toISOString(), today: clock.today, timezone: clock.timezone } };

    case 'breakdown': {
      const task = input.taskId ? await getTask(user.id, input.taskId) : null;
      const taskTitle = task ? task.title : message;
      const prompt = message || `Break down "${taskTitle}" into steps`;
      return {
        task,
        toolInput: { message: prompt, taskTitle, today: clock.today, timezone: clock.timezone },
        userContent: prompt,
      };
    }

    case 'note':
    case 'document':
      return { toolInput: { message } };

    case 'grammar': {
      const variant = variantOrDefault('grammar', input.variant);
      return {
        toolInput: { message, variant },
        variant,
        original: message,
      };
    }

    case 'summarize': {
      const note = input.noteId ? await getNote(user.id, input.noteId) : null;
      const source = String((note ? note.content : message) ?? '')
        .trim()
        .slice(0, SUMMARY_SOURCE_CHARS);
      if (!source) {
        throw ApiError.badRequest('There is no text to summarize. Add some text or pick a note with content.');
      }
      const variant = variantOrDefault('summarize', input.variant);
      return {
        toolInput: {
          message: message || `Summarize the note "${note.title || 'Untitled note'}"`,
          source,
          variant,
          ...(note ? { noteTitle: note.title || 'Untitled note' } : {}),
        },
        userContent: message || `Summarize the note "${note.title || 'Untitled note'}"`,
        variant,
        original: note ? null : message.trim(),
      };
    }

    case 'schedule': {
      const date = input.date ?? clock.today;
      const parsed = new Date(`${date}T00:00:00Z`);
      if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
        throw ApiError.badRequest('Invalid date');
      }
      const tasks = await loadOpenTasks(user.id, { dayFrom: input.dayFrom, dayTo: input.dayTo });
      return {
        date,
        toolInput: { message, date, timezone: clock.timezone, tasks },
        userContent: message || `Suggest a schedule for ${date}`,
      };
    }

    case 'search': {
      const matches = await searchWorkspace(user.id, message);
      return { toolInput: { message, query: message, matches } };
    }

    case 'notes_to_tasks': {
      const notes = await loadNotesForConversion(user.id, input.noteIds);
      if (!notes.length) {
        throw ApiError.badRequest('No notes available to convert. Create a note first.');
      }
      return {
        notes,
        toolInput: {
          message,
          today: clock.today,
          now: clock.now.toISOString(),
          timezone: clock.timezone,
          notes: notes.map((note) => ({
            id: String(note._id),
            title: note.title || 'Untitled note',
            content: String(note.content ?? '').slice(0, NOTE_PROMPT_CHARS),
          })),
        },
        userContent: message || 'Convert the actionable items in my notes into tasks',
      };
    }

    default:
      throw ApiError.badRequest('Unsupported action');
  }
}

/** Turns validated model output into the thread content, card payload and server-built proposals. */
function buildOutcome(action, output, prepared) {
  switch (action) {
    case 'ask':
      return { content: output.answer, result: null, proposals: [] };

    case 'tasks': {
      const tasks = toProposalTasks(output.tasks);
      if (!tasks.length) {
        return {
          content:
            'I couldn\'t find any tasks in that message. Try listing them one per line, for example: "Pay rent tomorrow; Email Sam urgent".',
          result: null,
          proposals: [],
        };
      }
      const label = `Add ${tasks.length} task${tasks.length === 1 ? '' : 's'}`;
      return {
        content: `I found ${tasks.length} task${tasks.length === 1 ? '' : 's'}. Review the proposal and confirm to add ${tasks.length === 1 ? 'it' : 'them'} to your workspace.`,
        result: null,
        proposals: [makeProposal('create_tasks', label, { tasks })],
      };
    }

    case 'breakdown': {
      const steps = output.steps;
      if (prepared.task) {
        const proposal = makeProposal('add_subtasks', `Add ${steps.length} subtasks to "${short(prepared.task.title, 50)}"`, {
          taskId: String(prepared.task._id),
          taskTitle: prepared.task.title,
          subtasks: steps,
        });
        return {
          content: `Here is a breakdown of "${short(prepared.task.title, 80)}" into ${steps.length} steps. Confirm to add them as subtasks.`,
          result: { kind: 'list', items: steps },
          proposals: [proposal],
        };
      }
      const title = short(prepared.toolInput.message, 200) || 'Untitled task';
      const proposal = makeProposal('create_tasks', `Add task "${short(title, 50)}" with ${steps.length} subtasks`, {
        tasks: [
          {
            title,
            description: '',
            priority: 'medium',
            dueDate: null,
            subtasks: steps.map((step) => ({ title: step })),
          },
        ],
      });
      return {
        content: `Here is a breakdown of "${short(title, 80)}" into ${steps.length} steps. Confirm to create the task with these subtasks.`,
        result: { kind: 'list', items: steps },
        proposals: [proposal],
      };
    }

    case 'note': {
      const proposal = makeProposal('create_note', `Save note "${short(output.title, 50)}"`, {
        title: output.title,
        content: output.content,
      });
      return {
        content: `I drafted a note titled "${short(output.title, 80)}". Review it and confirm to save it to Notes.`,
        result: { kind: 'note', title: output.title, content: output.content },
        proposals: [proposal],
      };
    }

    case 'document': {
      const proposal = makeProposal('create_document', `Save document "${short(output.title, 50)}"`, {
        title: output.title,
        contentHtml: output.contentHtml,
      });
      return {
        content: `I drafted a document titled "${short(output.title, 80)}". Confirm to save it to Documents.`,
        result: { kind: 'document', title: output.title, contentHtml: output.contentHtml },
        proposals: [proposal],
      };
    }

    case 'grammar': {
      const original = String(prepared.original ?? '').trim();
      const corrected = String(output.text ?? '').trim();
      if (corrected === original) {
        throw new ApiError(
          502,
          'AI_UNCHANGED',
          'The AI returned your text unchanged, so no correction was applied. Try again or choose a different style.',
        );
      }
      return {
        content: corrected,
        result: {
          kind: 'text',
          label: 'Corrected text',
          text: corrected,
          original: prepared.original ?? '',
          variant: prepared.variant,
        },
        proposals: [],
      };
    }

    case 'summarize':
      return {
        content: output.summary,
        result: {
          kind: 'text',
          label: 'Summary',
          text: output.summary,
          original: prepared.original ?? '',
          variant: prepared.variant,
        },
        proposals: [],
      };

    case 'schedule': {
      const { date } = prepared;
      const timezone = prepared.toolInput.timezone;
      const lines = output.blocks.map((block) => `- **${block.start}–${block.end}** ${block.title}`);
      const body = output.blocks.length
        ? `Suggested schedule for ${date} (${timezone}):\n\n${lines.join('\n')}`
        : `No tasks scheduled for ${date}.`;
      const content = output.notes ? `${body}\n\n${output.notes}` : body;
      return {
        content,
        result: { kind: 'schedule', date, blocks: output.blocks, notes: output.notes },
        proposals: [],
      };
    }

    case 'search':
      return { content: output.answer, result: { kind: 'search', matches: prepared.toolInput.matches }, proposals: [] };

    case 'notes_to_tasks': {
      const tasks = toProposalTasks(output.tasks);
      const noteCount = prepared.notes.length;
      const noteWord = `note${noteCount === 1 ? '' : 's'}`;
      if (!tasks.length) {
        return {
          content: `I checked ${noteCount} ${noteWord} but didn't find any actionable items. Try adding checkboxes or clear to-dos like "Email Sam tomorrow".`,
          result: null,
          proposals: [],
        };
      }
      const label = `Add ${tasks.length} task${tasks.length === 1 ? '' : 's'} from ${noteCount} ${noteWord}`;
      return {
        content: `I found ${tasks.length} actionable item${tasks.length === 1 ? '' : 's'} across ${noteCount} ${noteWord}. Confirm to add ${tasks.length === 1 ? 'it' : 'them'} as tasks.`,
        result: null,
        proposals: [makeProposal('create_tasks', label, { tasks })],
      };
    }

    default:
      throw ApiError.badRequest('Unsupported action');
  }
}

/**
 * One assistant turn: resolve scoped context, call the provider, validate its JSON,
 * and store the reply with any proposals. Workspace data is never modified here.
 */
export async function chat(user, input, provider = getProvider()) {
  const { mode, action } = input;
  const message = input.message ?? '';
  const timezone = user.timezone || 'UTC';
  const now = new Date();
  const today = localDateInTimeZone(now, timezone);

  // Ask mode classifies intent before choosing context. Supported action requests reuse the
  // ordinary proposal-producing operations; read-only questions get only their scoped data.
  const askIntent = action === 'ask' ? classifyIntent(message) : null;
  let effectiveInput = input;
  let effectiveAction = action;
  if (action === 'ask' && askIntent?.category === 'action_request' && askIntent.supported) {
    effectiveAction = askIntent.action;
    effectiveInput = {
      ...input,
      action: effectiveAction,
      message: askIntent.normalizedMessage ?? input.message,
      ...(askIntent.variant ? { variant: askIntent.variant } : {}),
    };
  }
  const operation = OPERATION_BY_ACTION[effectiveAction];

  const conversation = input.conversationId
    ? await AiConversation.findOne({ _id: input.conversationId, userId: user.id })
    : new AiConversation({ userId: user.id });
  if (!conversation) throw ApiError.notFound('Conversation not found');

  const history = conversation.messages.length
    ? conversation.messages
        .slice(-HISTORY_LIMIT)
        .map((entry) => ({ role: entry.role, content: String(entry.content ?? '').slice(0, HISTORY_MESSAGE_CHARS) }))
    : [];

  const prepared = await prepare(user, effectiveInput, { now, today, timezone }, askIntent);
  assertLiveProvider(provider, operation);
  const messages = [...history, { role: 'user', content: buildUserPrompt(operation, prepared.toolInput) }];

  const completion = await callProvider(provider, {
    operation,
    system: buildSystemPrompt(operation, prepared.toolInput),
    messages,
    input: prepared.toolInput,
    json: true,
  });

  const output = parseOutput(operation, completion.text);
  const outcome = buildOutcome(effectiveAction, output, prepared);

  const userContent = prepared.userContent || message;
  conversation.title =
    conversation.title && conversation.title !== 'New conversation'
      ? conversation.title
      : conversationTitle(userContent);
  conversation.mode = mode;
  conversation.messages.push(
    { role: 'user', mode, action: effectiveAction, content: userContent, createdAt: now },
    {
      role: 'assistant',
      mode,
      action: effectiveAction,
      content: outcome.content,
      result: outcome.result ?? null,
      proposals: outcome.proposals ?? [],
      provider: provider.name || 'custom',
      createdAt: new Date(),
    },
  );
  if (conversation.messages.length > MAX_MESSAGES) {
    conversation.messages = conversation.messages.slice(-MAX_MESSAGES);
  }

  const usage = completion.usage ?? {};
  conversation.usage.promptTokens = (conversation.usage.promptTokens ?? 0) + (usage.promptTokens ?? 0);
  conversation.usage.completionTokens = (conversation.usage.completionTokens ?? 0) + (usage.completionTokens ?? 0);
  conversation.usage.totalTokens = (conversation.usage.totalTokens ?? 0) + (usage.totalTokens ?? 0);

  await conversation.save();
  return { conversation };
}

export function listConversations(userId) {
  return AiConversation.find({ userId })
    .sort({ updatedAt: -1 })
    .limit(LIST_LIMIT)
    .select('title mode usage createdAt updatedAt');
}

export async function getConversation(userId, conversationId) {
  const conversation = await AiConversation.findOne({ _id: conversationId, userId });
  if (!conversation) throw ApiError.notFound('Conversation not found');
  return conversation;
}

export async function deleteConversation(userId, conversationId) {
  const deleted = await AiConversation.findOneAndDelete({ _id: conversationId, userId });
  if (!deleted) throw ApiError.notFound('Conversation not found');
}

/** Marks a proposal as confirmed after the client has applied it through the normal CRUD endpoints. */
export async function markProposalApplied(userId, conversationId, proposalId) {
  const conversation = await getConversation(userId, conversationId);
  let proposal = null;
  for (const entry of conversation.messages) {
    const found = entry.proposals?.find((item) => item.id === proposalId);
    if (found) {
      proposal = found;
      break;
    }
  }
  if (!proposal) throw ApiError.notFound('Proposal not found');

  if (!proposal.appliedAt) {
    proposal.appliedAt = new Date();
    conversation.markModified('messages');
    await conversation.save();
  }
  return conversation;
}
