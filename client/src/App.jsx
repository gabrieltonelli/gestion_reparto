import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';

import LoginPage from './pages/LoginPage';
import OAuthCallbackPage from './pages/OAuthCallbackPage';
import PendingApprovalPage from './pages/PendingApprovalPage';
import CambiarPasswordPage from './pages/CambiarPasswordPage';
import ClienteQRPage from './pages/public/ClienteQRPage';

import GestorLayout from './components/GestorLayout';
import ModalScrollGuard from './components/ModalScrollGuard';
import DashboardPage from './pages/gestion/DashboardPage';
import LiveMapPage from './pages/gestion/LiveMapPage';
import ClientesPage from './pages/gestion/ClientesPage';
import CuentaCorrientePage from './pages/gestion/CuentaCorrientePage';
import RecorridosPage from './pages/gestion/RecorridosPage';
import AgendaPage from './pages/gestion/AgendaPage';
import PuntosDespachoPage from './pages/gestion/PuntosDespachoPage';
import ProductosPlanesPage from './pages/gestion/ProductosPlanesPage';
import SolicitudesPage from './pages/gestion/SolicitudesPage';
import UsuariosPage from './pages/gestion/UsuariosPage';
import AuditoriaPage from './pages/gestion/AuditoriaPage';
import ConfiguracionPage from './pages/gestion/ConfiguracionPage';
import RendicionesPage from './pages/gestion/RendicionesPage';

import OperarioLayout from './components/OperarioLayout';
import OperarioHomePage from './pages/operario/OperarioHomePage';
import OperarioMapaPage from './pages/operario/OperarioMapaPage';
import OperarioPagosPage from './pages/operario/OperarioPagosPage';
import OperarioReclamosPage from './pages/operario/OperarioReclamosPage';

function ProtectedRoute({ allowedRoles, allowTempPassword = false, children }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 24 }}>Verificando sesión...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.rol === 'pendiente_aprobacion') return <Navigate to="/pendiente" replace />;
  if (user.debe_cambiar_password && !allowTempPassword) {
    return <Navigate to="/cambiar-password" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(user.rol)) {
    return <Navigate to={user.rol === 'operario' ? '/operario' : '/gestion'} replace />;
  }
  return children;
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ padding: 24 }}>
        Cargando {import.meta.env.VITE_APP_NAME || 'Gestión de Entregas'}...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.rol === 'pendiente_aprobacion') return <Navigate to="/pendiente" replace />;
  if (user.debe_cambiar_password) return <Navigate to="/cambiar-password" replace />;
  if (user.rol === 'operario') return <Navigate to="/operario" replace />;
  return <Navigate to="/gestion" replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <ModalScrollGuard />
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/oauth-callback" element={<OAuthCallbackPage />} />
            <Route path="/pendiente" element={<PendingApprovalPage />} />
            <Route
              path="/cambiar-password"
              element={
                <ProtectedRoute allowTempPassword>
                  <CambiarPasswordPage />
                </ProtectedRoute>
              }
            />
            <Route path="/cliente/:qrToken" element={<ClienteQRPage />} />

            <Route
              path="/gestion"
              element={
                <ProtectedRoute allowedRoles={['sysadmin', 'administrador']}>
                  <GestorLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="mapa-vivo" element={<LiveMapPage />} />
              <Route path="clientes" element={<ClientesPage />} />
              <Route path="cuenta-corriente" element={<CuentaCorrientePage />} />
              <Route path="rendiciones" element={<RendicionesPage />} />
              <Route path="recorridos" element={<RecorridosPage />} />
              <Route path="agenda" element={<AgendaPage />} />
              <Route path="puntos-despacho" element={<PuntosDespachoPage />} />
              <Route path="productos-planes" element={<ProductosPlanesPage />} />
              <Route path="solicitudes" element={<SolicitudesPage />} />
              <Route path="usuarios" element={<UsuariosPage />} />
              <Route path="auditoria" element={<AuditoriaPage />} />
              <Route path="configuracion" element={<ConfiguracionPage />} />
            </Route>

            <Route
              path="/operario"
              element={
                <ProtectedRoute allowedRoles={['operario', 'sysadmin', 'administrador']}>
                  <OperarioLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<OperarioHomePage />} />
              <Route path="mapa" element={<OperarioMapaPage />} />
              <Route path="pagos" element={<OperarioPagosPage />} />
              <Route path="reclamos" element={<OperarioReclamosPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
