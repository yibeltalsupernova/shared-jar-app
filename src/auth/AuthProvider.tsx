import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase, type AuthSession } from '../lib/supabase';
type AuthContextValue = { session: AuthSession | null; loading: boolean; configured: boolean };
const AuthContext = createContext<AuthContextValue | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => supabase.getSession());
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const unsubscribe = supabase.onAuthStateChange((next) => { setSession(next); setLoading(false); });
    return unsubscribe;
  }, []);
  const value = useMemo(() => ({ session, loading, configured: supabase.isConfigured() }), [session, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
