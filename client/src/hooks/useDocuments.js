import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { toQueryString } from '../lib/tasks.js';

export function useDocuments(filters = {}) {
  return useQuery({
    queryKey: ['documents', filters],
    queryFn: () => api.get(`/documents?${toQueryString(filters)}`),
    select: (data) => data.documents,
    placeholderData: keepPreviousData,
  });
}

const toastError = (error) => toast.error(error.message);

export function useDocumentActions() {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['documents'] });

  return {
    create: useMutation({
      mutationFn: (values) => api.post('/documents', values),
      onSuccess: invalidate,
      onError: toastError,
    }),
    // Autosave reports its own state inline, so this one stays quiet.
    update: useMutation({
      mutationFn: ({ id, ...values }) => api.patch(`/documents/${id}`, values),
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: (id) => api.delete(`/documents/${id}`),
      onSuccess: () => {
        invalidate();
        toast.success('Document deleted');
      },
      onError: toastError,
    }),
    setArchived: useMutation({
      mutationFn: ({ id, archived }) => api.patch(`/documents/${id}/archive`, { archived }),
      onSuccess: (_, { archived }) => {
        invalidate();
        toast.success(archived ? 'Document archived' : 'Document restored');
      },
      onError: toastError,
    }),
  };
}
