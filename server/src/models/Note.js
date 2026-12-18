import mongoose from 'mongoose';

const noteSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, trim: true, maxlength: 200, default: '' },
    content: { type: String, maxlength: 100_000, default: '' },
    folderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Folder', default: null },
    // Lowercase, de-duplicated; normalised at the validation boundary.
    tags: { type: [String], default: [] },
    pinned: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

noteSchema.index({ userId: 1, archivedAt: 1, updatedAt: -1 });
noteSchema.index({ userId: 1, folderId: 1 });

export const Note = mongoose.model('Note', noteSchema);
