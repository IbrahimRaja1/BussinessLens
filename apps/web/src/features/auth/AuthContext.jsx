import React from 'react';
import { api, getToken, setToken } from '../../lib/api.js';

const AuthContext = React.createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = React.useState(null);
  const [stores, setStores] = React.useState([]);
  const [loading, setLoading] = React.useState(Boolean(getToken()));

  const refreshMe = React.useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setStores([]);
      setLoading(false);
      return;
    }
    try {
      const data = await api.get('/auth/me');
      setUser(data.user);
      setStores(data.stores || []);
    } catch {
      setToken(null);
      setUser(null);
      setStores([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { refreshMe(); }, [refreshMe]);

  const login = async (email, password) => {
    const data = await api.post('/auth/login', { email, password });
    setToken(data.token);
    setUser(data.user);
    await refreshMe();
    return data.user;
  };

  const register = async (payload) => {
    const data = await api.post('/auth/register', payload);
    setToken(data.token);
    setUser(data.user);
    await refreshMe();
    return data.user;
  };

  const logout = async () => {
    try { await api.post('/auth/logout'); } catch { /* ignore */ }
    setToken(null);
    setUser(null);
    setStores([]);
  };

  return (
    <AuthContext.Provider value={{ user, stores, loading, login, register, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
