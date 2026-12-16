import { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);

  const [isRecoveryMode, setIsRecoveryMode] = useState<boolean>(() => {
    try {
      return (
        window.location.hash.includes('type=recovery') ||
        window.location.search.includes('type=recovery') ||
        window.location.search.includes('recovery=1')
      );
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
      }
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const clearRecoveryMode = useCallback(() => {
    setIsRecoveryMode(false);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('recovery');
      url.searchParams.delete('type');
      const nextUrl = `${url.pathname}${url.search}`;
      window.history.replaceState(null, '', nextUrl);
    } catch {}
  }, []);

  return { user, setUser, isRecoveryMode, clearRecoveryMode };
}
