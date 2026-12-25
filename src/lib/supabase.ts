type AuthUser = { id: string; email?: string; [key: string]: unknown };
export type AuthSession = { access_token: string; refresh_token: string; token_type: string; expires_in: number; expires_at: number; user: AuthUser };
type AuthResponse = { access_token?: string; refresh_token?: string; expires_in?: number; expires_at?: number; token_type?: string; user?: AuthUser; error?: string; error_description?: string; error_code?: string; code?: string; msg?: string };
const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '');
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const storageKey = 'shared-jar.auth.session';
const listeners = new Set<(session: AuthSession | null) => void>();
let currentSession: AuthSession | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
let refreshInFlight: Promise<AuthSession | null> | null = null;
let initialized = false;
class AuthRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); this.name = 'AuthRequestError'; }
}
function configured() { return Boolean(url && anonKey); }
function emit() { listeners.forEach((listener) => listener(currentSession)); }
function persist(session: AuthSession | null) {
  currentSession = session;
  if (session) localStorage.setItem(storageKey, JSON.stringify(session));
  else localStorage.removeItem(storageKey);
  scheduleRefresh(); emit();
}
function scheduleRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer);
  if (!currentSession) return;
  const delay = Math.max(1000, currentSession.expires_at * 1000 - Date.now() - 60_000);
  refreshTimer = setTimeout(() => { void refreshSession().catch(() => { /* transient network failures are retried on focus or next API use */ }); }, Math.min(delay, 2_147_000_000));
}
async function authRequest<T>(path: string, body?: Record<string, unknown>, accessToken?: string, method?: 'POST' | 'PUT'): Promise<T> {
  if (!configured()) throw new Error('Authentication is not configured. Add the public Supabase URL and anon/publishable key.');
  const response = await fetch(`${url}/auth/v1/${path}`, {
    method: method || (body === undefined ? 'GET' : 'POST'),
    headers: { apikey: anonKey!, 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => ({})) as AuthResponse;
  if (!response.ok) throw new AuthRequestError(data.msg || data.error_description || data.error || 'Authentication request failed.', response.status, data.error_code || data.code);
  return data as T;
}
type RestError = { message?: string; details?: string; code?: string };
async function dataRequest<T>(path: string, method: 'GET' | 'POST', body?: Record<string, unknown>): Promise<T> {
  initialize();
  if (!configured()) throw new Error('Household services are not configured yet.');
  const verifiedSession = await verifySession();
  if (!verifiedSession?.access_token) throw new Error('Your session is no longer valid. Please sign in again.');
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: anonKey!,
      Authorization: `Bearer ${verifiedSession.access_token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const raw = await response.text();
  let data: unknown = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  if (!response.ok) {
    const error = (data || {}) as RestError;
    throw new Error(error.message || 'The household request could not be completed. Please try again.');
  }
  return data as T;
}
function normalizeSession(data: AuthResponse): AuthSession {
  if (!data.access_token || !data.refresh_token || !data.user) throw new Error('The authentication response did not include a complete session.');
  return { access_token: data.access_token, refresh_token: data.refresh_token, token_type: data.token_type || 'bearer', expires_in: data.expires_in || 3600, expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600), user: data.user };
}
/**
 * Refresh an expiring session once even when timer, focus, and API checks race.
 * A stale refresh response must never overwrite a newer sign-in/session.
 * Only an explicitly rejected refresh token clears the local session; transient
 * network/server failures preserve it so a temporary outage does not sign users out.
 */
async function refreshSession(): Promise<AuthSession | null> {
  if (refreshInFlight) return refreshInFlight;
  const session = currentSession;
  if (!session) return null;
  refreshInFlight = (async () => {
    try {
      const data = await authRequest<AuthResponse>('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
      const next = normalizeSession(data);
      if (currentSession?.refresh_token === session.refresh_token) persist(next);
      return currentSession;
    } catch (error) {
      if (currentSession?.refresh_token === session.refresh_token) {
        if (error instanceof AuthRequestError && [400, 401, 403].includes(error.status)) persist(null);
        else throw error;
      }
      return currentSession;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}
/** Ask Supabase Auth to validate the access token against the live user record. */
async function verifySession(): Promise<AuthSession | null> {
  initialize();
  let session = currentSession;
  if (!session?.access_token) return null;
  // A suspended tab may miss the scheduled refresh. Refresh before /user
  // validation rather than treating an expired access token as a deleted user.
  if (session.expires_at * 1000 <= Date.now() + 30_000) {
    session = await refreshSession();
    if (!session?.access_token) return null;
  }
  let user: AuthUser;
  try {
    user = await authRequest<AuthUser>('user', undefined, session.access_token);
  } catch (error) {
    // A rejected/invalid access token is definitive; network failures and
    // Auth server errors are transient and must not erase a cached session.
    if (currentSession?.access_token !== session.access_token) return currentSession;
    if (error instanceof AuthRequestError && [400, 401, 403].includes(error.status)) {
      persist(null);
      return null;
    }
    throw error;
  }
  if (!user.id || (session.user.id !== 'recovery-session' && user.id !== session.user.id)) {
    if (currentSession?.access_token === session.access_token) persist(null);
    return null;
  }
  if (currentSession?.access_token !== session.access_token) return currentSession;
  const verified = { ...session, user };
  persist(verified);
  return verified;
}
function initialize(): AuthSession | null {
  if (initialized) return currentSession;
  initialized = true;
  try { const raw = localStorage.getItem(storageKey); if (raw) currentSession = JSON.parse(raw) as AuthSession; }
  catch { localStorage.removeItem(storageKey); }
  if (window.location.hash.includes('access_token=')) {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const access_token = params.get('access_token'); const refresh_token = params.get('refresh_token');
    if (access_token && refresh_token) {
      const expires_in = Number(params.get('expires_in') || 3600);
      const user = currentSession?.user || { id: 'recovery-session' };
      currentSession = { access_token, refresh_token, token_type: params.get('token_type') || 'bearer', expires_in, expires_at: Math.floor(Date.now() / 1000) + expires_in, user };
      localStorage.setItem(storageKey, JSON.stringify(currentSession));
    }
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
  }
  scheduleRefresh(); return currentSession;
}
export const supabase = {
  getSession() { return initialize(); },
  verifySession,
  onAuthStateChange(listener: (session: AuthSession | null) => void) {
    initialize(); listeners.add(listener); listener(currentSession);
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey) {
        try { currentSession = event.newValue ? JSON.parse(event.newValue) as AuthSession : null; }
        catch { currentSession = null; }
        scheduleRefresh(); emit();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => { listeners.delete(listener); window.removeEventListener('storage', onStorage); };
  },
  async signInWithPassword(email: string, password: string) {
    const data = await authRequest<AuthResponse>('token?grant_type=password', { email, password });
    const session = normalizeSession(data); persist(session); return session;
  },
  async signUp(email: string, password: string, redirectPath = '/app') {
    const safePath = redirectPath.startsWith('/') && !redirectPath.startsWith('//') ? redirectPath : '/app';
    const redirect = encodeURIComponent(`${window.location.origin}${safePath}`);
    const data = await authRequest<AuthResponse>(`signup?redirect_to=${redirect}`, { email, password });
    if (data.access_token) persist(normalizeSession(data));
    return data;
  },
  async signOut() {
    initialize();
    try { if (currentSession) await authRequest<unknown>('logout', {}, currentSession.access_token); }
    finally { persist(null); }
  },
  async resetPasswordForEmail(email: string) {
    const redirect = encodeURIComponent(`${window.location.origin}/reset-password`);
    await authRequest<unknown>(`recover?redirect_to=${redirect}`, { email });
  },
  async updatePassword(password: string) {
    initialize();
    if (!currentSession) throw new Error('Open the password recovery link from your email first.');
    await authRequest<unknown>('user', { password }, currentSession.access_token, 'PUT');
    persist(null);
  },
  async rpc<T>(functionName: string, args: Record<string, unknown>) {
    return dataRequest<T>(`rpc/${encodeURIComponent(functionName)}`, 'POST', args);
  },
  async selectRows<T>(table: string, filters: Record<string, string>) {
    const query = new URLSearchParams({ select: '*', ...filters });
    return dataRequest<T>(`${encodeURIComponent(table)}?${query.toString()}`, 'GET');
  },
  async insertRows(table: string, body: Record<string, unknown>) {
    return dataRequest<unknown>(encodeURIComponent(table), 'POST', body);
  },
  isConfigured: configured,
};
