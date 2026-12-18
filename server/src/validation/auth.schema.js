import { z } from 'zod';
import { isValidTimeZone } from '../utils/dates.js';
import { AVATAR_IDS } from '../services/avatars.js';

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address'));
// bcrypt silently truncates beyond 72 bytes, so the limit is enforced rather than ignored.
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters');

const avatar = z.enum(AVATAR_IDS).nullable();

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email,
  password,
  // Captured from the browser so dates can be rendered in the user's zone later.
  timezone: z.string().trim().min(1).max(64).refine(isValidTimeZone, 'Enter a valid IANA timezone').optional(),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required').max(72),
});

export const profileSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80).optional(),
    avatar: avatar.optional(),
    timezone: z.string().trim().min(1).max(64).refine(isValidTimeZone, 'Enter a valid IANA timezone').optional(),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(72),
    newPassword: password,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from the current one',
    path: ['newPassword'],
  });
