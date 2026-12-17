import React, { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Route,
  MapPin,
  Wallet,
  AlertTriangle,
  Sun,
  Moon,
  LogOut,
  MessageSquarePlus,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  Truck,
  Radio,
  Bell,
  PackageCheck,
  X,
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { subscribeToWebPush } from '../utils/pushClient';
import FeedbackModal from './FeedbackModal';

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

export default function OperarioLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [cargaModalOpen, setCargaModalOpen] = useState(false);

  const [jornada, setJornada] = useState(null);
  const [myPos, setMyPos] = useState({
    lat: Number(user?.ultima_lat || import.meta.env.VITE_DEFAULT_MAP_LAT || -34.6012),
    lng: Number(user?.ultima_lng || import.meta.env.VITE_DEFAULT_MAP_LNG || -58.3845),
  });
  const [gpsStatus, setGpsStatus] = useState('Listo');

  const loadJornada = useCallback(async () => {
    try {
      const res = await apiFetch('/operario/mi-jornada');
      setJornada(res);
    } catch (err) {
      setGpsStatus(err.message);
    }
  }, []);

  useEffect(() => {
    loadJornada();
  }, [loadJornada]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const sendLocation = useCallback(
    async (lat, lng, precision = 15) => {
      if (!jornada?.geolocalizacion_habilitada) {
        setGpsStatus('GPS deshabilitado por Administración');
        return;
      }
      try {
        await apiFetch('/operario/ubicacion', {
          method: 'POST',
          body: JSON.stringify({
            lat,
            lng,
            precision_m: precision,
            agenda_id: jornada?.agendas?.[0]?.id || null,
          }),
        });
        setMyPos({ lat, lng });
        setGpsStatus(`Ubicación enviada (${new Date().toLocaleTimeString('es-AR')})`);
      } catch (err) {
        setGpsStatus(err.message);
      }
    },
    [jornada]
  );

  useEffect(() => {
    if (!jornada?.geolocalizacion_habilitada) return undefined;
    if (!navigator.geolocation) return undefined;

    const intervalMs = Number(import.meta.env.VITE_OPERATOR_GPS_INTERVAL_MS || 15000);
    const reportOnce = () => {
      navigator.geolocation.getCurrentPosition(
        (pos) => sendLocation(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy),
        () => {},
        { enableHighAccuracy: true, timeout: 6000 }
      );
    };
    reportOnce();
    const timer = setInterval(reportOnce, intervalMs);
    return () => clearInterval(timer);
  }, [jornada?.geolocalizacion_habilitada, sendLocation]);

  const caja = jornada?.resumenCaja || {};
  const carga = jornada?.resumenCarga || [];
  const totalPendientesCarga = carga.reduce((acc, c) => acc + Number(c.cantidad_pendiente || 0), 0);

  return (
    <div className="ge-mobile-shell">
      {drawerOpen && (
        <div
          className="ge-drawer-backdrop"
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <aside className={`ge-sidebar ge-operario-drawer ${drawerOpen ? 'open' : ''}`} aria-label="Menú lateral de operario">
        <div className="ge-brand">
          <div className="ge-avatar-circle" aria-hidden="true">
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt={user.nombre_completo || 'Avatar'} />
            ) : (
              getInitials(user?.nombre_completo || user?.username || user?.email)
            )}
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: '0.94rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.nombre_completo || 'Operario'}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--sidebar-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.vehiculo_info || (user?.username ? `@${user.username}` : user?.email)}
            </div>
          </div>
          <button
            type="button"
            className="ge-drawer-close-btn"
            onClick={() => setDrawerOpen(false)}
            aria-label="Cerrar menú lateral"
            title="Cerrar menú"
          >
            <PanelLeftClose size={18} />
          </button>
        </div>

        <div style={{ display: 'grid', gap: 12, alignContent: 'start', flex: 1 }}>
          <div className="ge-operario-drawer-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.88rem', fontWeight: 700 }}>
                <Radio size={16} color={jornada?.geolocalizacion_habilitada ? '#34d399' : '#f87171'} />
                <span>Geolocalización en vivo</span>
              </div>
              <span className={`ge-badge ${jornada?.geolocalizacion_habilitada ? 'ge-badge-success' : 'ge-badge-danger'}`}>
                {jornada?.geolocalizacion_habilitada ? 'Activa' : 'Bloqueada'}
              </span>
            </div>

            <div style={{ fontSize: '0.78rem', color: 'var(--sidebar-muted)', lineHeight: 1.4 }}>
              <div>Estado: {gpsStatus}</div>
              <div>
                Posición: {myPos.lat.toFixed(4)}, {myPos.lng.toFixed(4)}
              </div>
            </div>

            <div style={{ display: 'grid', gap: 8 }}>
              <button
                type="button"
                className="ge-operario-drawer-btn"
                disabled={!jornada?.geolocalizacion_habilitada}
                onClick={() => sendLocation(myPos.lat + 0.0005, myPos.lng - 0.0004, 10)}
              >
                <MapPin size={15} /> Enviar Ubicación Ahora
              </button>
              <button
                type="button"
                className="ge-operario-drawer-btn"
                onClick={() =>
                  subscribeToWebPush()
                    .then(() => setGpsStatus('Notificaciones Push activas'))
                    .catch((e) => setGpsStatus(e.message))
                }
              >
                <Bell size={15} /> Activar Push
              </button>
            </div>
          </div>

          <button
            type="button"
            className="ge-operario-drawer-btn"
            onClick={() => {
              setDrawerOpen(false);
              setFeedbackOpen(true);
            }}
            aria-label="Feedback"
          >
            <MessageSquarePlus size={16} /> Sugerencias y Feedback
          </button>
        </div>

        <div className="ge-sidebar-footer" data-testid="drawer-version">
          <span>Versión v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0'}</span>
        </div>
      </aside>

      <header className="ge-topbar ge-operario-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <button
            type="button"
            className="ge-btn ge-btn-sm"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-label="Abrir menú"
            title="Menú de operario"
          >
            <Menu size={18} />
          </button>
          <div style={{ fontWeight: 700, fontSize: '0.95rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {import.meta.env.VITE_APP_SHORT_NAME || 'Reparto'}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            className="ge-btn ge-btn-sm"
            onClick={() => setCargaModalOpen(true)}
            aria-label="Carga del camión"
            title="Ver ítems a cargar en el camión"
          >
            <Truck size={16} />
            {totalPendientesCarga > 0 && <span className="ge-icon-count-pill">{totalPendientesCarga}</span>}
          </button>
          {(user?.rol === 'sysadmin' || user?.rol === 'administrador') && (
            <button type="button" className="ge-btn ge-btn-sm" onClick={() => navigate('/gestion')} title="Volver a Gestión">
              <LayoutDashboard size={15} />
            </button>
          )}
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

      <main className="ge-operario-main">
        <Outlet context={{ jornada, loadJornada, myPos, gpsStatus, setGpsStatus, sendLocation }} />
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

      {cargaModalOpen && (
        <div className="ge-modal-backdrop">
          <div className="ge-modal" role="dialog" aria-modal="true" aria-label="Carga del camión y caja del día" style={{ maxWidth: 480 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <PackageCheck size={18} color="var(--primary)" />
                <h3 style={{ margin: 0 }}>Carga del Camión y Mi Caja</h3>
              </div>
              <button
                type="button"
                className="ge-btn ge-btn-sm"
                aria-label="Cerrar carga del camión"
                onClick={() => setCargaModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'grid', gap: 14 }}>
              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-soft)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                  Ítems a cargar en el camión
                </div>
                {carga.length === 0 ? (
                  <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)', color: 'var(--text-soft)', fontSize: '0.85rem' }}>
                    No hay ítems de productos detallados para cargar en la jornada de hoy.
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {carga.map((c) => (
                      <div
                        key={c.nombre}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                          padding: '10px 12px',
                          borderRadius: 10,
                          background: 'var(--bg-subtle)',
                          border: '1px solid var(--border-color)',
                        }}
                      >
                        <strong style={{ fontSize: '0.9rem', minWidth: 0, overflowWrap: 'anywhere' }}>{c.nombre}</strong>
                        <span className={`ge-badge ${Number(c.cantidad_pendiente) > 0 ? 'ge-badge-warning' : 'ge-badge-success'}`}>
                          {c.cantidad_pendiente} pend. / {c.cantidad_total} total
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-soft)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                  Mi Caja del Día
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, fontSize: '0.82rem' }}>
                  <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)' }}>
                    <div style={{ color: 'var(--text-soft)' }}>Efectivo</div>
                    <strong>${Number(caja.efectivo || 0).toLocaleString('es-AR')}</strong>
                  </div>
                  <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)' }}>
                    <div style={{ color: 'var(--text-soft)' }}>Digital</div>
                    <strong>${Number((caja.transferencia || 0) + (caja.mercadopago || 0)).toLocaleString('es-AR')}</strong>
                  </div>
                  <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)' }}>
                    <div style={{ color: 'var(--text-soft)' }}>Envases E/D</div>
                    <strong>
                      {caja.envases_entregados || 0} / {caja.envases_devueltos || 0}
                    </strong>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="ge-btn ge-btn-primary" onClick={() => setCargaModalOpen(false)}>
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}
