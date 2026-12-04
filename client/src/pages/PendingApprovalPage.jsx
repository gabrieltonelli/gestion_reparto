import React from 'react';
import { Clock, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function PendingApprovalPage() {
  const { user, logout, refreshMe } = useAuth();
  const navigate = useNavigate();

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20 }}>
      <div className="ge-card" style={{ maxWidth: 460, textAlign: 'center' }}>
        <Clock size={46} color="var(--warning)" />
        <h2 style={{ marginTop: 12 }}>Cuenta Pendiente de Aprobación</h2>
        <p style={{ color: 'var(--text-muted)' }}>
          Hola <strong>{user?.nombre_completo}</strong> ({user?.email}). Tu cuenta fue registrada pero aún requiere que un Administrador o SysAdmin te asigne un rol operativo.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 16 }}>
          <button
            type="button"
            className="ge-btn ge-btn-primary"
            onClick={async () => {
              await refreshMe();
              if (user?.rol === 'operario') navigate('/operario');
              else if (user?.rol === 'administrador' || user?.rol === 'sysadmin') navigate('/gestion');
            }}
          >
            Verificar estado
          </button>
          <button
            type="button"
            className="ge-btn"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            <LogOut size={15} /> Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  );
}
