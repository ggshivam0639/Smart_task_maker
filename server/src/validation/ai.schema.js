import { z } from 'zod';
import { AI_MODES } from '../models/AiConversation.js';
import { objectId } from './common.js';
import { GRAMMAR_VARIANTS, SUMMARY_VARIANTS, VARIANTS_BY_ACTION } from '../services/ai/variants.js';

const variantIds = [
  ...new Set([
    ...GRAMMAR_VARIANTS.map((variant) => variant.id),
    ...SUMMARY_VARIANTS.map((variant) => variant.id),
  ]),
];

export const AI_ACTIONS_BY_MODE = {
  ask: ['ask'],
  write: ['note', 'document', 'grammar', 'summarize'],
  plan: ['tasks', 'breakdown', 'schedule'],
  workspace: ['search', 'notes_to_tasks'],
};

const actions = Object.values(AI_ACTIONS_BY_MODE).flat();

const dateInstant = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid date')
  .transform((value) => new Date(value));

// Actions whose message is optional; the UI still sends one for most of them.
const MESSAGE_OPTIONAL = new Set(['schedule', 'notes_to_tasks', 'summarize', 'breakdown']);

export const chatSchema = z
  .object({
    mode: z.enum(AI_MODES),
    action: z.enum(actions),
    message: z.string().trim().max(4000, 'Message is too long (max 4000 characters)').optional(),
    variant: z.enum(variantIds).optional(),
    conversationId: objectId.optional(),
    noteId: objectId.optional(),
    taskId: objectId.optional(),
    noteIds: z.array(objectId).min(1).max(10).optional(),
    dayFrom: dateInstant.optional(),
    dayTo: dateInstant.optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD').optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!AI_ACTIONS_BY_MODE[data.mode].includes(data.action)) {
      ctx.addIssue({
        code: 'custom',
        path: ['action'],
        message: `Action "${data.action}" is not available in ${data.mode} mode`,
      });
    }

    const message = data.message ?? '';
    if (!MESSAGE_OPTIONAL.has(data.action) && !message) {
      ctx.addIssue({ code: 'custom', path: ['message'], message: 'Message is required' });
    }
    if (data.action === 'summarize' && !message && !data.noteId) {
      ctx.addIssue({ code: 'custom', path: ['message'], message: 'Provide text or a note to summarize' });
    }
    if (data.action === 'breakdown' && !message && !data.taskId) {
      ctx.addIssue({ code: 'custom', path: ['message'], message: 'Describe a task or pick one to break down' });
    }
    if (data.dayFrom && data.dayTo && data.dayFrom >= data.dayTo) {
      ctx.addIssue({ code: 'custom', path: ['dayTo'], message: 'dayTo must be after dayFrom' });
    }
    if (data.variant && !(VARIANTS_BY_ACTION[data.action] ?? []).includes(data.variant)) {
      ctx.addIssue({
        code: 'custom',
        path: ['variant'],
        message: `Variant "${data.variant}" is not valid for ${data.action}`,
      });
    }
  });

export const conversationParams = z.object({ id: objectId });
export const proposalParams = z.object({ id: objectId, proposalId: z.string().min(1).max(100) });
