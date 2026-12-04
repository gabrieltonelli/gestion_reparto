import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Route, MapPin, Wallet, AlertTriangle, Sun, Moon, LogOut, MessageSquarePlus, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import FeedbackModal from './FeedbackModal';

export default function OperarioLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  return (
    <div className="ge-mobile-shell">
      <header className="ge-topbar" style={{ padding: '10px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="ge-brand-badge" style={{ width: 34, height: 34, fontSize: '0.85rem' }}>
            GE
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{user?.nombre_completo}</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-soft)' }}>
              App de Operario · {user?.vehiculo_info || 'Móvil'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {(user?.rol === 'sysadmin' || user?.rol === 'administrador') && (
            <button type="button" className="ge-btn ge-btn-sm" onClick={() => navigate('/gestion')} title="Volver a Gestión">
              <LayoutDashboard size={15} />
            </button>
          )}
          <button type="button" className="ge-btn ge-btn-sm" onClick={() => setFeedbackOpen(true)} aria-label="Feedback">
            <MessageSquarePlus size={16} />
          </button>
          <button type="button" className="ge-btn ge-btn-sm" onClick={toggleTheme} aria-label="Cambiar tema claro/oscuro">
            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          </button>
          <button
            type="button"
            className="ge-btn ge-btn-sm"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
            aria-label="Cerrar sesión"
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>

      <main style={{ padding: 14, maxWidth: 820, margin: '0 auto' }}>
        <Outlet />
      </main>

      <nav className="ge-mobile-bottom-nav" aria-label="Navegación de operario">
        <NavLink to="/operario" end className={({ isActive }) => `ge-mobile-nav-item ${isActive ? 'active' : ''}`}>
          <Route size={19} />
          <span>Mi Ruta</span>
        </NavLink>
        <NavLink to="/operario/mapa" className={({ isActive }) => `ge-mobile-nav-item ${isActive ? 'active' : ''}`}>
          <MapPin size={19} />
          <span>Mapa</span>
        </NavLink>
        <NavLink to="/operario/pagos" className={({ isActive }) => `ge-mobile-nav-item ${isActive ? 'active' : ''}`}>
          <Wallet size={19} />
          <span>Cobros</span>
        </NavLink>
        <NavLink to="/operario/reclamos" className={({ isActive }) => `ge-mobile-nav-item ${isActive ? 'active' : ''}`}>
          <AlertTriangle size={19} />
          <span>Reclamos</span>
        </NavLink>
      </nav>

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}
