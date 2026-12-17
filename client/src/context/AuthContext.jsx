import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { apiFetch } from '../utils/api';

const AuthContext = createContext(null);
const REVALIDATE_INTERVAL_MS = Number(import.meta.env.VITE_AUTH_REVALIDATE_INTERVAL_MS || 60000);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [empresa, setEmpresa] = useState(null);
  const [config, setConfig] = useState({ geofenceRadiusMeters: 250, gpsIntervalSeconds: 15 });
  const [loading, setLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState('');

  const lastValidatedAtRef = useRef(0);
  const revalidatingRef = useRef(false);

  const clearAuthNotice = useCallback(() => setAuthNotice(''), []);

  const refreshMe = useCallback(async ({ silent = false } = {}) => {
    if (silent && revalidatingRef.current) return null;
    if (silent) revalidatingRef.current = true;
    try {
      const data = await apiFetch('/auth/me');
      setUser(data.user);
      setEmpresa(data.empresa || null);
      if (data.config) setConfig(data.config);
      setAuthNotice('');
      lastValidatedAtRef.current = Date.now();
      return data.user;
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setUser(null);
        if (err.code === 'USER_DISABLED' || err.code === 'USER_NOT_FOUND' || silent) {
          setAuthNotice(err.message || 'Su sesión expiró o el usuario fue deshabilitado.');
        }
      } else if (!silent) {
        setUser(null);
      }
      return null;
    } finally {
      if (silent) revalidatingRef.current = false;
      else setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe({ silent: false });
  }, [refreshMe]);

  useEffect(() => {
    if (!user) return undefined;

    const maybeSilentRevalidate = (force = false) => {
      if (!force && Date.now() - lastValidatedAtRef.current < REVALIDATE_INTERVAL_MS) {
        return;
      }
      refreshMe({ silent: true });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        maybeSilentRevalidate(false);
      }
    };
    const handleFocus = () => maybeSilentRevalidate(false);
    const handleOnline = () => maybeSilentRevalidate(true);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        maybeSilentRevalidate(false);
      }
    }, REVALIDATE_INTERVAL_MS);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
      window.clearInterval(intervalId);
    };
  }, [user, refreshMe]);

  const login = async (identifier, password, remember = true) => {
    setAuthNotice('');
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, email: identifier, password, remember: Boolean(remember) }),
    });
    setUser(data.user);
    lastValidatedAtRef.current = Date.now();
    await refreshMe({ silent: true });
    return data.user;
  };

  const devBypassLogin = async (profileKey, remember = false) => {
    setAuthNotice('');
    const data = await apiFetch('/auth/dev-bypass', {
      method: 'POST',
      body: JSON.stringify({ profileKey, remember: Boolean(remember) }),
    });
    setUser(data.user);
    lastValidatedAtRef.current = Date.now();
    await refreshMe({ silent: true });
    return data.user;
  };

  const logout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch (e) {
      // ignore
    }
    setUser(null);
    setAuthNotice('');
    lastValidatedAtRef.current = 0;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        empresa,
        config,
        loading,
        authNotice,
        clearAuthNotice,
        login,
        devBypassLogin,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
