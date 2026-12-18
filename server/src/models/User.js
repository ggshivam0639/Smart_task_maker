import mongoose from 'mongoose';
import { AVATAR_IDS } from '../services/avatars.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // select: false means a hash can only leave the database when asked for explicitly.
    passwordHash: { type: String, required: true, select: false },
    // A gallery id, or null for the default initials avatar. No image data is stored here.
    avatar: { type: String, enum: AVATAR_IDS, default: null },
    timezone: { type: String, default: 'UTC', trim: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  },
);

export const User = mongoose.model('User', userSchema);
