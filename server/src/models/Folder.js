import mongoose from 'mongoose';

const folderSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
  },
  { timestamps: true },
);

// One folder name per user, case-insensitive. The service pre-checks for a clear error
// and the unique collation index closes the race between two concurrent requests.
folderSchema.index(
  { userId: 1, name: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } },
);

export const Folder = mongoose.model('Folder', folderSchema);
