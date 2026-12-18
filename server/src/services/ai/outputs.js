import { z } from 'zod';
import { PRIORITIES } from '../../models/Task.js';
import { objectId } from '../../validation/common.js';
import { htmlToText, sanitizeBasicHtml } from '../../utils/text.js';

const isoInstant = z
  .string()
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid date')
  .transform((value) => new Date(value).toISOString());

const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM');

// Model output is treated as untrusted input: optional fields tolerate null, values are bounded.
const taskDraft = z.object({
  title: z.string().trim().min(1).max(200),
  description: z
    .string()
    .trim()
    .max(1000)
    .nullish()
    .transform((value) => value ?? ''),
  priority: z
    .enum(PRIORITIES)
    .nullish()
    .transform((value) => value ?? 'medium'),
  dueDate: isoInstant.nullish(),
  subtasks: z
    .array(z.string().trim().min(1).max(200))
    .max(20)
    .nullish()
    .transform((value) => value ?? []),
  sourceNoteTitle: z.string().trim().min(1).max(200).optional(),
});

const taskListOutput = z.object({ tasks: z.array(taskDraft).max(20) });

const scheduleBlock = z
  .object({
    start: timeOfDay,
    end: timeOfDay,
    title: z.string().trim().min(1).max(200),
  })
  .refine((block) => block.end > block.start, { message: 'Block must end after it starts', path: ['end'] });

export const OUTPUT_SCHEMAS = {
  ask: z.object({ answer: z.string().trim().min(1).max(8000) }),
  task_extract: taskListOutput,
  breakdown: z.object({ steps: z.array(z.string().trim().min(1).max(200)).min(2).max(15) }),
  note: z.object({
    title: z.string().trim().min(1).max(200),
    content: z.string().trim().min(1).max(50_000),
  }),
  document: z.object({
    title: z.string().trim().min(1).max(200),
    contentHtml: z
      .string()
      .max(100_000)
      .transform((html) => sanitizeBasicHtml(html))
      .refine((html) => htmlToText(html).length > 0, 'Document has no readable content'),
  }),
  grammar: z.object({ text: z.string().trim().min(1).max(8000) }),
  summarize: z.object({ summary: z.string().trim().min(1).max(4000) }),
  schedule: z.object({
    blocks: z.array(scheduleBlock).max(30),
    notes: z
      .string()
      .trim()
      .max(1000)
      .nullish()
      .transform((value) => value ?? ''),
  }),
  workspace_search: z.object({ answer: z.string().trim().min(1).max(8000) }),
  notes_to_tasks: taskListOutput,
};

const proposalTask = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000),
  priority: z.enum(PRIORITIES),
  dueDate: z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid date').nullable(),
  subtasks: z.array(z.object({ title: z.string().trim().min(1).max(200) })).max(50),
  sourceNoteTitle: z.string().trim().min(1).max(200).optional(),
});

// Shapes the client may apply through the normal CRUD endpoints after the user confirms.
export const PROPOSAL_DATA_SCHEMAS = {
  create_tasks: z.object({ tasks: z.array(proposalTask).min(1).max(20) }),
  add_subtasks: z.object({
    taskId: objectId,
    taskTitle: z.string().trim().max(200),
    subtasks: z.array(z.string().trim().min(1).max(200)).min(1).max(20),
  }),
  create_note: z.object({
    title: z.string().trim().min(1).max(200),
    content: z.string().trim().min(1).max(50_000),
  }),
  create_document: z.object({
    title: z.string().trim().min(1).max(200),
    contentHtml: z.string().trim().min(1).max(500_000),
  }),
};

export function toProposalTasks(tasks = []) {
  return tasks.map((task) => ({
    title: task.title,
    description: task.description ?? '',
    priority: task.priority ?? 'medium',
    dueDate: task.dueDate ?? null,
    subtasks: (task.subtasks ?? []).map((title) => ({ title })),
    ...(task.sourceNoteTitle ? { sourceNoteTitle: task.sourceNoteTitle } : {}),
  }));
}
