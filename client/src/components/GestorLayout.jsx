import React, { useState, useEffect } from 'react';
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
  X,
  Bell,
  MessageSquarePlus,
  Truck,
  Calculator,
  PanelLeftClose,
  PanelLeftOpen,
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

export default function GestorLayout() {
  const { user, empresa, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('ge_sidebar_collapsed') === 'true');
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [pushStatus, setPushStatus] = useState('');

  useEffect(() => {
    localStorage.setItem('ge_sidebar_collapsed', String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen]);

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
      {sidebarOpen && (
        <div
          className="ge-drawer-backdrop"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`ge-sidebar ${sidebarOpen ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`}>
        <div className="ge-brand">
          <div className="ge-brand-badge">{import.meta.env.VITE_APP_EXTRA_SHORT || 'GE'}</div>
          <div className="ge-brand-text" style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: '0.95rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {import.meta.env.VITE_APP_NAME || 'Gestión de Entregas'}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--sidebar-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {empresa?.nombre_empresa || 'Panel de Gestión'}
            </div>
          </div>
          <button
            type="button"
            className="ge-btn ge-btn-sm ge-mobile-only"
            onClick={() => setSidebarOpen(false)}
            aria-label="Cerrar menú"
          >
            <X size={16} />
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
                title={item.label}
                className={({ isActive }) => `ge-nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={18} style={{ flexShrink: 0 }} />
                <span className="ge-nav-label">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.1)', display: 'grid', gap: 6 }}>
          <button
            type="button"
            className="ge-btn ge-btn-sm ge-sidebar-footer-btn"
            title="Vista App Operario"
            style={{ width: '100%', justifyContent: collapsed ? 'center' : 'flex-start' }}
            onClick={() => navigate('/operario')}
          >
            <Truck size={15} style={{ flexShrink: 0 }} />
            <span className="ge-nav-label">Vista App Operario</span>
          </button>
        </div>
      </aside>

      <div className="ge-main">
        <header className="ge-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="ge-btn ge-btn-sm ge-mobile-only"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menú"
            >
              <Menu size={18} />
            </button>
            <button
              type="button"
              className="ge-btn ge-btn-sm ge-desktop-only"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
              title={collapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
            >
              {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            </button>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{user?.nombre_completo}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-soft)' }}>
                Rol: <strong style={{ textTransform: 'uppercase' }}>{user?.rol}</strong>
                {pushStatus ? ` · ${pushStatus}` : ''}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="ge-btn ge-btn-sm" onClick={handleEnablePush} title="Activar notificaciones Push">
              <Bell size={16} /> <span className="ge-hide-xs">Push</span>
            </button>
            <button type="button" className="ge-btn ge-btn-sm" onClick={() => setFeedbackOpen(true)} title="Enviar sugerencia">
              <MessageSquarePlus size={16} /> <span className="ge-hide-xs">Feedback</span>
            </button>
            <button
              type="button"
              className="ge-btn ge-btn-sm"
              onClick={toggleTheme}
              aria-label="Cambiar tema claro/oscuro"
              title="Cambiar tema claro/oscuro"
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            <button
              type="button"
              className="ge-btn ge-btn-sm"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
            >
              <LogOut size={16} /> Salir
            </button>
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
