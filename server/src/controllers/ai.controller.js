import * as aiService from '../services/ai.service.js';

export async function chat(req, res) {
  const result = await aiService.chat(req.user, req.body);
  res.json({ data: result });
}

export function status(req, res) {
  res.json({ data: { status: aiService.getProviderStatus() } });
}

export async function listConversations(req, res) {
  const conversations = await aiService.listConversations(req.user.id);
  res.json({ data: { conversations } });
}

export async function getConversation(req, res) {
  const conversation = await aiService.getConversation(req.user.id, req.params.id);
  res.json({ data: { conversation } });
}

export async function deleteConversation(req, res) {
  await aiService.deleteConversation(req.user.id, req.params.id);
  res.status(204).end();
}

export async function applyProposal(req, res) {
  const conversation = await aiService.markProposalApplied(
    req.user.id,
    req.params.id,
    req.params.proposalId,
  );
  res.json({ data: { conversation } });
}
