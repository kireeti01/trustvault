import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setCsrfToken } from '../services/api';
import { User } from '../types';

interface AuthContextValue {
  user: User | null;
  sessionExpiresAt: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (fullName: string, email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.get<{
        user: User;
        session?: { expiresAt: string };
        csrfToken: string;
      }>('/auth/me');
      setUser(res.data.user);
      setSessionExpiresAt(res.data.session?.expiresAt ?? null);
      setCsrfToken(res.data.csrfToken);
    } catch {
      setUser(null);
      setSessionExpiresAt(null);
      setCsrfToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const res = await api.post<{ user: User; csrfToken: string }>('/auth/login', {
      email,
      password,
    });
    setUser(res.data.user);
    setCsrfToken(res.data.csrfToken);
    return res.data.user;
  }, []);

  const register = useCallback(
    async (fullName: string, email: string, password: string): Promise<User> => {
      const res = await api.post<{ user: User; csrfToken: string }>('/auth/register', {
        fullName,
        email,
        password,
      });
      setUser(res.data.user);
      setCsrfToken(res.data.csrfToken);
      return res.data.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null);
      setSessionExpiresAt(null);
      setCsrfToken(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        sessionExpiresAt,
        loading,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
