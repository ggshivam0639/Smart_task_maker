import { z } from 'zod';

const dateString = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid date')
  .transform((value) => new Date(value));

// Local calendar date (YYYY-MM-DD) as the browser sees it.
const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, 'Invalid date');

export const summaryQuery = z.object({
  from: dateString.optional(),
  to: dateString.optional(),
  tz: z.string().trim().max(64).optional(),
  days: z.coerce.number().int().min(1).max(30).optional(),
});

export const reportQuery = z
  .object({
    from: dateOnly,
    to: dateOnly,
    tz: z.string().trim().max(64).optional(),
  })
  .refine((data) => data.from <= data.to, {
    message: 'from must be on or before to',
    path: ['to'],
  })
  .refine(
    (data) =>
      (Date.parse(`${data.to}T00:00:00.000Z`) - Date.parse(`${data.from}T00:00:00.000Z`)) / 86_400_000 <= 31,
    { message: 'Date range cannot exceed 32 days', path: ['to'] },
  );
