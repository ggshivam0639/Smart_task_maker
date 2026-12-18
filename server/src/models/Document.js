import mongoose from 'mongoose';

const documentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, trim: true, maxlength: 200, default: '' },
    // TipTap HTML, stored as-is so round-trips are lossless.
    contentHtml: { type: String, maxlength: 500_000, default: '' },
    // Plain text derived on the server for search and excerpts; never trusted from the client.
    contentText: { type: String, maxlength: 500_000, default: '' },
    folderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Folder', default: null },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

documentSchema.index({ userId: 1, archivedAt: 1, updatedAt: -1 });
documentSchema.index({ userId: 1, folderId: 1 });

export const DocumentModel = mongoose.model('Document', documentSchema);
