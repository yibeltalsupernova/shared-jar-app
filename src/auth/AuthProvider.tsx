import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase, type AuthSession } from '../lib/supabase';
type AuthContextValue = { session: AuthSession | null; loading: boolean; configured: boolean };
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let bootstrapped = false;
    const unsubscribe = supabase.onAuthStateChange((next) => {
      if (!active) return;
      setSession(next);
      if (bootstrapped) setLoading(false);
    });

    const validate = async () => {
      try {
        const verified = await supabase.verifySession();
        if (active) setSession(verified);
      } catch {
        // A temporary network/Auth outage is not proof that the account was
        // deleted. Keep the cached session while API requests remain guarded
        // by live verification; retry when focus/interval runs again.
        if (active) setSession(supabase.getSession());
      } finally {
        if (active) {
          bootstrapped = true;
          setLoading(false);
        }
      }
    };
    void validate();

    const onFocus = () => { void validate(); };
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(() => { void validate(); }, 60_000);

    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, []);

  const value = useMemo(() => ({ session, loading, configured: supabase.isConfigured() }), [session, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
