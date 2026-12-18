import mongoose from 'mongoose';

const habitSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
  },
  { timestamps: true },
);

habitSchema.index({ userId: 1, createdAt: 1 });
// Case-insensitive uniqueness per user; the service pre-checks and this index closes the race.
habitSchema.index(
  { userId: 1, name: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } },
);

export const Habit = mongoose.model('Habit', habitSchema);
