import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, MapPin, XCircle } from 'lucide-react';
import { apiFetch } from '../../utils/api';

export default function SolicitudesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedTicket = searchParams.get('ticket') || '';
  const [solicitudes, setSolicitudes] = useState([]);
  const [filtroTipo, setFiltroTipo] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [feedback, setFeedback] = useState('');

  const load = async () => {
    const params = new URLSearchParams();
    if (filtroTipo) params.set('tipo', filtroTipo);
    if (filtroEstado) params.set('estado', filtroEstado);
    const res = await apiFetch(`/solicitudes?${params.toString()}`);
    setSolicitudes(res.solicitudes || []);
  };

  useEffect(() => {
    load();
  }, [filtroTipo, filtroEstado]);

  const updateEstado = async (sol, estado, aplicarCambioDomicilio = false) => {
    setFeedback('');
    await apiFetch(`/solicitudes/${sol.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        estado,
        respuesta_gestion: aplicarCambioDomicilio
          ? 'Cambio de domicilio aprobado y aplicado automáticamente en ficha de cliente.'
          : `Estado actualizado a ${estado} desde Gestión.`,
        aplicar_cambio_domicilio: aplicarCambioDomicilio,
      }),
    });
    setFeedback(
      aplicarCambioDomicilio
        ? `Domicilio del cliente ${sol.cliente?.nombre_completo} actualizado correctamente.`
        : `Ticket ${sol.numero_ticket} actualizado a ${estado}.`
    );
    load();
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16, minWidth: 0 }}>
      <div className="ge-section-header">
        <div>
          <h2 style={{ margin: 0 }}>Solicitudes</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Bandeja unificada de tickets generados desde el QR de clientes, operarios en calle o administración.
          </p>
        </div>

        <div className="ge-section-actions">
          <select className="ge-select" value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}>
            <option value="">Todos los tipos</option>
            <option value="pedido_especial">Pedido especial</option>
            <option value="reclamo">Reclamo</option>
            <option value="cambio_domicilio">Cambio de domicilio</option>
            <option value="consulta">Consulta</option>
          </select>
          <select className="ge-select" value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
            <option value="">Todos los estados</option>
            <option value="pendiente">Pendiente</option>
            <option value="en_revision">En revisión</option>
            <option value="resuelto">Resuelto</option>
            <option value="rechazado">Rechazado</option>
          </select>
        </div>
      </div>

      {feedback && <div className="ge-badge ge-badge-success" style={{ padding: '10px 14px' }}>{feedback}</div>}

      {selectedTicket && (
        <div
          className="ge-card"
          style={{
            padding: '10px 14px',
            borderColor: 'var(--primary)',
            background: 'var(--primary-soft)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: '0.86rem' }}>
            Mostrando foco en el ticket <strong>{selectedTicket}</strong>
          </span>
          <button type="button" className="ge-btn ge-btn-sm" onClick={() => setSearchParams({})}>
            Ver bandeja completa
          </button>
        </div>
      )}

      <div style={{ display: 'grid', gap: 12 }}>
        {solicitudes.map((s) => {
          const isHighlighted = selectedTicket && s.numero_ticket === selectedTicket;
          return (
            <div
              key={s.id}
              className="ge-card"
              style={isHighlighted ? { border: '2px solid var(--primary)', boxShadow: 'var(--shadow-md)' } : undefined}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <strong>{s.numero_ticket}</strong>
                    <span className="ge-badge ge-badge-info">{s.tipo.replace('_', ' ')}</span>
                    <span className="ge-badge ge-badge-warning">{s.origen}</span>
                    <span className={`ge-badge ${s.estado === 'resuelto' ? 'ge-badge-success' : s.estado === 'rechazado' ? 'ge-badge-danger' : 'ge-badge-warning'}`}>
                      {s.estado}
                    </span>
                  </div>
                  <h3 style={{ margin: '8px 0 4px' }}>{s.titulo}</h3>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Cliente: <strong>{s.cliente?.nombre_completo}</strong> ({s.cliente?.direccion})
                  </div>
                  <p style={{ margin: '8px 0 0', fontSize: '0.9rem' }}>{s.descripcion}</p>

                  {s.tipo === 'cambio_domicilio' && s.datos_extra?.nueva_direccion && (
                    <div style={{ marginTop: 8, padding: 10, borderRadius: 8, background: 'var(--bg-subtle)', fontSize: '0.85rem' }}>
                      <MapPin size={14} style={{ verticalAlign: 'middle' }} /> <strong>Nuevo domicilio solicitado:</strong>{' '}
                      {s.datos_extra.nueva_direccion} {s.datos_extra.nuevo_piso_depto || ''} — {s.datos_extra.nueva_localidad || ''}
                    </div>
                  )}
                </div>

                {s.estado !== 'resuelto' && s.estado !== 'rechazado' && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {s.tipo === 'cambio_domicilio' && (
                      <button type="button" className="ge-btn ge-btn-sm ge-btn-primary" onClick={() => updateEstado(s, 'resuelto', true)}>
                        <MapPin size={14} /> Aprobar y Actualizar Domicilio
                      </button>
                    )}
                    <button type="button" className="ge-btn ge-btn-sm ge-btn-success" onClick={() => updateEstado(s, 'resuelto', false)}>
                      <CheckCircle2 size={14} /> Marcar Resuelto
                    </button>
                    <button type="button" className="ge-btn ge-btn-sm ge-btn-danger" onClick={() => updateEstado(s, 'rechazado', false)}>
                      <XCircle size={14} /> Rechazar
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
