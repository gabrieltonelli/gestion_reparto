import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { PackagePlus, AlertCircle, MapPin, CheckCircle2, Sun, Moon, MessageSquarePlus } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { useTheme } from '../../context/ThemeContext';
import FeedbackModal from '../../components/FeedbackModal';

export default function ClienteQRPage() {
  const { qrToken } = useParams();
  const { theme, toggleTheme } = useTheme();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('pedido_especial');
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [nuevaDireccion, setNuevaDireccion] = useState('');
  const [nuevaLocalidad, setNuevaLocalidad] = useState('');
  const [nuevoPisoDepto, setNuevoPisoDepto] = useState('');
  const [ticketOk, setTicketOk] = useState('');
  const [sending, setSending] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const loadPortal = () => {
    apiFetch(`/public/cliente/${qrToken}`)
      .then((res) => setInfo(res))
      .catch((err) => setError(err.message));
  };

  useEffect(() => {
    loadPortal();
  }, [qrToken]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSending(true);
    setTicketOk('');
    try {
      const datosExtra =
        tab === 'cambio_domicilio'
          ? {
              nueva_direccion: nuevaDireccion,
              nueva_localidad: nuevaLocalidad,
              nuevo_piso_depto: nuevoPisoDepto,
            }
          : {};

      const res = await apiFetch(`/public/cliente/${qrToken}/solicitudes`, {
        method: 'POST',
        body: JSON.stringify({
          tipo: tab,
          titulo:
            tab === 'cambio_domicilio' && !titulo
              ? `Cambio de domicilio a ${nuevaDireccion}`
              : titulo,
          descripcion,
          datos_extra: datosExtra,
        }),
      });
      setTicketOk(res.ticket);
      setTitulo('');
      setDescripcion('');
      setNuevaDireccion('');
      setNuevaLocalidad('');
      setNuevoPisoDepto('');
      loadPortal();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  if (error) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20 }}>
        <div className="ge-card" style={{ maxWidth: 420, textAlign: 'center' }}>
          <h2>Código QR no válido</h2>
          <p style={{ color: 'var(--danger)' }}>{error}</p>
        </div>
      </div>
    );
  }

  if (!info) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <div className="ge-card">Identificando credencial QR del cliente...</div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', padding: 14, maxWidth: 560, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="ge-brand-badge" style={{ width: 38, height: 38 }}>
            GE
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>{info.empresa?.nombre_empresa || 'Gestión de Entregas'}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-soft)' }}>Portal Exclusivo para Clientes</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="ge-btn ge-btn-sm" onClick={() => setFeedbackOpen(true)} aria-label="Feedback">
            <MessageSquarePlus size={15} />
          </button>
          <button type="button" className="ge-btn ge-btn-sm" onClick={toggleTheme} aria-label="Cambiar tema">
            {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
          </button>
        </div>
      </div>

      <div className="ge-card" style={{ marginBottom: 14 }}>
        <div className="ge-badge ge-badge-info">Cliente #{info.cliente.codigo_cliente}</div>
        <h2 style={{ margin: '8px 0 4px' }}>¡Hola, {info.cliente.nombre_completo}!</h2>
        <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
          Domicilio registrado: <strong>{info.cliente.direccion}</strong> {info.cliente.piso_depto || ''} · {info.cliente.localidad}
        </div>
      </div>

      {ticketOk ? (
        <div className="ge-card" style={{ textAlign: 'center', padding: 24 }}>
          <CheckCircle2 size={46} color="var(--success)" />
          <h3>¡Solicitud Enviada!</h3>
          <p>
            Tu número de seguimiento es: <strong>{ticketOk}</strong>
          </p>
          <button type="button" className="ge-btn ge-btn-primary" onClick={() => setTicketOk('')}>
            Enviar otra solicitud
          </button>
        </div>
      ) : (
        <div className="ge-card">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 16 }}>
            <button type="button" className={`ge-btn ge-btn-sm ${tab === 'pedido_especial' ? 'ge-btn-primary' : ''}`} onClick={() => setTab('pedido_especial')}>
              <PackagePlus size={14} /> Pedido
            </button>
            <button type="button" className={`ge-btn ge-btn-sm ${tab === 'reclamo' ? 'ge-btn-primary' : ''}`} onClick={() => setTab('reclamo')}>
              <AlertCircle size={14} /> Reclamo
            </button>
            <button type="button" className={`ge-btn ge-btn-sm ${tab === 'cambio_domicilio' ? 'ge-btn-primary' : ''}`} onClick={() => setTab('cambio_domicilio')}>
              <MapPin size={14} /> Domicilio
            </button>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
            {tab === 'cambio_domicilio' ? (
              <>
                <div>
                  <label className="ge-label">Nueva dirección</label>
                  <input className="ge-input" required placeholder="Calle y altura" value={nuevaDireccion} onChange={(e) => setNuevaDireccion(e.target.value)} />
                </div>
                <div className="ge-grid-2" style={{ gap: 8 }}>
                  <div>
                    <label className="ge-label">Localidad / Barrio</label>
                    <input className="ge-input" required value={nuevaLocalidad} onChange={(e) => setNuevaLocalidad(e.target.value)} />
                  </div>
                  <div>
                    <label className="ge-label">Piso / Depto</label>
                    <input className="ge-input" value={nuevoPisoDepto} onChange={(e) => setNuevoPisoDepto(e.target.value)} />
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label className="ge-label">{tab === 'pedido_especial' ? '¿Qué productos necesitás?' : 'Motivo del reclamo'}</label>
                <input
                  className="ge-input"
                  required
                  placeholder={tab === 'pedido_especial' ? 'Ej: Sumar 2 bidones de 20L extra' : 'Ej: Consulta sobre dispenser'}
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                />
              </div>
            )}

            <div>
              <label className="ge-label">Detalle / Comentarios</label>
              <textarea
                className="ge-textarea"
                rows={4}
                required
                placeholder="Indicá horarios de preferencia, referencias o detalles..."
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
              />
            </div>

            <button type="submit" className="ge-btn ge-btn-primary" disabled={sending}>
              {sending ? 'Enviando...' : 'Enviar Solicitud'}
            </button>
          </form>
        </div>
      )}

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      {Array.isArray(info.misSolicitudes) && info.misSolicitudes.length > 0 && (
        <div className="ge-card" style={{ marginTop: 14 }}>
          <h3 style={{ marginTop: 0, fontSize: '1rem' }}>Mis Últimas Solicitudes</h3>
          <div style={{ display: 'grid', gap: 8 }}>
            {info.misSolicitudes.map((sol) => (
              <div
                key={sol.id}
                style={{
                  padding: 10,
                  borderRadius: 8,
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-subtle)',
                  fontSize: '0.84rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{sol.numero_ticket}</strong>
                  <span className={`ge-badge ${sol.estado === 'resuelto' ? 'ge-badge-success' : 'ge-badge-warning'}`}>
                    {sol.estado}
                  </span>
                </div>
                <div style={{ fontWeight: 600, marginTop: 4 }}>{sol.titulo}</div>
                {sol.respuesta_gestion && (
                  <div style={{ color: 'var(--text-soft)', marginTop: 3 }}>
                    Respuesta: {sol.respuesta_gestion}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
