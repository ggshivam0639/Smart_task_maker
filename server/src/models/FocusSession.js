import mongoose from 'mongoose';

// Completed focus-timer sessions. The browser owns the countdown; the server stores
// only finished sessions so reports never contain unverified partial time.
const focusSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    minutes: { type: Number, required: true, min: 1, max: 180 },
    endedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true },
);

focusSessionSchema.index({ userId: 1, endedAt: -1 });

export const FocusSession = mongoose.model('FocusSession', focusSessionSchema);
