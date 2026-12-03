import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi, AuthUser } from '../api/auth';
import { setAccessToken, setOnUnauthorized } from '../api/client';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  can: (pageKey: string, action?: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const me = await authApi.me();
      setUser(me);
    } catch {
      setUser(null);
      setAccessToken(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => {
      setUser(null);
      setAccessToken(null);
    });
    void refreshSession();
    return () => setOnUnauthorized(null);
  }, [refreshSession]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authApi.login(email, password);
    if (res?.user) {
      setUser(res.user);
    } else {
      const me = await authApi.me();
      setUser(me);
    }
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
  }, []);

  const can = useCallback(
    (pageKey: string, action = 'view'): boolean => {
      if (!user) return false;
      if (user.roleCode === 'SUPER_ADMIN') return true;
      const pagePerms = user.permissions?.[pageKey];
      if (pagePerms && typeof pagePerms[action] === 'boolean') {
        return pagePerms[action];
      }
      if (action === 'view' && user.pageAccess && typeof user.pageAccess[pageKey] === 'boolean') {
        return user.pageAccess[pageKey];
      }
      if (Array.isArray(user.effectivePermissions)) {
        return user.effectivePermissions.includes(`${pageKey}:${action}`);
      }
      return false;
    },
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      login,
      logout,
      refreshSession,
      can,
    }),
    [user, isLoading, login, logout, refreshSession, can],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
