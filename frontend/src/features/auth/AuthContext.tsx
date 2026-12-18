import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, refreshSession, setAccessToken, setSessionListener } from '../../lib/api';
import type { AuthResponse, PublicUser } from '../../lib/types';

type Status = 'loading' | 'authenticated' | 'guest';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  ageGroup: 'under_18' | 'adult';
  guardianEmail?: string;
}

interface AuthValue {
  status: Status;
  user: PublicUser | null;
  login: (email: string, password: string) => Promise<PublicUser>;
  register: (input: RegisterInput) => Promise<PublicUser>;
  logout: () => Promise<void>;
  /** Replace the cached user after a profile/preferences update. */
  setUser: (user: PublicUser) => void;
  reloadUser: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUserState] = useState<PublicUser | null>(null);

  const applySession = useCallback((session: { accessToken: string; user: unknown } | null) => {
    if (session) {
      setAccessToken(session.accessToken);
      setUserState(session.user as PublicUser);
      setStatus('authenticated');
    } else {
      setAccessToken(null);
      setUserState(null);
      setStatus('guest');
    }
  }, []);

  // Restore the session from the refresh cookie on first load.
  useEffect(() => {
    setSessionListener(applySession);
    refreshSession().then((ok) => {
      if (!ok) applySession(null);
    });
    return () => setSessionListener(null);
  }, [applySession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const { data } = await api.post<AuthResponse>('/auth/login', { email, password });
      applySession(data);
      return data.user;
    },
    [applySession],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const { data } = await api.post<AuthResponse>('/auth/register', input);
      applySession(data);
      return data.user;
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      applySession(null);
    }
  }, [applySession]);

  const reloadUser = useCallback(async () => {
    const { data } = await api.get<PublicUser>('/auth/me');
    setUserState(data);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ status, user, login, register, logout, setUser: setUserState, reloadUser }),
    [status, user, login, register, logout, reloadUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
