import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, onAuthFailure, setToken } from '../lib/api.js';

const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const clear = useCallback(() => { setToken(null); setUser(null); }, []);
  useEffect(() => {
    onAuthFailure(clear);
    api.refresh().then((session) => setUser(session?.user || null)).finally(() => setLoading(false));
    return () => onAuthFailure(null);
  }, [clear]);
  const login = useCallback(async (credentials) => {
    const result = await api.login(credentials);
    setToken(result.data.accessToken); setUser(result.data.user); return result.data.user;
  }, []);
  const register = useCallback(async (details) => {
    const result = await api.register(details);
    setToken(result.data.accessToken); setUser(result.data.user); return result.data.user;
  }, []);
  const logout = useCallback(async () => {
    try { await api.logout(); } finally { clear(); }
  }, [clear]);
  const value = useMemo(() => ({ user, loading, isAdmin: user?.role === 'admin', login, register, logout }), [user, loading, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
