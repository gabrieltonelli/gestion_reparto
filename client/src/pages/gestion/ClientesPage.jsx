import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Plus,
  QrCode,
  Edit,
  RefreshCw,
  ExternalLink,
  FileSpreadsheet,
  Search,
  X,
  Printer,
  Layers,
  Pause,
  Play,
  Trash2,
  Calendar,
  Package,
  Tag,
  Clock,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { downloadExcel } from '../../utils/exportExcel';
import MapPicker from '../../components/MapPicker';

export default function ClientesPage() {
  const [clientes, setClientes] = useState([]);
  const [planes, setPlanes] = useState([]);
  const [productos, setProductos] = useState([]);
  const [puntos, setPuntos] = useState([]);
  const [q, setQ] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [qrModal, setQrModal] = useState({ open: false, cliente: null, dataUrl: '', portalUrl: '' });
  const [batchQrModal, setBatchQrModal] = useState({ open: false, items: [] });
  const [asigModal, setAsigModal] = useState({
    open: false,
    cliente: null,
    asignaciones: [],
    loading: false,
    saving: false,
    error: '',
    tipo: 'plan',
    plan_id: '',
    producto_id: '',
    cantidad: 1,
    pausado_hasta: '',
    fecha_vencimiento: '',
    notas: '',
    editingAsigId: null,
    editDraft: null,
  });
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
    const [cRes, pRes, prRes, pdRes] = await Promise.all([
      apiFetch(`/gestion/clientes${search ? `?q=${encodeURIComponent(search)}` : ''}`),
      apiFetch('/gestion/planes'),
      apiFetch('/gestion/productos'),
      apiFetch('/gestion/puntos-despacho'),
    ]);
    setClientes(cRes.clientes || []);
    setPlanes(pRes.planes || []);
    setProductos(prRes.productos || []);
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

  const handleExportExcel = () => {
    downloadExcel(
      `clientes-${new Date().toISOString().slice(0, 10)}.xlsx`,
      ['Código', 'Nombre', 'Teléfono', 'Email', 'Dirección', 'Localidad', 'Planes y Productos', 'Saldo Cta Cte', 'Envases Comodato'],
      clientes.map((c) => {
        const asigs = c.asignaciones || [];
        const resumenAsigs =
          asigs.length > 0
            ? asigs
                .map((a) => {
                  const nombre = a.tipo === 'plan' ? a.plan?.nombre : a.producto?.nombre;
                  return `${nombre || a.tipo} x${a.cantidad} (${a.estado_efectivo})`;
                })
                .join(' | ')
            : c.plan?.nombre || 'Sin asignaciones';
        return [
          c.codigo_cliente,
          c.nombre_completo,
          c.telefono || '',
          c.email || '',
          `${c.direccion} ${c.piso_depto || ''}`.trim(),
          c.localidad || '',
          resumenAsigs,
          Number(c.saldo_cuenta_corriente || 0),
          Number(c.envases_en_comodato || 0),
        ];
      }),
      { sheetName: 'Clientes' }
    );
  };

  const openAsigModal = async (cliente) => {
    setAsigModal({
      open: true,
      cliente,
      asignaciones: cliente.asignaciones || [],
      loading: true,
      saving: false,
      error: '',
      tipo: 'plan',
      plan_id: planes[0]?.id || '',
      producto_id: productos[0]?.id || '',
      cantidad: 1,
      pausado_hasta: '',
      fecha_vencimiento: '',
      notas: '',
      editingAsigId: null,
      editDraft: null,
    });
    try {
      const res = await apiFetch(`/gestion/clientes/${cliente.id}/asignaciones`);
      setAsigModal((prev) => ({
        ...prev,
        asignaciones: res.asignaciones || [],
        loading: false,
      }));
    } catch (err) {
      setAsigModal((prev) => ({ ...prev, loading: false, error: err.message }));
    }
  };

  const refreshAsignacionesModal = async (clienteId) => {
    const [res] = await Promise.all([
      apiFetch(`/gestion/clientes/${clienteId}/asignaciones`),
      loadAll(),
    ]);
    setAsigModal((prev) => ({
      ...prev,
      asignaciones: res.asignaciones || [],
      saving: false,
      error: '',
    }));
  };

  const handleAddAsignacion = async (e) => {
    e.preventDefault();
    if (!asigModal.cliente) return;
    setAsigModal((prev) => ({ ...prev, saving: true, error: '' }));
    try {
      const payload = {
        tipo: asigModal.tipo,
        plan_id: asigModal.tipo === 'plan' ? asigModal.plan_id : null,
        producto_id: asigModal.tipo === 'producto' ? asigModal.producto_id : null,
        cantidad: Math.max(1, Number(asigModal.cantidad || 1)),
        pausado_hasta: asigModal.pausado_hasta || null,
        fecha_vencimiento: asigModal.fecha_vencimiento || null,
        notas: asigModal.notas || null,
      };
      await apiFetch(`/gestion/clientes/${asigModal.cliente.id}/asignaciones`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await refreshAsignacionesModal(asigModal.cliente.id);
      setAsigModal((prev) => ({
        ...prev,
        cantidad: 1,
        pausado_hasta: '',
        fecha_vencimiento: '',
        notas: '',
      }));
    } catch (err) {
      setAsigModal((prev) => ({ ...prev, saving: false, error: err.message }));
    }
  };

  const startEditAsig = (a) => {
    setAsigModal((prev) => ({
      ...prev,
      editingAsigId: a.id,
      error: '',
      editDraft: {
        cantidad: a.cantidad || 1,
        pausado_hasta: a.pausado_hasta || '',
        fecha_vencimiento: a.fecha_vencimiento || '',
        activo: a.activo !== false,
        notas: a.notas || '',
      },
    }));
  };

  const handleSaveAsigEdit = async (asigId) => {
    if (!asigModal.cliente || !asigModal.editDraft) return;
    setAsigModal((prev) => ({ ...prev, saving: true, error: '' }));
    try {
      await apiFetch(`/gestion/clientes/${asigModal.cliente.id}/asignaciones/${asigId}`, {
        method: 'PUT',
        body: JSON.stringify({
          cantidad: Math.max(1, Number(asigModal.editDraft.cantidad || 1)),
          pausado_hasta: asigModal.editDraft.pausado_hasta || null,
          fecha_vencimiento: asigModal.editDraft.fecha_vencimiento || null,
          activo: Boolean(asigModal.editDraft.activo),
          notas: asigModal.editDraft.notas || null,
        }),
      });
      setAsigModal((prev) => ({ ...prev, editingAsigId: null, editDraft: null }));
      await refreshAsignacionesModal(asigModal.cliente.id);
    } catch (err) {
      setAsigModal((prev) => ({ ...prev, saving: false, error: err.message }));
    }
  };

  const handleResumeAsig = async (asig) => {
    if (!asigModal.cliente) return;
    setAsigModal((prev) => ({ ...prev, saving: true, error: '' }));
    try {
      await apiFetch(`/gestion/clientes/${asigModal.cliente.id}/asignaciones/${asig.id}`, {
        method: 'PUT',
        body: JSON.stringify({ pausado_hasta: null }),
      });
      await refreshAsignacionesModal(asigModal.cliente.id);
    } catch (err) {
      setAsigModal((prev) => ({ ...prev, saving: false, error: err.message }));
    }
  };

  const handleDeleteAsig = async (asig) => {
    if (!asigModal.cliente) return;
    setAsigModal((prev) => ({ ...prev, saving: true, error: '' }));
    try {
      await apiFetch(`/gestion/clientes/${asigModal.cliente.id}/asignaciones/${asig.id}`, {
        method: 'DELETE',
      });
      if (asigModal.editingAsigId === asig.id) {
        setAsigModal((prev) => ({ ...prev, editingAsigId: null, editDraft: null }));
      }
      await refreshAsignacionesModal(asigModal.cliente.id);
    } catch (err) {
      setAsigModal((prev) => ({ ...prev, saving: false, error: err.message }));
    }
  };

  const renderStatusBadge = (estado) => {
    const map = {
      activo: 'ge-badge-success',
      pausado: 'ge-badge-warning',
      vencido: 'ge-badge-danger',
      programado: 'ge-badge-info',
      inactivo: '',
    };
    const cls = map[estado] || '';
    return (
      <span
        className={`ge-badge ${cls}`}
        style={!cls ? { background: 'var(--bg-subtle)', color: 'var(--text-soft)' } : undefined}
      >
        {estado}
      </span>
    );
  };

  const renderVencimientoOrigen = (a) => {
    if (!a.vencimiento_efectivo) return null;
    if (a.origen_vencimiento === 'plan') {
      return a.fecha_vencimiento
        ? '(vigencia del plan — se cumple primero)'
        : '(vigencia del plan)';
    }
    if (a.origen_vencimiento === 'asignacion') {
      return a.plan?.vigente_hasta
        ? '(vencimiento propio — se cumple primero)'
        : '(vencimiento propio)';
    }
    if (a.origen_vencimiento === 'ambos') {
      return '(plan y asignación coinciden)';
    }
    return '';
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="ge-section-header">
        <div>
          <h2 style={{ margin: 0 }}>Clientes</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Administración de domicilios, planes asignados y código QR único por cliente.
          </p>
        </div>
        <div className="ge-section-actions">
          <button type="button" className="ge-btn ge-btn-icon-mobile" onClick={handleExportExcel} aria-label="Exportar Excel" title="Exportar Excel">
            <FileSpreadsheet size={16} /> <span className="ge-btn-label-hide">Exportar Excel</span>
          </button>
          <button type="button" className="ge-btn ge-btn-icon-mobile" onClick={openBatchQr} aria-label="Imprimir Etiquetas QR" title="Imprimir Etiquetas QR">
            <Printer size={16} /> <span className="ge-btn-label-hide">Imprimir Etiquetas QR</span>
          </button>
          <button type="button" className="ge-btn ge-btn-primary ge-btn-compact-mobile" onClick={openNew} aria-label="Nuevo Cliente" title="Nuevo Cliente">
            <Plus size={16} /> <span className="ge-btn-label-full">Nuevo Cliente</span><span className="ge-btn-label-short">Nuevo</span>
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

      <div className="ge-card ge-card-table-cards">
        <div className="ge-table-wrap ge-table-wrap-cards">
          <table className="ge-table ge-table-cards">
            <thead>
              <tr>
                <th>Código</th>
                <th>Cliente</th>
                <th>Dirección</th>
                <th>Planes y Productos</th>
                <th>Saldo</th>
                <th>Envases</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {clientes.map((c) => (
                <tr key={c.id}>
                  <td data-label="Código"><strong>{c.codigo_cliente}</strong></td>
                  <td data-label="Cliente">
                    <div>
                      <div style={{ fontWeight: 600 }}>{c.nombre_completo}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>{c.telefono || c.email}</div>
                    </div>
                  </td>
                  <td data-label="Dirección">
                    <div>
                      {c.direccion} {c.piso_depto ? `(${c.piso_depto})` : ''}
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>{c.localidad}</div>
                    </div>
                  </td>
                  <td data-label="Planes y Productos">
                    {(() => {
                      const asigs = c.asignaciones || [];
                      if (asigs.length === 0) {
                        return c.plan?.nombre || <span style={{ color: 'var(--text-soft)' }}>Sin asignaciones</span>;
                      }
                      const planesActivos = asigs.filter((a) => a.tipo === 'plan' && a.estado_efectivo === 'activo').length;
                      const prodActivos = asigs.filter((a) => a.tipo === 'producto' && a.estado_efectivo === 'activo').length;
                      const pausados = asigs.filter((a) => a.estado_efectivo === 'pausado').length;
                      const vencidos = asigs.filter((a) => a.estado_efectivo === 'vencido').length;
                      return (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                          {planesActivos > 0 && (
                            <span className="ge-badge ge-badge-info">
                              {planesActivos} {planesActivos === 1 ? 'plan' : 'planes'}
                            </span>
                          )}
                          {prodActivos > 0 && (
                            <span className="ge-badge ge-badge-success">
                              {prodActivos} {prodActivos === 1 ? 'prod.' : 'prods.'}
                            </span>
                          )}
                          {pausados > 0 && (
                            <span className="ge-badge ge-badge-warning">
                              {pausados} {pausados === 1 ? 'pausado' : 'pausados'}
                            </span>
                          )}
                          {vencidos > 0 && (
                            <span className="ge-badge ge-badge-danger">
                              {vencidos} {vencidos === 1 ? 'vencido' : 'vencidos'}
                            </span>
                          )}
                          {planesActivos === 0 && prodActivos === 0 && pausados === 0 && vencidos === 0 && (
                            <span style={{ color: 'var(--text-soft)', fontSize: '0.8rem' }}>{asigs.length} inactivas</span>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                  <td data-label="Saldo">
                    <span className={`ge-badge ${Number(c.saldo_cuenta_corriente) > 0 ? 'ge-badge-warning' : 'ge-badge-success'}`}>
                      ${Number(c.saldo_cuenta_corriente).toLocaleString('es-AR')}
                    </span>
                  </td>
                  <td data-label="Envases">{c.envases_en_comodato}</td>
                  <td className="ge-td-actions">
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="ge-btn ge-btn-sm ge-btn-primary" onClick={() => openQrModal(c)}>
                        <QrCode size={14} /> QR
                      </button>
                      <button type="button" className="ge-btn ge-btn-sm" onClick={() => openAsigModal(c)}>
                        <Layers size={14} /> Planes / Prod.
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

      {asigModal.open && asigModal.cliente && (
        <div className="ge-modal-backdrop" role="dialog" aria-modal="true" aria-label="Planes y productos del cliente">
          <div className="ge-modal" style={{ maxWidth: 800 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0 }}>Planes y Productos Asignados</h3>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-soft)', marginTop: 2 }}>
                  <strong>{asigModal.cliente.nombre_completo}</strong> ({asigModal.cliente.codigo_cliente})
                </div>
              </div>
              <button
                type="button"
                className="ge-btn ge-btn-sm"
                aria-label="Cerrar modal de asignaciones"
                onClick={() => setAsigModal((prev) => ({ ...prev, open: false, cliente: null }))}
              >
                <X size={16} />
              </button>
            </div>

            {asigModal.error && (
              <div
                style={{
                  background: 'var(--danger-soft)',
                  color: 'var(--danger)',
                  padding: '8px 12px',
                  borderRadius: 8,
                  marginBottom: 12,
                  fontSize: '0.84rem',
                  fontWeight: 600,
                }}
              >
                {asigModal.error}
              </div>
            )}

            <form
              onSubmit={handleAddAsignacion}
              style={{
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-color)',
                borderRadius: 12,
                padding: 14,
                marginBottom: 16,
                display: 'grid',
                gap: 10,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Agregar Plan o Producto</div>
              <div className="ge-grid-2" style={{ gap: 10 }}>
                <div>
                  <label className="ge-label">Tipo de asignación</label>
                  <select
                    className="ge-select"
                    aria-label="Tipo de asignación"
                    value={asigModal.tipo}
                    onChange={(e) => setAsigModal((prev) => ({ ...prev, tipo: e.target.value }))}
                  >
                    <option value="plan">Plan / Promoción (permite repetir)</option>
                    <option value="producto">Producto individual</option>
                  </select>
                </div>

                {asigModal.tipo === 'plan' ? (
                  <div>
                    <label className="ge-label">Plan / Promoción</label>
                    <select
                      className="ge-select"
                      aria-label="Plan o Producto"
                      required
                      value={asigModal.plan_id}
                      onChange={(e) => setAsigModal((prev) => ({ ...prev, plan_id: e.target.value }))}
                    >
                      <option value="">-- Seleccionar plan --</option>
                      {planes.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nombre} (${Number(p.precio || 0).toLocaleString('es-AR')})
                          {p.vigente_hasta ? ` · Vigencia plan: ${p.vigente_hasta}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="ge-label">Producto</label>
                    <select
                      className="ge-select"
                      aria-label="Plan o Producto"
                      required
                      value={asigModal.producto_id}
                      onChange={(e) => setAsigModal((prev) => ({ ...prev, producto_id: e.target.value }))}
                    >
                      <option value="">-- Seleccionar producto --</option>
                      {productos.map((pr) => (
                        <option key={pr.id} value={pr.id}>
                          {pr.nombre} ({pr.sku}) · ${Number(pr.precio_unitario || 0).toLocaleString('es-AR')}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="ge-label">Cantidad</label>
                  <input
                    type="number"
                    min="1"
                    required
                    className="ge-input"
                    aria-label="Cantidad"
                    value={asigModal.cantidad}
                    onChange={(e) => setAsigModal((prev) => ({ ...prev, cantidad: e.target.value }))}
                  />
                </div>

                <div>
                  <label className="ge-label">Pausar hasta (opcional)</label>
                  <input
                    type="date"
                    className="ge-input"
                    aria-label="Pausar hasta"
                    value={asigModal.pausado_hasta}
                    onChange={(e) => setAsigModal((prev) => ({ ...prev, pausado_hasta: e.target.value }))}
                  />
                </div>

                <div>
                  <label className="ge-label">Vencimiento propio (opcional)</label>
                  <input
                    type="date"
                    className="ge-input"
                    aria-label="Vencimiento propio"
                    value={asigModal.fecha_vencimiento}
                    onChange={(e) => setAsigModal((prev) => ({ ...prev, fecha_vencimiento: e.target.value }))}
                  />
                  <div style={{ fontSize: '0.73rem', color: 'var(--text-soft)', marginTop: 4 }}>
                    Si el plan ya posee fecha de vigencia, regirá la fecha que se cumpla primero.
                  </div>
                </div>

                <div>
                  <label className="ge-label">Notas (opcional)</label>
                  <input
                    type="text"
                    className="ge-input"
                    aria-label="Notas de asignación"
                    placeholder="Ej: Segundo dispenser en planta alta"
                    value={asigModal.notas}
                    onChange={(e) => setAsigModal((prev) => ({ ...prev, notas: e.target.value }))}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="ge-btn ge-btn-primary" disabled={asigModal.saving}>
                  <Plus size={15} /> {asigModal.saving ? 'Guardando...' : 'Asignar'}
                </button>
              </div>
            </form>

            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                Historial y Asignaciones Vigentes ({asigModal.asignaciones.length})
              </div>

              {asigModal.loading ? (
                <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-soft)' }}>Cargando asignaciones...</div>
              ) : asigModal.asignaciones.length === 0 ? (
                <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-soft)', border: '1px dashed var(--border-color)', borderRadius: 10 }}>
                  Este cliente aún no tiene planes ni productos asignados.
                </div>
              ) : (
                asigModal.asignaciones.map((a) => {
                  const isPlan = a.tipo === 'plan';
                  const itemNombre = isPlan ? a.plan?.nombre || 'Plan eliminado' : a.producto?.nombre || 'Producto eliminado';
                  const isEditing = asigModal.editingAsigId === a.id && asigModal.editDraft;
                  return (
                    <div
                      key={a.id}
                      data-testid="asignacion-item"
                      style={{
                        border: '1px solid var(--border-color)',
                        borderRadius: 10,
                        padding: 12,
                        display: 'grid',
                        gap: 8,
                        background: 'var(--bg-surface)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ display: 'grid', gap: 4 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span className={`ge-badge ${isPlan ? 'ge-badge-info' : 'ge-badge-success'}`}>
                              {isPlan ? <Tag size={12} /> : <Package size={12} />} {isPlan ? 'Plan' : 'Producto'}
                            </span>
                            <strong style={{ fontSize: '0.94rem' }}>{itemNombre}</strong>
                            <span className="ge-badge" style={{ background: 'var(--bg-subtle)', color: 'var(--text-main)' }}>
                              x{a.cantidad}
                            </span>
                            {renderStatusBadge(a.estado_efectivo)}
                          </div>

                          <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)', display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Clock size={12} /> Asignado: {a.asignado_at ? new Date(a.asignado_at).toLocaleString('es-AR') : '-'}
                              {a.asignadoPor?.nombre_completo ? ` (${a.asignadoPor.nombre_completo})` : ''}
                            </span>
                            {a.pausado_hasta && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--warning)', fontWeight: 600 }}>
                                <Pause size={12} /> Pausado hasta: {a.pausado_hasta}
                              </span>
                            )}
                            {a.vencimiento_efectivo && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <Calendar size={12} />
                                <strong>Vence: {a.vencimiento_efectivo}</strong> {renderVencimientoOrigen(a)}
                              </span>
                            )}
                          </div>

                          {isPlan && a.plan?.vigente_hasta && a.fecha_vencimiento && (
                            <div style={{ fontSize: '0.74rem', color: 'var(--text-soft)' }}>
                              Vigencia del plan: {a.plan.vigente_hasta} · Vencimiento propio: {a.fecha_vencimiento}
                            </div>
                          )}

                          {a.notas && (
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              Nota: {a.notas}
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {a.pausado_hasta && (
                            <button
                              type="button"
                              className="ge-btn ge-btn-sm ge-btn-success"
                              disabled={asigModal.saving}
                              onClick={() => handleResumeAsig(a)}
                            >
                              <Play size={13} /> Reanudar
                            </button>
                          )}
                          <button
                            type="button"
                            className="ge-btn ge-btn-sm"
                            onClick={() => (isEditing ? setAsigModal((p) => ({ ...p, editingAsigId: null, editDraft: null })) : startEditAsig(a))}
                          >
                            <Pause size={13} /> Pausar / Editar
                          </button>
                          <button
                            type="button"
                            className="ge-btn ge-btn-sm ge-btn-danger"
                            aria-label="Eliminar asignación"
                            disabled={asigModal.saving}
                            onClick={() => handleDeleteAsig(a)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div
                          style={{
                            borderTop: '1px solid var(--border-color)',
                            paddingTop: 10,
                            marginTop: 4,
                            display: 'grid',
                            gap: 8,
                          }}
                        >
                          <div className="ge-grid-2" style={{ gap: 8 }}>
                            <div>
                              <label className="ge-label">Cantidad</label>
                              <input
                                type="number"
                                min="1"
                                className="ge-input"
                                aria-label="Editar cantidad"
                                value={asigModal.editDraft.cantidad}
                                onChange={(e) =>
                                  setAsigModal((p) => ({
                                    ...p,
                                    editDraft: { ...p.editDraft, cantidad: e.target.value },
                                  }))
                                }
                              />
                            </div>
                            <div>
                              <label className="ge-label">Pausar hasta fecha</label>
                              <input
                                type="date"
                                className="ge-input"
                                aria-label="Editar pausado hasta"
                                value={asigModal.editDraft.pausado_hasta}
                                onChange={(e) =>
                                  setAsigModal((p) => ({
                                    ...p,
                                    editDraft: { ...p.editDraft, pausado_hasta: e.target.value },
                                  }))
                                }
                              />
                            </div>
                            <div>
                              <label className="ge-label">Vencimiento propio</label>
                              <input
                                type="date"
                                className="ge-input"
                                aria-label="Editar vencimiento"
                                value={asigModal.editDraft.fecha_vencimiento}
                                onChange={(e) =>
                                  setAsigModal((p) => ({
                                    ...p,
                                    editDraft: { ...p.editDraft, fecha_vencimiento: e.target.value },
                                  }))
                                }
                              />
                            </div>
                            <div>
                              <label className="ge-label">Notas</label>
                              <input
                                type="text"
                                className="ge-input"
                                aria-label="Editar notas"
                                value={asigModal.editDraft.notas}
                                onChange={(e) =>
                                  setAsigModal((p) => ({
                                    ...p,
                                    editDraft: { ...p.editDraft, notas: e.target.value },
                                  }))
                                }
                              />
                            </div>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={asigModal.editDraft.activo}
                                onChange={(e) =>
                                  setAsigModal((p) => ({
                                    ...p,
                                    editDraft: { ...p.editDraft, activo: e.target.checked },
                                  }))
                                }
                              />
                              Asignación activa
                            </label>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                type="button"
                                className="ge-btn ge-btn-sm"
                                onClick={() => setAsigModal((p) => ({ ...p, editingAsigId: null, editDraft: null }))}
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                className="ge-btn ge-btn-sm ge-btn-primary"
                                disabled={asigModal.saving}
                                onClick={() => handleSaveAsigEdit(a.id)}
                              >
                                Guardar cambios
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
