import { z } from 'zod';
import { PRIORITIES, RECURRENCE_FREQUENCIES, STATUSES } from '../models/Task.js';
import { objectId } from './common.js';

export { objectId };

export const taskParams = z.object({ id: objectId });
export const subtaskParams = z.object({ id: objectId, subtaskId: objectId });

const dateString = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid date')
  .transform((value) => new Date(value));

const recurrence = z
  .object({
    freq: z.enum(RECURRENCE_FREQUENCIES).default('none'),
    interval: z.coerce.number().int().min(1).max(30).default(1),
    until: dateString.nullable().optional(),
  })
  .nullable()
  .optional();

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().trim().max(5000).optional(),
  priority: z.enum(PRIORITIES).optional(),
  status: z.enum(STATUSES).optional(),
  dueDate: dateString.nullable().optional(),
  hasDueTime: z.boolean().optional(),
  subtasks: z
    .array(z.object({ title: z.string().trim().min(1).max(200) }))
    .max(50)
    .optional(),
  recurrence,
});

// Status changes go through PATCH /tasks/:id/status so completedAt and recurrence stay in sync.
export const updateTaskSchema = createTaskSchema
  .omit({ status: true })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: 'No changes provided' });

export const statusSchema = z.object({ status: z.enum(STATUSES) });

export const archiveSchema = z.object({ archived: z.boolean() });

export const subtaskSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
});

export const updateSubtaskSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    done: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No changes provided' });

const boolString = z.enum(['true', 'false']).transform((value) => value === 'true');

const csvEnum = (values, label) =>
  z
    .string()
    .transform((value) => value.split(',').map((entry) => entry.trim()).filter(Boolean))
    .pipe(z.array(z.enum(values)).min(1, `Choose at least one ${label}`));

export const listTasksQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: csvEnum(STATUSES, 'status').optional(),
  priority: csvEnum(PRIORITIES, 'priority').optional(),
  dueFrom: dateString.optional(),
  dueTo: dateString.optional(),
  archived: boolString.optional(),
  sort: z.enum(['dueDate', 'createdAt', 'updatedAt', 'priority', 'title']).optional(),
  dir: z.enum(['asc', 'desc']).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
