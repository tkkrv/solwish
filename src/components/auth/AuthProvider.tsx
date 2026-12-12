'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getBrowserSupabase } from '@/lib/client/supabase';

interface AuthState {
  /** Сессия проверена (до этого не знаем, вошёл ли пользователь). */
  ready: boolean;
  /** Вход по почте настроен на сервере (есть ключи Supabase). */
  enabled: boolean;
  userId: string | null;
  email: string | null;
  signOut: () => Promise<void>;
  /** fetch с токеном вошедшего пользователя. */
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthState>({
  ready: false,
  enabled: false,
  userId: null,
  email: null,
  signOut: async () => {},
  authFetch: (input, init) => fetch(input, init),
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = getBrowserSupabase();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setReady(true);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [supabase]);

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
  }, [supabase]);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      // Берём свежий токен (supabase-js сам обновляет просроченный).
      const token = (await supabase?.auth.getSession())?.data.session?.access_token;
      const headers = new Headers(init.headers);
      if (token) headers.set('Authorization', `Bearer ${token}`);
      return fetch(input, { ...init, headers });
    },
    [supabase]
  );

  const value = useMemo<AuthState>(
    () => ({
      ready,
      enabled: Boolean(supabase),
      userId: session?.user.id ?? null,
      email: session?.user.email ?? null,
      signOut,
      authFetch,
    }),
    [ready, supabase, session, signOut, authFetch]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
