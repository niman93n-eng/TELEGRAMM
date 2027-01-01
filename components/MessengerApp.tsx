'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import type { TokenOut, UserOut } from '@/lib/types';
import { AuthView } from './AuthView';
import { ChatWorkspace } from './ChatWorkspace';

const TOKEN_STORAGE_KEY = 'peyk_access_token';
const USER_STORAGE_KEY = 'peyk_user';

export function MessengerApp() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserOut | null>(null);
  const [hydrating, setHydrating] = useState(true);

  const clearSession = useCallback(() => {
    setToken(null);
    setUser(null);
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      let storedToken: string | null = null;
      let storedUser: UserOut | null = null;

      try {
        storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
        const rawUser = localStorage.getItem(USER_STORAGE_KEY);
        if (rawUser) storedUser = JSON.parse(rawUser) as UserOut;
      } catch {
        storedToken = null;
        storedUser = null;
      }

      if (!storedToken) {
        if (!cancelled) setHydrating(false);
        return;
      }

      if (storedUser && !cancelled) {
        setToken(storedToken);
        setUser(storedUser);
      }

      try {
        const freshUser = await api.getMe(storedToken);
        if (cancelled) return;
        setToken(storedToken);
        setUser(freshUser);
        try {
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(freshUser));
        } catch {
          // ignore
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          clearSession();
        }
      } finally {
        if (!cancelled) setHydrating(false);
      }
    }

    queueMicrotask(() => {
      void hydrate();
    });

    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  function handleAuthenticated(result: TokenOut) {
    setToken(result.access_token);
    setUser(result.user);
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, result.access_token);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(result.user));
    } catch {
      // ignore
    }
  }

  if (hydrating && !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--canvas)] text-[var(--ink-muted)]">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
        <p className="text-sm">در حال آماده‌سازی پیک...</p>
      </div>
    );
  }

  return (
    <AnimatePresence mode="wait">
      {token && user ? (
        <motion.div
          key="workspace"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="h-dvh w-full"
        >
          <ChatWorkspace
            token={token}
            currentUser={user}
            onLogout={clearSession}
          />
        </motion.div>
      ) : (
        <motion.div
          key="auth"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="min-h-screen w-full"
        >
          <AuthView onAuthenticated={handleAuthenticated} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
