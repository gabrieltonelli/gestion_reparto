import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Plus, QrCode, Edit, RefreshCw, ExternalLink, Download, Search, X, Printer } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { downloadCsv } from '../../utils/exportCsv';
import MapPicker from '../../components/MapPicker';

export default function ClientesPage() {
  const [clientes, setClientes] = useState([]);
  const [planes, setPlanes] = useState([]);
  const [puntos, setPuntos] = useState([]);
  const [q, setQ] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [qrModal, setQrModal] = useState({ open: false, cliente: null, dataUrl: '', portalUrl: '' });
  const [batchQrModal, setBatchQrModal] = useState({ open: false, items: [] });
  const [form, setForm] = useState({
    nombre_completo: '',
    razon_social: '',
    telefono: '',
    email: '',
    direccion: '',
    localidad: '',
    piso_depto: '',
    referencias_entrega: '',
    lat: -34.6037,
    lng: -58.3816,
    dia_reparto_preferido: 'lunes',
    frecuencia_visita: 'semanal',
    plan_id: '',
    punto_despacho_id: '',
    envases_en_comodato: 0,
  });
  const [editingId, setEditingId] = useState(null);

  const loadAll = async (search = q) => {
    const [cRes, pRes, pdRes] = await Promise.all([
      apiFetch(`/gestion/clientes${search ? `?q=${encodeURIComponent(search)}` : ''}`),
      apiFetch('/gestion/planes'),
      apiFetch('/gestion/puntos-despacho'),
    ]);
    setClientes(cRes.clientes || []);
    setPlanes(pRes.planes || []);
    setPuntos(pdRes.puntos || []);
  };

  useEffect(() => {
    loadAll('');
  }, []);

  const openNew = () => {
    setEditingId(null);
    setForm({
      nombre_completo: '',
      razon_social: '',
      telefono: '',
      email: '',
      direccion: '',
      localidad: '',
      piso_depto: '',
      referencias_entrega: '',
      lat: Number(import.meta.env.VITE_DEFAULT_MAP_LAT || -34.6037),
      lng: Number(import.meta.env.VITE_DEFAULT_MAP_LNG || -58.3816),
      dia_reparto_preferido: 'lunes',
      frecuencia_visita: 'semanal',
      plan_id: planes[0]?.id || '',
      punto_despacho_id: puntos[0]?.id || '',
      envases_en_comodato: 0,
    });
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditingId(c.id);
    setForm({
      nombre_completo: c.nombre_completo || '',
      razon_social: c.razon_social || '',
      telefono: c.telefono || '',
      email: c.email || '',
      direccion: c.direccion || '',
      localidad: c.localidad || '',
      piso_depto: c.piso_depto || '',
      referencias_entrega: c.referencias_entrega || '',
      lat: Number(c.lat),
      lng: Number(c.lng),
      dia_reparto_preferido: c.dia_reparto_preferido || 'lunes',
      frecuencia_visita: c.frecuencia_visita || 'semanal',
      plan_id: c.plan_id || '',
      punto_despacho_id: c.punto_despacho_id || '',
      envases_en_comodato: c.envases_en_comodato || 0,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      plan_id: form.plan_id || null,
      punto_despacho_id: form.punto_despacho_id || null,
      envases_en_comodato: Number(form.envases_en_comodato || 0),
    };
    if (editingId) {
      await apiFetch(`/gestion/clientes/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/gestion/clientes', { method: 'POST', body: JSON.stringify(payload) });
    }
    setModalOpen(false);
    loadAll();
  };

  const openQrModal = async (cliente) => {
    const portalUrl = `${window.location.origin}/cliente/${cliente.qr_token}`;
    const dataUrl = await QRCode.toDataURL(portalUrl, { width: 260, margin: 2 });
    setQrModal({ open: true, cliente, dataUrl, portalUrl });
  };

  const regenerateQr = async (cliente) => {
    const res = await apiFetch(`/gestion/clientes/${cliente.id}/regenerar-qr`, { method: 'POST' });
    await loadAll();
    openQrModal(res.cliente);
  };

  const openBatchQr = async () => {
    const items = await Promise.all(
      clientes.map(async (c) => {
        const url = `${window.location.origin}/cliente/${c.qr_token}`;
        const dataUrl = await QRCode.toDataURL(url, { width: 170, margin: 1 });
        return { cliente: c, dataUrl, url };
      })
    );
    setBatchQrModal({ open: true, items });
  };

  const handleExportCsv = () => {
    downloadCsv(
      `clientes-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Codigo', 'Nombre', 'Telefono', 'Email', 'Direccion', 'Localidad', 'Plan', 'Saldo Cta Cte', 'Envases Comodato'],
      clientes.map((c) => [
        c.codigo_cliente,
        c.nombre_completo,
        c.telefono || '',
        c.email || '',
        `${c.direccion} ${c.piso_depto || ''}`.trim(),
        c.localidad || '',
        c.plan?.nombre || 'Sin plan',
        c.saldo_cuenta_corriente,
        c.envases_en_comodato,
      ])
    );
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0 }}>Cartera de Clientes y Credenciales QR</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Administración de domicilios, planes asignados y código QR único por cliente.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="ge-btn" onClick={handleExportCsv}>
            <Download size={16} /> Exportar CSV
          </button>
          <button type="button" className="ge-btn" onClick={openBatchQr}>
            <Printer size={16} /> Imprimir Etiquetas QR
          </button>
          <button type="button" className="ge-btn ge-btn-primary" onClick={openNew}>
            <Plus size={16} /> Nuevo Cliente
          </button>
        </div>
      </div>

      <div className="ge-card" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <Search size={18} color="var(--text-soft)" />
        <input
          className="ge-input"
          placeholder="Buscar por nombre, código o dirección..."
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            loadAll(e.target.value);
          }}
        />
      </div>

      <div className="ge-card">
        <div className="ge-table-wrap">
          <table className="ge-table">
            <thead>
              <tr>
                <th>Código</th>
                <th>Cliente</th>
                <th>Dirección</th>
                <th>Plan</th>
                <th>Saldo</th>
                <th>Envases</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {clientes.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.codigo_cliente}</strong></td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{c.nombre_completo}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>{c.telefono || c.email}</div>
                  </td>
                  <td>
                    {c.direccion} {c.piso_depto ? `(${c.piso_depto})` : ''}
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>{c.localidad}</div>
                  </td>
                  <td>{c.plan?.nombre || <span style={{ color: 'var(--text-soft)' }}>Sin plan</span>}</td>
                  <td>
                    <span className={`ge-badge ${Number(c.saldo_cuenta_corriente) > 0 ? 'ge-badge-warning' : 'ge-badge-success'}`}>
                      ${Number(c.saldo_cuenta_corriente).toLocaleString('es-AR')}
                    </span>
                  </td>
                  <td>{c.envases_en_comodato}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="ge-btn ge-btn-sm ge-btn-primary" onClick={() => openQrModal(c)}>
                        <QrCode size={14} /> QR
                      </button>
                      <button type="button" className="ge-btn ge-btn-sm" onClick={() => openEdit(c)}>
                        <Edit size={14} /> Editar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="ge-modal-backdrop">
          <div className="ge-modal">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{editingId ? 'Editar Cliente' : 'Nuevo Cliente'}</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'grid', gap: 10 }}>
              <div className="ge-grid-2" style={{ gap: 10 }}>
                <div>
                  <label className="ge-label">Nombre completo / Comercio</label>
                  <input className="ge-input" required value={form.nombre_completo} onChange={(e) => setForm({ ...form, nombre_completo: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Teléfono</label>
                  <input className="ge-input" value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Email</label>
                  <input type="email" className="ge-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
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
                  <label className="ge-label">Piso / Depto</label>
                  <input className="ge-input" value={form.piso_depto} onChange={(e) => setForm({ ...form, piso_depto: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Plan asignado</label>
                  <select className="ge-select" value={form.plan_id} onChange={(e) => setForm({ ...form, plan_id: e.target.value })}>
                    <option value="">-- Sin plan --</option>
                    {planes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="ge-label">Punto de despacho</label>
                  <select className="ge-select" value={form.punto_despacho_id} onChange={(e) => setForm({ ...form, punto_despacho_id: e.target.value })}>
                    <option value="">-- Seleccionar --</option>
                    {puntos.map((pd) => (
                      <option key={pd.id} value={pd.id}>
                        {pd.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <MapPicker lat={form.lat} lng={form.lng} onSelect={(lat, lng) => setForm({ ...form, lat, lng })} height={210} />

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                <button type="button" className="ge-btn" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="ge-btn ge-btn-primary">
                  Guardar Cliente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {qrModal.open && qrModal.cliente && (
        <div className="ge-modal-backdrop" role="dialog" aria-modal="true" aria-label="Código QR del Cliente">
          <div className="ge-modal" style={{ maxWidth: 420, textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>QR Único de Cliente</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setQrModal({ open: false, cliente: null, dataUrl: '', portalUrl: '' })}>
                <X size={16} />
              </button>
            </div>
            <p style={{ marginBottom: 6 }}>
              <strong>{qrModal.cliente.nombre_completo}</strong> ({qrModal.cliente.codigo_cliente})
            </p>
            <img src={qrModal.dataUrl} alt={`QR ${qrModal.cliente.codigo_cliente}`} style={{ borderRadius: 12, border: '1px solid var(--border-color)' }} />
            <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)', wordBreak: 'break-all', margin: '10px 0' }}>
              {qrModal.portalUrl}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              <a href={qrModal.dataUrl} download={`${qrModal.cliente.codigo_cliente}-qr.png`} className="ge-btn ge-btn-sm ge-btn-primary">
                <Download size={14} /> Descargar PNG
              </a>
              <a href={`/cliente/${qrModal.cliente.qr_token}`} target="_blank" rel="noreferrer" className="ge-btn ge-btn-sm">
                <ExternalLink size={14} /> Abrir App Cliente
              </a>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => regenerateQr(qrModal.cliente)}>
                <RefreshCw size={14} /> Regenerar Token
              </button>
            </div>
          </div>
        </div>
      )}

      {batchQrModal.open && (
        <div className="ge-modal-backdrop" role="dialog" aria-modal="true" aria-label="Etiquetas QR para imprimir">
          <div className="ge-modal" style={{ maxWidth: 820 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>Etiquetas QR para Dispensers y Domicilios ({batchQrModal.items.length})</h3>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="ge-btn ge-btn-sm ge-btn-primary" onClick={() => window.print()}>
                  <Printer size={14} /> Imprimir
                </button>
                <button type="button" className="ge-btn ge-btn-sm" onClick={() => setBatchQrModal({ open: false, items: [] })}>
                  <X size={16} />
                </button>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
              {batchQrModal.items.map(({ cliente, dataUrl }) => (
                <div
                  key={cliente.id}
                  style={{
                    border: '1px dashed var(--border-color)',
                    borderRadius: 10,
                    padding: 12,
                    textAlign: 'center',
                    background: '#ffffff',
                    color: '#0f172a',
                  }}
                >
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0284c7' }}>GESTIÓN DE ENTREGAS · PEDIDOS Y RECLAMOS</div>
                  <img src={dataUrl} alt={`QR ${cliente.codigo_cliente}`} style={{ width: 140, height: 140, margin: '6px auto' }} />
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{cliente.nombre_completo}</div>
                  <div style={{ fontSize: '0.75rem', color: '#475569' }}>
                    {cliente.codigo_cliente} · {cliente.direccion}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
