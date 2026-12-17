import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  MapPin,
  Users,
  Wallet,
  Route,
  Calendar,
  Warehouse,
  Package,
  Inbox,
  UserCog,
  ShieldCheck,
  Settings,
  Sun,
  Moon,
  LogOut,
  Menu,
  Bell,
  MessageSquarePlus,
  Truck,
  Calculator,
  PanelLeftClose,
  KeyRound,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { subscribeToWebPush } from '../utils/pushClient';
import FeedbackModal from './FeedbackModal';

const NAV_ITEMS = [
  { to: '/gestion', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/gestion/mapa-vivo', label: 'Mapa en Vivo', icon: MapPin },
  { to: '/gestion/clientes', label: 'Clientes y QR', icon: Users },
  { to: '/gestion/cuenta-corriente', label: 'Cuenta Corriente', icon: Wallet },
  { to: '/gestion/rendiciones', label: 'Rendiciones Caja', icon: Calculator },
  { to: '/gestion/recorridos', label: 'Recorridos (M:N)', icon: Route },
  { to: '/gestion/agenda', label: 'Agenda Reparto', icon: Calendar },
  { to: '/gestion/puntos-despacho', label: 'Puntos Despacho', icon: Warehouse },
  { to: '/gestion/productos-planes', label: 'Productos y Planes', icon: Package },
  { to: '/gestion/solicitudes', label: 'Solicitudes / QR', icon: Inbox },
  { to: '/gestion/usuarios', label: 'Usuarios y GPS', icon: UserCog },
  { to: '/gestion/auditoria', label: 'Auditoría', icon: ShieldCheck },
  { to: '/gestion/configuracion', label: 'Configuración', icon: Settings },
];

function getInitials(name = '') {
  const cleaned = String(name)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function GestorLayout() {
  const { user, empresa, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [pushStatus, setPushStatus] = useState('');
  const userMenuRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setUserMenuOpen(false);
      }
    };
    const onClickOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const handleEnablePush = async () => {
    try {
      await subscribeToWebPush();
      setPushStatus('Push activo');
    } catch (err) {
      setPushStatus(err.message);
    }
  };

  return (
    <div className="ge-shell">
      {drawerOpen && (
        <div
          className="ge-drawer-backdrop"
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <aside className={`ge-sidebar ${drawerOpen ? 'open' : ''}`} aria-label="Menú lateral">
        <div className="ge-brand">
          <div className="ge-brand-badge">{import.meta.env.VITE_APP_EXTRA_SHORT || 'GE'}</div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: '0.95rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {import.meta.env.VITE_APP_NAME || 'Gestión de Entregas'}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--sidebar-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {empresa?.nombre_empresa || 'Panel de Gestión'}
            </div>
          </div>
          <button
            type="button"
            className="ge-drawer-close-btn"
            onClick={() => setDrawerOpen(false)}
            aria-label="Cerrar menú lateral"
            title="Colapsar menú"
          >
            <PanelLeftClose size={18} />
          </button>
        </div>

        <nav className="ge-nav-group">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `ge-nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setDrawerOpen(false)}
              >
                <Icon size={18} style={{ flexShrink: 0 }} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="ge-sidebar-footer" data-testid="drawer-version">
          <span>Versión v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0'}</span>
        </div>
      </aside>

      <div className="ge-main">
        <header className="ge-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="ge-btn ge-btn-sm"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir menú"
              title="Abrir menú"
            >
              <Menu size={18} />
            </button>
            <div className="ge-topbar-brand" style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <div className="ge-brand-badge" style={{ width: 32, height: 32, fontSize: '0.82rem', borderRadius: 8 }}>
                {import.meta.env.VITE_APP_EXTRA_SHORT || 'GE'}
              </div>
              <div className="ge-topbar-brand-text" style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: '0.95rem', lineHeight: 1.2 }}>
                  {import.meta.env.VITE_APP_NAME || 'Gestión de Entregas'}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-soft)' }}>
                  {empresa?.nombre_empresa || 'Panel de Gestión'}
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="ge-btn ge-btn-sm"
              onClick={toggleTheme}
              aria-label="Cambiar tema claro/oscuro"
              title="Cambiar tema claro/oscuro"
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>

            <div className="ge-user-menu-wrap" ref={userMenuRef}>
              <button
                type="button"
                className="ge-avatar-btn"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                aria-label="Menú de usuario"
                aria-expanded={userMenuOpen}
                title={user?.nombre_completo || 'Usuario'}
              >
                <span className="ge-avatar-circle">
                  {user?.avatar_url ? (
                    <img src={user.avatar_url} alt={user.nombre_completo} />
                  ) : (
                    getInitials(user?.nombre_completo)
                  )}
                </span>
                <ChevronDown size={14} color="var(--text-soft)" />
              </button>

              {userMenuOpen && (
                <div className="ge-user-dropdown" role="menu" aria-label="Opciones de usuario">
                  <div className="ge-dropdown-header">
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{user?.nombre_completo}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-soft)', wordBreak: 'break-all' }}>
                      {user?.email}
                    </div>
                    <span className="ge-badge ge-badge-info" style={{ marginTop: 6, textTransform: 'uppercase' }}>
                      {user?.rol}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="ge-dropdown-item"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/cambiar-password');
                    }}
                  >
                    <KeyRound size={15} /> Cambiar contraseña
                  </button>

                  <button
                    type="button"
                    className="ge-dropdown-item"
                    role="menuitem"
                    onClick={handleEnablePush}
                  >
                    <Bell size={15} />
                    <span>{pushStatus || 'Notificaciones Push'}</span>
                  </button>

                  <button
                    type="button"
                    className="ge-dropdown-item"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setFeedbackOpen(true);
                    }}
                  >
                    <MessageSquarePlus size={15} /> Sugerencias y Feedback
                  </button>

                  <button
                    type="button"
                    className="ge-dropdown-item"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/operario');
                    }}
                  >
                    <Truck size={15} /> Vista App Operario
                  </button>

                  <div className="ge-dropdown-divider" />

                  <button
                    type="button"
                    className="ge-dropdown-item ge-dropdown-item-danger"
                    role="menuitem"
                    onClick={async () => {
                      setUserMenuOpen(false);
                      await logout();
                      navigate('/login');
                    }}
                  >
                    <LogOut size={15} /> Cerrar sesión
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="ge-content">
          <Outlet />
        </main>
      </div>

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}
