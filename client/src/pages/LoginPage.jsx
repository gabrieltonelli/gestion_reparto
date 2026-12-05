import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, Mail, Lock, UserPlus, Shield, Sun, Moon, MessageSquarePlus } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import FeedbackModal from '../components/FeedbackModal';

export default function LoginPage() {
  const { user, login, devBypassLogin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [bypassConfig, setBypassConfig] = useState({ enabled: false, profiles: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  useEffect(() => {
    if (user) {
      if (user.rol === 'pendiente_aprobacion') navigate('/pendiente');
      else if (user.debe_cambiar_password) navigate('/cambiar-password');
      else if (user.rol === 'operario') navigate('/operario');
      else navigate('/gestion');
    }
  }, [user, navigate]);

  useEffect(() => {
    apiFetch('/auth/bypass-config')
      .then((res) => setBypassConfig(res))
      .catch(() => setBypassConfig({ enabled: false, profiles: [] }));
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const logged = await login(email, password);
      if (logged.rol === 'pendiente_aprobacion') navigate('/pendiente');
      else if (logged.debe_cambiar_password) navigate('/cambiar-password');
      else if (logged.rol === 'operario') navigate('/operario');
      else navigate('/gestion');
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
    try {
      const logged = await devBypassLogin(profileKey);
      if (logged.rol === 'operario') navigate('/operario');
      else navigate('/gestion');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 18,
      }}
    >
      <div style={{ position: 'fixed', top: 14, right: 14, display: 'flex', gap: 8 }}>
        <button type="button" className="ge-btn ge-btn-sm" onClick={() => setFeedbackOpen(true)}>
          <MessageSquarePlus size={15} /> Sugerencias
        </button>
        <button type="button" className="ge-btn ge-btn-sm" onClick={toggleTheme} aria-label="Cambiar tema claro/oscuro">
          {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
        </button>
      </div>

      <div className="ge-card" style={{ width: '100%', maxWidth: 450, padding: 26 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
          <div className="ge-brand-badge" style={{ width: 46, height: 46, fontSize: '1.15rem' }}>
            {import.meta.env.VITE_APP_EXTRA_SHORT || 'GE'}
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.35rem' }}>{import.meta.env.VITE_APP_NAME || 'Gestión de Entregas'}</h1>
            <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: 'var(--text-soft)' }}>
              {import.meta.env.VITE_APP_SLOGAN || 'Administración de rutas, recorridos y despacho a domicilio'}
            </p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16 }}>
          <button
            type="button"
            className={`ge-btn ${mode === 'login' ? 'ge-btn-primary' : ''}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            <LogIn size={15} /> Ingresar
          </button>
          <button
            type="button"
            className={`ge-btn ${mode === 'registro' ? 'ge-btn-primary' : ''}`}
            onClick={() => {
              setMode('registro');
              setError('');
            }}
          >
            <UserPlus size={15} /> Solicitar Alta
          </button>
        </div>

        {error && (
          <div className="ge-badge ge-badge-danger" style={{ width: '100%', padding: '10px 12px', marginBottom: 12, borderRadius: 9 }}>
            {error}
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
              <label className="ge-label">Correo electrónico</label>
              <div style={{ position: 'relative' }}>
                <input
                  type="email"
                  className="ge-input"
                  required
                  placeholder="usuario@empresa.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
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

            <button type="submit" className="ge-btn ge-btn-primary" disabled={loading} style={{ width: '100%' }}>
              <Mail size={16} /> {loading ? 'Verificando...' : 'Ingresar con Email'}
            </button>

            <button type="button" className="ge-btn" onClick={handleGoogleLogin} style={{ width: '100%' }}>
              <Lock size={16} /> Continuar con Google
            </button>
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

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}
