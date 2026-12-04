import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../utils/api';
import { useAuth } from '../context/AuthContext';

export default function OAuthCallbackPage() {
  const navigate = useNavigate();
  const { refreshMe } = useAuth();
  const [error, setError] = useState('');

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace('#', '?'));
    const accessToken = hashParams.get('access_token');
    if (!accessToken) {
      setError('No se recibió el token de autenticación OAuth.');
      return;
    }

    apiFetch('/auth/oauth-exchange', {
      method: 'POST',
      body: JSON.stringify({ access_token: accessToken }),
    })
      .then(async (res) => {
        await refreshMe();
        if (res.user?.rol === 'pendiente_aprobacion') navigate('/pendiente');
        else if (res.user?.rol === 'operario') navigate('/operario');
        else navigate('/gestion');
      })
      .catch((err) => setError(err.message));
  }, [navigate, refreshMe]);

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20 }}>
      <div className="ge-card" style={{ maxWidth: 420, textAlign: 'center' }}>
        <h2>{error ? 'Error de Autenticación' : 'Validando sesión con Google...'}</h2>
        {error ? (
          <>
            <p style={{ color: 'var(--danger)' }}>{error}</p>
            <button type="button" className="ge-btn ge-btn-primary" onClick={() => navigate('/login')}>
              Volver al Login
            </button>
          </>
        ) : (
          <p style={{ color: 'var(--text-soft)' }}>Aguarde un instante mientras verificamos sus permisos.</p>
        )}
      </div>
    </div>
  );
}
