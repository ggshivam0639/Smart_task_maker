import { z } from 'zod';
import { objectId } from './common.js';

// Local calendar date as the browser sees it; never shifted by server timezone.
const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, 'Invalid date');

export const habitParams = z.object({ id: objectId });

export const createHabitSchema = z
  .object({ name: z.string().trim().min(1, 'Name is required').max(80) })
  .strict();

export const setCheckinSchema = z.object({ date: dateOnly, done: z.boolean() }).strict();

export const listHabitsQuery = z
  .object({ from: dateOnly.optional(), to: dateOnly.optional() })
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    message: 'from must be on or before to',
    path: ['to'],
  });

export const logFocusSchema = z
  .object({ minutes: z.number().int().min(1).max(180) })
  .strict();
