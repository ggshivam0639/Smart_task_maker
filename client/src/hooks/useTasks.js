import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { keepPreviousData } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { toQueryString } from '../lib/tasks.js';

export function useTasks(params = {}) {
  return useQuery({
    queryKey: ['tasks', params],
    queryFn: () => api.get(`/tasks?${toQueryString(params)}`),
    select: (data) => data.tasks,
    placeholderData: keepPreviousData,
  });
}

export function useTaskActions() {
  const queryClient = useQueryClient();
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['stats'] });
    queryClient.invalidateQueries({ queryKey: ['report'] });
  };

  const onError = (error) => toast.error(error.message);

  return {
    create: useMutation({
      mutationFn: (values) => api.post('/tasks', values),
      onSuccess: () => {
        invalidate();
        toast.success('Task created');
      },
      onError,
    }),
    update: useMutation({
      mutationFn: ({ id, ...values }) => api.patch(`/tasks/${id}`, values),
      onSuccess: () => {
        invalidate();
        toast.success('Task updated');
      },
      onError,
    }),
    remove: useMutation({
      mutationFn: (id) => api.delete(`/tasks/${id}`),
      onSuccess: () => {
        invalidate();
        toast.success('Task deleted');
      },
      onError,
    }),
    setStatus: useMutation({
      mutationFn: ({ id, status }) => api.patch(`/tasks/${id}/status`, { status }),
      onSuccess: ({ spawned }, { status }) => {
        invalidate();
        if (status === 'completed') {
          toast.success(spawned ? 'Task completed, next occurrence scheduled' : 'Task completed');
        } else {
          toast.success('Task reopened');
        }
      },
      onError,
    }),
    archive: useMutation({
      mutationFn: ({ id, archived }) => api.patch(`/tasks/${id}/archive`, { archived }),
      onSuccess: (_, { archived }) => {
        invalidate();
        toast.success(archived ? 'Task archived' : 'Task restored');
      },
      onError,
    }),
    addSubtask: useMutation({
      mutationFn: ({ id, title }) => api.post(`/tasks/${id}/subtasks`, { title }),
      onSuccess: invalidate,
      onError,
    }),
    updateSubtask: useMutation({
      mutationFn: ({ id, subtaskId, ...values }) =>
        api.patch(`/tasks/${id}/subtasks/${subtaskId}`, values),
      onSuccess: invalidate,
      onError,
    }),
    removeSubtask: useMutation({
      mutationFn: ({ id, subtaskId }) => api.delete(`/tasks/${id}/subtasks/${subtaskId}`),
      onSuccess: invalidate,
      onError,
    }),
  };
}
