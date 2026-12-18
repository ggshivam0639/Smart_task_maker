import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api.js';

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => api.get('/health'),
    staleTime: 0,
    refetchInterval: 60_000,
    // The dev server and API start together; a couple of retries avoids a
    // misleading "API offline" badge on a cold start.
    retry: 2,
    retryDelay: 1500,
  });
}
