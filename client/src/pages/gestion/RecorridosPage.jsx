import React, { useEffect, useState } from 'react';
import { Plus, Edit, Users, X, Sparkles } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import RecorridoRouteMap from '../../components/RecorridoRouteMap';

export default function RecorridosPage() {
  const [recorridos, setRecorridos] = useState([]);
  const [operarios, setOperarios] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [puntos, setPuntos] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [optMsg, setOptMsg] = useState('');
  const [form, setForm] = useState({
    nombre: '',
    descripcion: '',
    zona: '',
    dia_semana: 'lunes',
    punto_despacho_id: '',
    color_hex: '#0284c7',
    operarioIds: [],
    clienteIds: [],
  });

  const loadAll = async () => {
    const [rRes, uRes, cRes, pRes] = await Promise.all([
      apiFetch('/gestion/recorridos'),
      apiFetch('/gestion/usuarios'),
      apiFetch('/gestion/clientes'),
      apiFetch('/gestion/puntos-despacho'),
    ]);
    setRecorridos(rRes.recorridos || []);
    setOperarios((uRes.usuarios || []).filter((u) => u.rol === 'operario' && u.habilitado));
    setClientes(cRes.clientes || []);
    setPuntos(pRes.puntos || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openNew = () => {
    setEditingId(null);
    setForm({
      nombre: '',
      descripcion: '',
      zona: '',
      dia_semana: 'lunes',
      punto_despacho_id: puntos[0]?.id || '',
      color_hex: '#0284c7',
      operarioIds: [],
      clienteIds: [],
    });
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setEditingId(r.id);
    setForm({
      nombre: r.nombre,
      descripcion: r.descripcion || '',
      zona: r.zona || '',
      dia_semana: r.dia_semana || 'lunes',
      punto_despacho_id: r.punto_despacho_id || '',
      color_hex: r.color_hex || '#0284c7',
      operarioIds: (r.operarios || []).map((o) => o.id),
      clienteIds: (r.paradas || []).map((p) => p.cliente_id),
    });
    setModalOpen(true);
  };

  const toggleItem = (field, id) => {
    setForm((prev) => {
      const exists = prev[field].includes(id);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((x) => x !== id) : [...prev[field], id],
      };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = {
      nombre: form.nombre,
      descripcion: form.descripcion,
      zona: form.zona,
      dia_semana: form.dia_semana,
      punto_despacho_id: form.punto_despacho_id || null,
      color_hex: form.color_hex,
      operarios: form.operarioIds.map((id, idx) => ({ operario_id: id, es_titular: idx === 0 })),
      clienteIds: form.clienteIds,
    };

    if (editingId) {
      await apiFetch(`/gestion/recorridos/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/gestion/recorridos', { method: 'POST', body: JSON.stringify(payload) });
    }
    setModalOpen(false);
    loadAll();
  };

  const handleOptimize = async (recorrido) => {
    setOptMsg('');
    const res = await apiFetch(`/gestion/recorridos/${recorrido.id}/optimizar`, { method: 'POST' });
    setOptMsg(res.message);
    loadAll();
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
      <div className="ge-section-header">
        <div>
          <h2 style={{ margin: 0 }}>Recorridos</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Configurá rutas habituales, asociá múltiples operarios por recorrido y ordená las paradas de clientes.
          </p>
        </div>
        <div className="ge-section-actions">
          <button type="button" className="ge-btn ge-btn-primary ge-btn-compact-mobile" onClick={openNew} aria-label="Nuevo Recorrido" title="Nuevo Recorrido">
            <Plus size={16} /> <span className="ge-btn-label-full">Nuevo Recorrido</span><span className="ge-btn-label-short">Nuevo</span>
          </button>
        </div>
      </div>

      {optMsg && <div className="ge-badge ge-badge-success" style={{ padding: '10px 14px' }}>{optMsg}</div>}

      <div className="ge-grid-2">
        {recorridos.map((r) => (
          <div
            key={r.id}
            className="ge-card"
            style={{
              borderLeft: `5px solid ${r.color_hex || '#0284c7'}`,
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <div>
                <h3 style={{ margin: 0 }}>{r.nombre}</h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-soft)', marginTop: 2 }}>
                  Zona: {r.zona || '-'} · Día sugerido: <strong style={{ textTransform: 'capitalize' }}>{r.dia_semana}</strong> · Base:{' '}
                  {r.puntoDespacho?.nombre || '-'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="ge-btn ge-btn-sm ge-btn-primary" onClick={() => handleOptimize(r)}>
                  <Sparkles size={14} /> Optimizar Orden
                </button>
                <button type="button" className="ge-btn ge-btn-sm" onClick={() => openEdit(r)}>
                  <Edit size={14} /> Editar
                </button>
              </div>
            </div>

            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-soft)', marginBottom: 6 }}>
                <Users size={13} style={{ verticalAlign: 'middle' }} /> Operarios asignados ({r.operarios?.length || 0}):
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(r.operarios || []).map((op) => (
                  <span key={op.id} className={`ge-badge ${op.RecorridoOperario?.es_titular ? 'ge-badge-success' : 'ge-badge-info'}`}>
                    {op.nombre_completo} {op.RecorridoOperario?.es_titular ? '(Titular)' : '(Suplente)'}
                  </span>
                ))}
              </div>
            </div>

            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-soft)', marginBottom: 4 }}>
                Paradas en orden ({r.paradas?.length || 0}):
              </div>
              <ol style={{ margin: 0, paddingLeft: 18, fontSize: '0.84rem' }}>
                {(r.paradas || []).map((p) => (
                  <li key={p.id}>
                    <strong>{p.cliente?.nombre_completo}</strong> — {p.cliente?.direccion}
                  </li>
                ))}
              </ol>
            </div>

            <div style={{ marginTop: 'auto', paddingTop: 14 }}>
              <RecorridoRouteMap recorrido={r} />
            </div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <div className="ge-modal-backdrop">
          <div className="ge-modal">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{editingId ? 'Editar Recorrido' : 'Nuevo Recorrido'}</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setModalOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSave} style={{ display: 'grid', gap: 12 }}>
              <div className="ge-grid-2" style={{ gap: 10 }}>
                <div>
                  <label className="ge-label">Nombre del recorrido</label>
                  <input className="ge-input" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Zona</label>
                  <input className="ge-input" value={form.zona} onChange={(e) => setForm({ ...form, zona: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Día habitual</label>
                  <select className="ge-select" value={form.dia_semana} onChange={(e) => setForm({ ...form, dia_semana: e.target.value })}>
                    {['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'].map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="ge-label">Punto de despacho</label>
                  <select className="ge-select" value={form.punto_despacho_id} onChange={(e) => setForm({ ...form, punto_despacho_id: e.target.value })}>
                    {puntos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="ge-label">Operarios habilitados para este recorrido (Muchos a Muchos)</label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {operarios.map((op) => {
                    const selected = form.operarioIds.includes(op.id);
                    return (
                      <button
                        key={op.id}
                        type="button"
                        className={`ge-btn ge-btn-sm ${selected ? 'ge-btn-primary' : ''}`}
                        onClick={() => toggleItem('operarioIds', op.id)}
                      >
                        {selected ? '✓ ' : ''}
                        {op.nombre_completo}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="ge-label">Clientes / Paradas del recorrido</label>
                <div style={{ display: 'grid', gap: 6, maxHeight: 190, overflowY: 'auto', padding: 8, border: '1px solid var(--border-color)', borderRadius: 8 }}>
                  {clientes.map((c) => {
                    const checked = form.clienteIds.includes(c.id);
                    const idx = form.clienteIds.indexOf(c.id);
                    return (
                      <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', cursor: 'pointer' }}>
                        <input type="checkbox" checked={checked} onChange={() => toggleItem('clienteIds', c.id)} />
                        <span>
                          {checked ? `#${idx + 1} ` : ''}
                          <strong>{c.nombre_completo}</strong> — {c.direccion}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ge-btn" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="ge-btn ge-btn-primary">
                  Guardar Recorrido
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
