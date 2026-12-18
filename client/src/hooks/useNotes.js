import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { keepPreviousData } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { toQueryString } from '../lib/tasks.js';

export function useNotes(filters = {}) {
  return useQuery({
    queryKey: ['notes', filters],
    queryFn: () => api.get(`/notes?${toQueryString(filters)}`),
    select: (data) => data.notes,
    placeholderData: keepPreviousData,
  });
}

export function useNoteTags() {
  return useQuery({
    queryKey: ['notes', 'tags'],
    queryFn: () => api.get('/notes/tags'),
    select: (data) => data.tags,
  });
}

export function useFolders() {
  return useQuery({
    queryKey: ['folders'],
    queryFn: () => api.get('/folders'),
    select: (data) => data.folders,
  });
}

const toastError = (error) => toast.error(error.message);

export function useNoteActions() {
  const queryClient = useQueryClient();
  // Also refreshes the tag list, which shares the ['notes', ...] prefix.
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['notes'] });

  return {
    create: useMutation({
      mutationFn: (values) => api.post('/notes', values),
      onSuccess: invalidate,
      onError: toastError,
    }),
    // Autosave reports its own state inline, so this one stays quiet.
    update: useMutation({
      mutationFn: ({ id, ...values }) => api.patch(`/notes/${id}`, values),
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: (id) => api.delete(`/notes/${id}`),
      onSuccess: () => {
        invalidate();
        toast.success('Note deleted');
      },
      onError: toastError,
    }),
    setArchived: useMutation({
      mutationFn: ({ id, archived }) => api.patch(`/notes/${id}/archive`, { archived }),
      onSuccess: (_, { archived }) => {
        invalidate();
        toast.success(archived ? 'Note archived' : 'Note restored');
      },
      onError: toastError,
    }),
  };
}

export function useFolderActions() {
  const queryClient = useQueryClient();
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['folders'] });
    queryClient.invalidateQueries({ queryKey: ['notes'] });
    queryClient.invalidateQueries({ queryKey: ['documents'] });
  };

  return {
    create: useMutation({
      mutationFn: (name) => api.post('/folders', { name }),
      onSuccess: () => {
        invalidate();
        toast.success('Folder created');
      },
      onError: toastError,
    }),
    remove: useMutation({
      mutationFn: (id) => api.delete(`/folders/${id}`),
      onSuccess: () => {
        invalidate();
        toast.success('Folder deleted, items kept');
      },
      onError: toastError,
    }),
  };
}
