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
      // The first cached session must not unlock protected routes until the
      // server-side Auth verification below has completed.
      if (bootstrapped) setLoading(false);
    });

    const validate = async () => {
      const verified = await supabase.verifySession();
      if (active) {
        setSession(verified);
        bootstrapped = true;
        setLoading(false);
      }
    };
    void validate();

    // Re-check on focus and periodically so an account deleted elsewhere is
    // removed from this browser session promptly, not only after token expiry.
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
