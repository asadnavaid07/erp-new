import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, clearToken, getToken, saveToken } from './api';

export type AuthUser = { id: number; username: string; email: string; is_active: boolean; roles: string[] };
type AuthValue = { user: AuthUser | null; loading: boolean; login: (identifier: string, password: string) => Promise<void>; logout: () => Promise<void> };
const AuthContext = createContext<AuthValue | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null); const [loading, setLoading] = useState(true);
  useEffect(() => {
    const expired = () => { setUser(null); setLoading(false); };
    window.addEventListener('arg-session-expired', expired);
    if (getToken()) api<AuthUser>('/api/auth/me').then(setUser).catch(() => { clearToken(); setUser(null); }).finally(() => setLoading(false));
    else setLoading(false);
    return () => window.removeEventListener('arg-session-expired', expired);
  }, []);
  const value = useMemo<AuthValue>(() => ({ user, loading,
    async login(identifier, password) { const result = await api<{access_token:string}>('/api/auth/login', { method:'POST', body: JSON.stringify({ username_or_email: identifier, password }) }); saveToken(result.access_token); setUser(await api<AuthUser>('/api/auth/me')); },
    async logout() { try { if (getToken()) await api<void>('/api/auth/logout', { method:'POST' }); } finally { clearToken(); setUser(null); } },
  }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error('AuthProvider is required'); return value; }
