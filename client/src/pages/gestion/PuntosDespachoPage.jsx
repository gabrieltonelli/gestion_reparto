import React, { useEffect, useState } from 'react';
import { Plus, Edit, Trash2, X } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import MapPicker from '../../components/MapPicker';

export default function PuntosDespachoPage() {
  const [puntos, setPuntos] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    nombre: '',
    direccion: '',
    localidad: '',
    telefono: '',
    horario_atencion: '',
    lat: -34.6037,
    lng: -58.3816,
    es_principal: false,
  });

  const load = async () => {
    const res = await apiFetch('/gestion/puntos-despacho');
    setPuntos(res.puntos || []);
  };

  useEffect(() => {
    load();
  }, []);

  const openNew = () => {
    setEditingId(null);
    setForm({ nombre: '', direccion: '', localidad: '', telefono: '', horario_atencion: '', lat: -34.6037, lng: -58.3816, es_principal: false });
    setModalOpen(true);
  };

  const openEdit = (p) => {
    setEditingId(p.id);
    setForm({
      nombre: p.nombre,
      direccion: p.direccion,
      localidad: p.localidad || '',
      telefono: p.telefono || '',
      horario_atencion: p.horario_atencion || '',
      lat: Number(p.lat),
      lng: Number(p.lng),
      es_principal: Boolean(p.es_principal),
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (editingId) {
      await apiFetch(`/gestion/puntos-despacho/${editingId}`, { method: 'PUT', body: JSON.stringify(form) });
    } else {
      await apiFetch('/gestion/puntos-despacho', { method: 'POST', body: JSON.stringify(form) });
    }
    setModalOpen(false);
    load();
  };

  const handleDelete = async (id) => {
    await apiFetch(`/gestion/puntos-despacho/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="ge-section-header">
        <div>
          <h2 style={{ margin: 0 }}>Puntos de Despacho y Bases</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Plantas, depósitos y bases logísticas desde donde parten los repartidores.
          </p>
        </div>
        <div className="ge-section-actions">
          <button type="button" className="ge-btn ge-btn-primary ge-btn-compact-mobile" onClick={openNew} aria-label="Nuevo Punto" title="Nuevo Punto">
            <Plus size={16} /> <span className="ge-btn-label-full">Nuevo Punto</span><span className="ge-btn-label-short">Nuevo</span>
          </button>
        </div>
      </div>

      <div className="ge-grid-2">
        {puntos.map((p) => (
          <div key={p.id} className="ge-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h3 style={{ margin: 0 }}>{p.nombre}</h3>
                {p.es_principal && <span className="ge-badge ge-badge-success">Base Principal</span>}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="ge-btn ge-btn-sm" onClick={() => openEdit(p)}>
                  <Edit size={14} />
                </button>
                <button type="button" className="ge-btn ge-btn-sm" onClick={() => handleDelete(p.id)}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <p style={{ margin: '8px 0 4px', fontSize: '0.9rem' }}>{p.direccion} · {p.localidad}</p>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-soft)' }}>
              Tel: {p.telefono || '-'} · Horario: {p.horario_atencion || '-'}
            </div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <div className="ge-modal-backdrop">
          <div className="ge-modal">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{editingId ? 'Editar Punto de Despacho' : 'Nuevo Punto de Despacho'}</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'grid', gap: 10 }}>
              <div className="ge-grid-2" style={{ gap: 10 }}>
                <div>
                  <label className="ge-label">Nombre</label>
                  <input className="ge-input" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Dirección</label>
                  <input className="ge-input" required value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Localidad</label>
                  <input className="ge-input" value={form.localidad} onChange={(e) => setForm({ ...form, localidad: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Horario</label>
                  <input className="ge-input" value={form.horario_atencion} onChange={(e) => setForm({ ...form, horario_atencion: e.target.value })} />
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.88rem' }}>
                <input type="checkbox" checked={form.es_principal} onChange={(e) => setForm({ ...form, es_principal: e.target.checked })} />
                Marcar como base principal
              </label>
              <MapPicker lat={form.lat} lng={form.lng} onSelect={(lat, lng) => setForm({ ...form, lat, lng })} height={210} />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ge-btn" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="ge-btn ge-btn-primary">
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
