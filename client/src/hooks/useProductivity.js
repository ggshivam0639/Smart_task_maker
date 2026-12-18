import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { toQueryString } from '../lib/tasks.js';

export function useHabits({ from, to } = {}) {
  return useQuery({
    queryKey: ['habits', from, to],
    queryFn: () => api.get(`/habits?${toQueryString({ from, to })}`),
    select: (data) => data.habits,
  });
}

export function useHabitActions() {
  const queryClient = useQueryClient();
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['habits'] });
    queryClient.invalidateQueries({ queryKey: ['report'] });
  };
  const onError = (error) => toast.error(error.message);

  return {
    create: useMutation({
      mutationFn: (name) => api.post('/habits', { name }),
      onSuccess: () => {
        invalidate();
        toast.success('Habit added');
      },
      onError,
    }),
    setCheckin: useMutation({
      mutationFn: ({ id, date, done }) => api.patch(`/habits/${id}/checkins`, { date, done }),
      onSuccess: invalidate,
      onError,
    }),
    remove: useMutation({
      mutationFn: (id) => api.delete(`/habits/${id}`),
      onSuccess: () => {
        invalidate();
        toast.success('Habit deleted');
      },
      onError,
    }),
  };
}

export function useLogFocusSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (minutes) => api.post('/focus/sessions', { minutes }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['report'] });
      toast.success('Focus session logged');
    },
    onError: (error) => toast.error(error.message),
  });
}

export function useWeeklyReport(from, to) {
  return useQuery({
    queryKey: ['report', from, to],
    enabled: Boolean(from && to),
    queryFn: () =>
      api.get(
        `/stats/report?${toQueryString({
          from,
          to,
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        })}`,
      ),
    placeholderData: keepPreviousData,
  });
}
