import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/aiRateLimit.js';
import { validate } from '../middleware/validate.js';
import { chatSchema, conversationParams, proposalParams } from '../validation/ai.schema.js';
import * as ai from '../controllers/ai.controller.js';

export const aiRouter = Router();

aiRouter.use(requireAuth);

aiRouter.get('/status', ai.status);
// The limiter is per user, so it runs after requireAuth.
aiRouter.post('/chat', aiLimiter, validate({ body: chatSchema }), ai.chat);
aiRouter.get('/conversations', ai.listConversations);
aiRouter.get('/conversations/:id', validate({ params: conversationParams }), ai.getConversation);
aiRouter.delete('/conversations/:id', validate({ params: conversationParams }), ai.deleteConversation);
aiRouter.post(
  '/conversations/:id/proposals/:proposalId/apply',
  validate({ params: proposalParams }),
  ai.applyProposal,
);
