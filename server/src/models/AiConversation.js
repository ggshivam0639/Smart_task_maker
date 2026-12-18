import mongoose from 'mongoose';

export const AI_MODES = ['ask', 'write', 'plan', 'workspace'];

export const PROPOSAL_TYPES = ['create_tasks', 'add_subtasks', 'create_note', 'create_document'];

const proposalSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    type: { type: String, enum: PROPOSAL_TYPES, required: true },
    label: { type: String, default: '' },
    data: { type: mongoose.Schema.Types.Mixed, required: true },
    appliedAt: { type: Date, default: null },
  },
  { _id: false },
);

const messageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    mode: { type: String, enum: AI_MODES },
    action: { type: String },
    // Markdown shown in the thread; also the text sent back as history.
    content: { type: String, default: '' },
    // Structured payload for rich cards (note draft, schedule blocks, search matches...).
    result: { type: mongoose.Schema.Types.Mixed, default: null },
    proposals: { type: [proposalSchema], default: [] },
    provider: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const usageSchema = new mongoose.Schema(
  {
    promptTokens: { type: Number, default: 0 },
    completionTokens: { type: Number, default: 0 },
    totalTokens: { type: Number, default: 0 },
  },
  { _id: false },
);

const aiConversationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, trim: true, maxlength: 120, default: 'New conversation' },
    mode: { type: String, enum: AI_MODES, default: 'ask' },
    messages: { type: [messageSchema], default: [] },
    usage: { type: usageSchema, default: () => ({}) },
  },
  { timestamps: true },
);

aiConversationSchema.index({ userId: 1, updatedAt: -1 });

export const AiConversation = mongoose.model('AiConversation', aiConversationSchema);
