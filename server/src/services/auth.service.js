import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

// 10 rounds is OWASP's floor and ~4x faster than 12 in bcryptjs, which is pure JS.
const SALT_ROUNDS = 10;
const DUPLICATE_MESSAGE = 'An account with this email already exists';

export function signToken(userId) {
  return jwt.sign({ sub: userId.toString() }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
}

export async function registerUser({ name, email, password, timezone }) {
  if (await User.exists({ email })) throw ApiError.conflict(DUPLICATE_MESSAGE);

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  try {
    return await User.create({ name, email, passwordHash, timezone });
  } catch (err) {
    // The pre-check can lose a race with a concurrent registration.
    if (err.code === 11000) throw ApiError.conflict(DUPLICATE_MESSAGE);
    throw err;
  }
}

export async function authenticate({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const valid = user && (await bcrypt.compare(password, user.passwordHash));

  // Same message for unknown email and wrong password so accounts cannot be enumerated.
  if (!valid) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');

  return user;
}

export async function updateProfile(userId, updates) {
  const user = await User.findByIdAndUpdate(userId, updates, {
    new: true,
    runValidators: true,
  });
  if (!user) throw ApiError.unauthorized();
  return user;
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw ApiError.unauthorized();

  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw ApiError.badRequest('Current password is incorrect', {
      currentPassword: ['Current password is incorrect'],
    });
  }

  user.passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await user.save();
  return user;
}
