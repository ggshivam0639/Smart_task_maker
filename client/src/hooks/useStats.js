import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { endOfDay, startOfDay } from 'date-fns';
import { api } from '../lib/api.js';
import { toQueryString } from '../lib/tasks.js';

/**
 * Counters and completion trend. The browser owns the day window and its timezone,
 * so the server never has to guess what "today" means for this user.
 */
export function useStats(days = 7) {
  // Stable for the whole day, so the query key does not change on every render.
  const today = new Date().toDateString();

  return useQuery({
    queryKey: ['stats', today, days],
    queryFn: () => {
      const now = new Date();
      const params = {
        from: startOfDay(now).toISOString(),
        to: endOfDay(now).toISOString(),
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        days,
      };
      return api.get(`/stats/summary?${toQueryString(params)}`);
    },
    staleTime: 60_000,
  });
}
