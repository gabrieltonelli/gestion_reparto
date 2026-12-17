import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, Lock, Shield, Sun, Moon } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function LoginPage() {
  const { user, loading: authLoading, authNotice, clearAuthNotice, login, devBypassLogin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(
    (import.meta.env.VITE_LOGIN_REMEMBER_DEFAULT ?? 'true') !== 'false'
  );
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [bypassConfig, setBypassConfig] = useState({ enabled: false, profiles: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const disableGoogleLogin = (import.meta.env.VITE_DISABLE_GOOGLE_LOGIN ?? 'true') !== 'false';

  useEffect(() => {
    if (user) {
      if (user.rol === 'pendiente_aprobacion') navigate('/pendiente', { replace: true });
      else if (user.debe_cambiar_password) navigate('/cambiar-password', { replace: true });
      else if (user.rol === 'operario') navigate('/operario', { replace: true });
      else navigate('/gestion', { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    if (authLoading || user) return;
    apiFetch('/auth/bypass-config')
      .then((res) => setBypassConfig(res))
      .catch(() => setBypassConfig({ enabled: false, profiles: [] }));
  }, [authLoading, user]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setInfo('');
    clearAuthNotice();
    try {
      const logged = await login(email, password, remember);
      if (logged.rol === 'pendiente_aprobacion') navigate('/pendiente', { replace: true });
      else if (logged.debe_cambiar_password) navigate('/cambiar-password', { replace: true });
      else if (logged.rol === 'operario') navigate('/operario', { replace: true });
      else navigate('/gestion', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const res = await apiFetch('/auth/registro', {
        method: 'POST',
        body: JSON.stringify({ email, password, nombre_completo: nombre, telefono }),
      });
      setInfo(res.message);
      setMode('login');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    try {
      const res = await apiFetch('/auth/google');
      if (res.url) window.location.href = res.url;
    } catch (err) {
      setError(err.message);
    }
  };

  const handleBypass = async (profileKey) => {
    setLoading(true);
    setError('');
    clearAuthNotice();
    try {
      const logged = await devBypassLogin(profileKey, remember);
      if (logged.rol === 'operario') navigate('/operario', { replace: true });
      else navigate('/gestion', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (authLoading || user) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          color: 'var(--text-soft)',
          fontSize: '0.92rem',
        }}
      >
        Verificando sesión...
      </div>
    );
  }

  const displayError = error || authNotice;

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'calc(18px + env(safe-area-inset-top)) 16px calc(18px + env(safe-area-inset-bottom))',
      }}
    >
      <div
        style={{
          position: 'fixed',
          top: 'calc(14px + env(safe-area-inset-top))',
          right: 'calc(14px + env(safe-area-inset-right))',
        }}
      >
        <button type="button" className="ge-btn ge-btn-sm" onClick={toggleTheme} aria-label="Cambiar tema claro/oscuro">
          {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
        </button>
      </div>

      <div className="ge-card" style={{ width: '100%', maxWidth: 400, padding: '26px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          <div className="ge-brand-badge" style={{ width: 42, height: 42, fontSize: '1rem' }}>
            {import.meta.env.VITE_APP_EXTRA_SHORT || 'GE'}
          </div>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ margin: 0, fontSize: '1.25rem', lineHeight: 1.2 }}>
              {import.meta.env.VITE_APP_NAME || 'Gestión de Entregas'}
            </h1>
          </div>
        </div>

        {displayError && (
          <div className="ge-badge ge-badge-danger" style={{ width: '100%', padding: '10px 12px', marginBottom: 12, borderRadius: 9, whiteSpace: 'normal' }}>
            {displayError}
          </div>
        )}
        {info && (
          <div className="ge-badge ge-badge-success" style={{ width: '100%', padding: '10px 12px', marginBottom: 12, borderRadius: 9 }}>
            {info}
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLogin} style={{ display: 'grid', gap: 12 }}>
            <div>
              <label className="ge-label">Usuario o correo electrónico</label>
              <input
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                className="ge-input"
                required
                placeholder="usuario o usuario@empresa.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="ge-label">Contraseña</label>
              <input
                type="password"
                className="ge-input"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: '0.86rem',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                userSelect: 'none',
              }}
            >
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              Recordar
            </label>

            <button
              type="submit"
              className="ge-btn ge-btn-primary"
              disabled={loading}
              aria-label="Ingresar con Email"
              style={{ width: '100%', marginTop: 4 }}
            >
              <LogIn size={16} /> {loading ? 'Verificando...' : 'Ingresar'}
            </button>

            {!disableGoogleLogin && (
              <button type="button" className="ge-btn" onClick={handleGoogleLogin} style={{ width: '100%' }}>
                <Lock size={16} /> Continuar con Google
              </button>
            )}

            <div style={{ textAlign: 'center', marginTop: 6, fontSize: '0.8rem', color: 'var(--text-soft)' }}>
              ¿Necesitás acceso?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('registro');
                  setError('');
                  clearAuthNotice();
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: 'var(--primary)',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                Solicitar alta
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRegister} style={{ display: 'grid', gap: 12 }}>
            <div>
              <label className="ge-label">Nombre completo</label>
              <input
                type="text"
                className="ge-input"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
              />
            </div>
            <div>
              <label className="ge-label">Correo electrónico</label>
              <input
                type="email"
                className="ge-input"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="ge-label">Teléfono</label>
              <input
                type="text"
                className="ge-input"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
              />
            </div>
            <div>
              <label className="ge-label">Contraseña (mínimo 6 caracteres)</label>
              <input
                type="password"
                className="ge-input"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="ge-btn ge-btn-primary" disabled={loading} style={{ width: '100%' }}>
              {loading ? 'Enviando...' : 'Enviar Solicitud de Registro'}
            </button>

            <div style={{ textAlign: 'center', marginTop: 4 }}>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: 'var(--text-soft)',
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                ← Volver a iniciar sesión
              </button>
            </div>
          </form>
        )}

        {bypassConfig.enabled && bypassConfig.profiles.length > 0 && (
          <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px dashed var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', fontWeight: 700, color: 'var(--warning)', marginBottom: 8 }}>
              <Shield size={15} /> Acceso Rápido de Pruebas (Solo Desarrollo)
            </div>
            <div style={{ display: 'grid', gap: 7 }}>
              {bypassConfig.profiles.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  className="ge-btn ge-btn-sm"
                  style={{ justifyContent: 'space-between' }}
                  disabled={loading}
                  onClick={() => handleBypass(p.key)}
                >
                  <span>{p.label}</span>
                  <span className="ge-badge ge-badge-info">{p.rol}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
