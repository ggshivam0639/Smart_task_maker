import { createContext, useContext } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';

const AuthContext = createContext(null);

const ME_KEY = ['auth', 'me'];

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();

  const { data, isPending, error, isError } = useQuery({
    queryKey: ME_KEY,
    queryFn: async () => {
      try {
        return (await api.get('/auth/me')).user;
      } catch (err) {
        // No session is a normal state, not a failure.
        if (err.status === 401) return null;
        throw err;
      }
    },
    staleTime: 5 * 60_000,
    retry: false,
  });

  const setUser = (user) => queryClient.setQueryData(ME_KEY, user);

  const login = useMutation({
    mutationFn: (credentials) => api.post('/auth/login', credentials),
    onSuccess: ({ user }) => setUser(user),
  });

  const register = useMutation({
    mutationFn: (values) => api.post('/auth/register', values),
    onSuccess: ({ user }) => setUser(user),
  });

  const logout = useMutation({
    mutationFn: () => api.post('/auth/logout'),
    onSuccess: () => {
      setUser(null);
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth' });
    },
  });

  return (
    <AuthContext.Provider
      value={{
        user: data ?? null,
        isLoading: isPending,
        error: isError ? error : null,
        login,
        register,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
