import { z } from 'zod';
import { PRIORITIES } from '../lib/tasks.js';

const optionalDate = z
  .union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date')])
  .optional();
const optionalTime = z
  .union([z.literal(''), z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time')])
  .optional();

export const taskFormSchema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(200),
    description: z.string().trim().max(5000).optional(),
    priority: z.enum(PRIORITIES),
    dueDate: optionalDate,
    hasDueTime: z.boolean().optional(),
    dueTime: optionalTime,
    recurrenceFreq: z.enum(['none', 'daily', 'weekly', 'monthly']),
    recurrenceInterval: z.coerce.number().int().min(1, 'At least 1').max(30, 'At most 30'),
  })
  .superRefine((values, ctx) => {
    if (values.dueDate && values.hasDueTime && !values.dueTime) {
      ctx.addIssue({
        code: 'custom',
        path: ['dueTime'],
        message: 'Pick a time or turn off Add time',
      });
    }
  });
