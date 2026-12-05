import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, CheckCircle2, LogOut } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useAuth } from '../context/AuthContext';

export default function CambiarPasswordPage() {
  const { user, refreshMe, logout } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!user) return null;

  const isTemp = Boolean(user.debe_cambiar_password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas nuevas no coinciden.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch('/auth/cambiar-password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: isTemp ? undefined : currentPassword,
          new_password: newPassword,
        }),
      });
      await refreshMe();
      const rol = res.user?.rol || user.rol;
      navigate(rol === 'operario' ? '/operario' : '/gestion', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 18 }}>
      <div className="ge-card" style={{ width: '100%', maxWidth: 440, padding: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <KeyRound size={24} color="var(--primary)" />
          <h2 style={{ margin: 0 }}>Definir Nueva Contraseña</h2>
        </div>

        {isTemp ? (
          <div className="ge-badge ge-badge-warning" style={{ width: '100%', padding: 10, marginBottom: 14, borderRadius: 9 }}>
            Tenés una contraseña temporal asignada por Administración. Definí tu contraseña personal para continuar.
          </div>
        ) : (
          <p style={{ color: 'var(--text-soft)', fontSize: '0.88rem', marginTop: 0 }}>
            Actualizá tu contraseña de acceso ({user.email}).
          </p>
        )}

        {error && (
          <div className="ge-badge ge-badge-danger" style={{ width: '100%', padding: 10, marginBottom: 12, borderRadius: 9 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
          {!isTemp && (
            <div>
              <label className="ge-label">Contraseña actual</label>
              <input
                type="password"
                className="ge-input"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
          )}

          <div>
            <label className="ge-label">Nueva contraseña (mínimo 6 caracteres)</label>
            <input
              type="password"
              className="ge-input"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>

          <div>
            <label className="ge-label">Confirmar nueva contraseña</label>
            <input
              type="password"
              className="ge-input"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="ge-btn ge-btn-primary" disabled={saving}>
            <CheckCircle2 size={16} /> {saving ? 'Guardando...' : 'Guardar Nueva Contraseña'}
          </button>

          <button
            type="button"
            className="ge-btn"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            <LogOut size={15} /> Cancelar y salir
          </button>
        </form>
      </div>
    </div>
  );
}
