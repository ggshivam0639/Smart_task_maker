import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { applyProposal, proposalDoneMessage } from '../lib/ai.js';

const LIST_KEY = ['ai', 'conversations'];
const conversationKey = (id) => ['ai', 'conversations', id];

export function useConversations() {
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: () => api.get('/ai/conversations'),
    select: (data) => data.conversations,
  });
}

export function useConversation(id) {
  return useQuery({
    queryKey: conversationKey(id),
    queryFn: () => api.get(`/ai/conversations/${id}`),
    select: (data) => data.conversation,
    enabled: Boolean(id),
  });
}

/** Own notes and open tasks, loaded only while a context picker needs them. */
export function usePickerNotes(enabled) {
  return useQuery({
    queryKey: ['notes', 'ai-picker'],
    queryFn: () => api.get('/notes?limit=30'),
    select: (data) => data.notes,
    enabled,
  });
}

export function usePickerTasks(enabled) {
  return useQuery({
    queryKey: ['tasks', 'ai-picker'],
    queryFn: () => api.get('/tasks?status=pending,in_progress&limit=50&sort=dueDate&dir=asc'),
    select: (data) => data.tasks,
    enabled,
  });
}

/** Safe provider availability report for the Assistant header. */
export function useAiStatus() {
  return useQuery({
    queryKey: ['ai', 'status'],
    queryFn: () => api.get('/ai/status'),
    select: (data) => data.status,
    staleTime: 60_000,
  });
}

export function useAiActions() {
  const queryClient = useQueryClient();

  return {
    send: useMutation({
      mutationFn: (payload) => api.post('/ai/chat', payload),
      onSuccess: ({ conversation }) => {
        queryClient.setQueryData(conversationKey(conversation._id), { conversation });
        queryClient.invalidateQueries({ queryKey: LIST_KEY, exact: true });
      },
    }),
    remove: useMutation({
      mutationFn: (id) => api.delete(`/ai/conversations/${id}`),
      onSuccess: (_, id) => {
        queryClient.removeQueries({ queryKey: conversationKey(id) });
        queryClient.invalidateQueries({ queryKey: LIST_KEY, exact: true });
        toast.success('Conversation deleted');
      },
      onError: (error) => toast.error(error.message),
    }),
  };
}

export function useApplyProposal() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ conversationId, proposal }) => {
      await applyProposal(proposal);
      const data = await api.post(`/ai/conversations/${conversationId}/proposals/${proposal.id}/apply`);
      return data.conversation;
    },
    onSuccess: (conversation, { proposal }) => {
      queryClient.setQueryData(conversationKey(conversation._id), { conversation });
      queryClient.invalidateQueries({ queryKey: LIST_KEY, exact: true });
      // The proposal created ordinary records through the CRUD endpoints: refresh their caches.
      for (const key of [['tasks'], ['notes'], ['documents'], ['stats'], ['report']]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
      toast.success(proposalDoneMessage(proposal.type));
    },
  });
}
