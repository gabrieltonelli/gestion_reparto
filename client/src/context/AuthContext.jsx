import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiFetch } from '../utils/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [empresa, setEmpresa] = useState(null);
  const [config, setConfig] = useState({ geofenceRadiusMeters: 250, gpsIntervalSeconds: 15 });
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiFetch('/auth/me');
      setUser(data.user);
      setEmpresa(data.empresa || null);
      if (data.config) setConfig(data.config);
    } catch (err) {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (email, password) => {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setUser(data.user);
    await refreshMe();
    return data.user;
  };

  const devBypassLogin = async (profileKey) => {
    const data = await apiFetch('/auth/dev-bypass', {
      method: 'POST',
      body: JSON.stringify({ profileKey }),
    });
    setUser(data.user);
    await refreshMe();
    return data.user;
  };

  const logout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch (e) {
      // ignore
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, empresa, config, loading, login, devBypassLogin, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
