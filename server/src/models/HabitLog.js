import mongoose from 'mongoose';

// One row per habit per local calendar date (YYYY-MM-DD chosen by the client), so
// daily check-ins stay queryable for ranges without growing a single document forever.
const habitLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    habitId: { type: mongoose.Schema.Types.ObjectId, ref: 'Habit', required: true },
    date: { type: String, required: true },
  },
  { timestamps: true },
);

habitLogSchema.index({ habitId: 1, date: 1 }, { unique: true });
habitLogSchema.index({ userId: 1, date: 1 });

export const HabitLog = mongoose.model('HabitLog', habitLogSchema);
