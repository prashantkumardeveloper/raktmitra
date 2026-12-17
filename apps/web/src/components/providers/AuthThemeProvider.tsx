'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { UserRole } from '@raktmitra/shared';
import { apiFetch } from '@/lib/api';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

interface AuthThemeContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  setSession: (token: string, user: AuthUser) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthThemeContext = createContext<AuthThemeContextValue | null>(null);

const TOKEN_STORAGE_KEY = 'raktmitra_jwt_token';
const USER_STORAGE_KEY = 'raktmitra_user';
const THEME_STORAGE_KEY = 'raktmitra_theme';

export function AuthThemeProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [darkMode, setDarkMode] = useState(false);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  }, []);

  const setSession = useCallback((nextToken: string, nextUser: AuthUser) => {
    setToken(nextToken);
    setUser(nextUser);
    if (typeof window !== 'undefined') {
      localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const activeToken =
      token ?? (typeof window !== 'undefined' ? localStorage.getItem(TOKEN_STORAGE_KEY) : null);
    if (!activeToken) return;
    try {
      const data = await apiFetch<{ user: AuthUser }>('/auth/me', { token: activeToken });
      setUser(data.user);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
    } catch {
      logout();
    }
  }, [token, logout]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if (savedTheme === 'dark') {
      setDarkMode(true);
      document.documentElement.classList.add('dark');
    }

    const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    const savedUserRaw = localStorage.getItem(USER_STORAGE_KEY);
    if (savedToken && savedUserRaw) {
      try {
        setToken(savedToken);
        setUser(JSON.parse(savedUserRaw) as AuthUser);
      } catch {
        logout();
      }
    }
    setLoading(false);
  }, [logout]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next);
        localStorage.setItem(THEME_STORAGE_KEY, next ? 'dark' : 'light');
      }
      return next;
    });
  }, []);

  return (
    <AuthThemeContext.Provider
      value={{
        user,
        token,
        loading,
        darkMode,
        toggleDarkMode,
        setSession,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthThemeContext.Provider>
  );
}

export function useAuthTheme(): AuthThemeContextValue {
  const ctx = useContext(AuthThemeContext);
  if (!ctx) {
    throw new Error('useAuthTheme must be used inside AuthThemeProvider');
  }
  return ctx;
}
