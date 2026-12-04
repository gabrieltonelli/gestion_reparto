import React, { useEffect, useState } from 'react';
import { CalendarPlus, X } from 'lucide-react';
import { apiFetch } from '../../utils/api';

export default function AgendaPage() {
  const [agendas, setAgendas] = useState([]);
  const [recorridos, setRecorridos] = useState([]);
  const [operarios, setOperarios] = useState([]);
  const [fechaFiltro, setFechaFiltro] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    fecha: new Date().toISOString().slice(0, 10),
    recorrido_id: '',
    operario_id: '',
    hora_inicio: '08:00',
    hora_fin: '13:30',
    observaciones: '',
  });

  const loadAll = async () => {
    const [aRes, rRes, uRes] = await Promise.all([
      apiFetch(`/gestion/agenda${fechaFiltro ? `?fecha=${fechaFiltro}` : ''}`),
      apiFetch('/gestion/recorridos'),
      apiFetch('/gestion/usuarios'),
    ]);
    setAgendas(aRes.agendas || []);
    setRecorridos(rRes.recorridos || []);
    setOperarios((uRes.usuarios || []).filter((u) => u.rol === 'operario' && u.habilitado));
  };

  useEffect(() => {
    loadAll();
  }, [fechaFiltro]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    await apiFetch('/gestion/agenda/generar', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        operario_id: form.operario_id || null,
      }),
    });
    setModalOpen(false);
    loadAll();
  };

  const handleAssignOperario = async (agendaId, operarioId) => {
    await apiFetch(`/gestion/agenda/${agendaId}`, {
      method: 'PUT',
      body: JSON.stringify({ operario_id: operarioId || null }),
    });
    loadAll();
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0 }}>Agenda de Reparto y Despacho</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Programación diaria de salidas, asignación de repartidores y avance por parada.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="date" className="ge-input" style={{ width: 'auto' }} value={fechaFiltro} onChange={(e) => setFechaFiltro(e.target.value)} />
          <button
            type="button"
            className="ge-btn ge-btn-primary"
            onClick={() => {
              setForm((prev) => ({
                ...prev,
                recorrido_id: recorridos[0]?.id || '',
                operario_id: operarios[0]?.id || '',
              }));
              setModalOpen(true);
            }}
          >
            <CalendarPlus size={16} /> Programar Salida
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gap: 14 }}>
        {agendas.map((ag) => (
          <div key={ag.id} className="ge-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="ge-badge ge-badge-info">{ag.fecha}</span>
                  <h3 style={{ margin: 0 }}>{ag.recorrido?.nombre}</h3>
                  <span className={`ge-badge ${ag.estado === 'completada' ? 'ge-badge-success' : 'ge-badge-warning'}`}>{ag.estado}</span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-soft)', marginTop: 4 }}>
                  Horario: {ag.hora_inicio} - {ag.hora_fin} · Base: {ag.puntoDespacho?.nombre || '-'}
                </div>
              </div>

              <div style={{ minWidth: 220 }}>
                <label className="ge-label">Operario asignado</label>
                <select className="ge-select" value={ag.operario_id || ''} onChange={(e) => handleAssignOperario(ag.id, e.target.value)}>
                  <option value="">-- Sin asignar --</option>
                  {operarios.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.nombre_completo}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="ge-table-wrap">
              <table className="ge-table">
                <thead>
                  <tr>
                    <th>Orden</th>
                    <th>Cliente</th>
                    <th>Dirección</th>
                    <th>Estado</th>
                    <th>Cobrado</th>
                    <th>Anotaciones</th>
                  </tr>
                </thead>
                <tbody>
                  {(ag.entregas || []).map((ent) => (
                    <tr key={ent.id}>
                      <td>#{ent.orden}</td>
                      <td><strong>{ent.cliente?.nombre_completo}</strong></td>
                      <td>{ent.cliente?.direccion}</td>
                      <td>
                        <span className={`ge-badge ${ent.estado === 'entregado' ? 'ge-badge-success' : 'ge-badge-warning'}`}>
                          {ent.estado}
                        </span>
                      </td>
                      <td>${Number(ent.monto_cobrado || 0).toLocaleString('es-AR')}</td>
                      <td>{ent.anotaciones || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <div className="ge-modal-backdrop">
          <div className="ge-modal" style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Programar Nueva Agenda de Reparto</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleGenerate} style={{ display: 'grid', gap: 10 }}>
              <div>
                <label className="ge-label">Fecha</label>
                <input type="date" required className="ge-input" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} />
              </div>
              <div>
                <label className="ge-label">Recorrido</label>
                <select required className="ge-select" value={form.recorrido_id} onChange={(e) => setForm({ ...form, recorrido_id: e.target.value })}>
                  {recorridos.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="ge-label">Operario responsable</label>
                <select className="ge-select" value={form.operario_id} onChange={(e) => setForm({ ...form, operario_id: e.target.value })}>
                  <option value="">-- Asignar luego --</option>
                  {operarios.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nombre_completo}
                    </option>
                  ))}
                </select>
              </div>
              <div className="ge-grid-2" style={{ gap: 10 }}>
                <div>
                  <label className="ge-label">Hora inicio</label>
                  <input className="ge-input" value={form.hora_inicio} onChange={(e) => setForm({ ...form, hora_inicio: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Hora fin</label>
                  <input className="ge-input" value={form.hora_fin} onChange={(e) => setForm({ ...form, hora_fin: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="ge-label">Observaciones</label>
                <textarea className="ge-textarea" rows={2} value={form.observaciones} onChange={(e) => setForm({ ...form, observaciones: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ge-btn" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="ge-btn ge-btn-primary">
                  Generar Agenda
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
