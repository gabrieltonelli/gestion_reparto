import React, { useEffect, useMemo, useState } from 'react';
import { Wallet, Mail, PlusCircle, X, FileSpreadsheet, Receipt, ChevronRight, Search } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { downloadExcel } from '../../utils/exportExcel';

export default function CuentaCorrientePage() {
  const [clientes, setClientes] = useState([]);
  const [selected, setSelected] = useState(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [movimientos, setMovimientos] = useState([]);
  const [payModal, setPayModal] = useState(false);
  const [form, setForm] = useState({ tipo: 'pago', monto: '', forma_pago: 'efectivo', comprobante_ref: '', anotaciones: '' });
  const [statusMsg, setStatusMsg] = useState('');
  const [modalMsg, setModalMsg] = useState('');
  const [search, setSearch] = useState('');
  const [periodoAbono, setPeriodoAbono] = useState(new Date().toISOString().slice(0, 7));

  const loadClientes = async () => {
    const res = await apiFetch('/cuenta-corriente/clientes');
    setClientes(res.clientes || []);
  };

  const refreshClienteDetail = async (clienteId) => {
    const res = await apiFetch(`/cuenta-corriente/clientes/${clienteId}/movimientos`);
    setSelected(res.cliente);
    setMovimientos(res.movimientos || []);
  };

  const openClienteDetail = async (cliente) => {
    setSelected(cliente);
    setDetailModalOpen(true);
    setLoadingDetail(true);
    setMovimientos([]);
    setModalMsg('');
    try {
      await refreshClienteDetail(cliente.id);
    } catch (err) {
      setModalMsg(`Error: ${err.message}`);
    } finally {
      setLoadingDetail(false);
    }
  };

  const closeDetailModal = () => {
    setDetailModalOpen(false);
    setPayModal(false);
    setModalMsg('');
  };

  useEffect(() => {
    loadClientes();
  }, []);

  const filteredClientes = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return clientes;
    return clientes.filter((c) =>
      [c.nombre_completo, c.codigo_cliente, c.direccion]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(term))
    );
  }, [clientes, search]);

  const handleSaveMovimiento = async (e) => {
    e.preventDefault();
    if (!selected) return;
    await apiFetch(`/cuenta-corriente/clientes/${selected.id}/movimientos`, {
      method: 'POST',
      body: JSON.stringify(form),
    });
    setPayModal(false);
    setForm({ tipo: 'pago', monto: '', forma_pago: 'efectivo', comprobante_ref: '', anotaciones: '' });
    await loadClientes();
    await refreshClienteDetail(selected.id);
    const msg = 'Movimiento registrado correctamente en cuenta corriente.';
    setModalMsg(msg);
    setStatusMsg(msg);
  };

  const handleSendResumen = async () => {
    if (!selected) return;
    setStatusMsg('');
    setModalMsg('');
    try {
      const res = await apiFetch(`/cuenta-corriente/clientes/${selected.id}/enviar-resumen`, { method: 'POST' });
      setModalMsg(res.message);
      setStatusMsg(res.message);
    } catch (err) {
      const msg = `Error: ${err.message}`;
      setModalMsg(msg);
      setStatusMsg(msg);
    }
  };

  const handleFacturarAbonos = async () => {
    setStatusMsg('');
    try {
      const res = await apiFetch('/cuenta-corriente/facturar-abonos', {
        method: 'POST',
        body: JSON.stringify({ periodo: periodoAbono }),
      });
      setStatusMsg(res.message);
      await loadClientes();
      if (detailModalOpen && selected) {
        await refreshClienteDetail(selected.id);
      }
    } catch (err) {
      setStatusMsg(`Error: ${err.message}`);
    }
  };

  const handleExportExcel = () => {
    downloadExcel(
      `cuenta-corriente-${new Date().toISOString().slice(0, 10)}.xlsx`,
      ['Código', 'Cliente', 'Dirección', 'Saldo', 'Envases Comodato'],
      clientes.map((c) => [
        c.codigo_cliente,
        c.nombre_completo,
        c.direccion,
        Number(c.saldo_cuenta_corriente || 0),
        Number(c.envases_en_comodato || 0),
      ]),
      { sheetName: 'Cuenta Corriente' }
    );
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16, minWidth: 0 }}>
      <div className="ge-section-header">
        <div>
          <h2 style={{ margin: 0 }}>Cuenta Corriente</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Control de saldos, formas de pago, ajustes y envío de resúmenes por correo.
          </p>
        </div>
        <div className="ge-section-actions">
          <input
            type="month"
            aria-label="Período de abonos"
            className="ge-input"
            style={{ minWidth: 135, maxWidth: 180 }}
            value={periodoAbono}
            onChange={(e) => setPeriodoAbono(e.target.value)}
          />
          <button type="button" className="ge-btn ge-btn-primary ge-btn-compact-mobile" onClick={handleFacturarAbonos} aria-label="Facturar Abonos del Mes" title="Facturar Abonos del Mes">
            <Receipt size={15} /> <span className="ge-btn-label-full">Facturar Abonos del Mes</span><span className="ge-btn-label-short">Abonos</span>
          </button>
          <button type="button" className="ge-btn ge-btn-icon-mobile" onClick={handleExportExcel} aria-label="Exportar Excel" title="Exportar Excel">
            <FileSpreadsheet size={15} /> <span className="ge-btn-label-hide">Exportar Excel</span>
          </button>
        </div>
      </div>

      {statusMsg && <div className="ge-badge ge-badge-info" style={{ padding: '10px 14px', whiteSpace: 'normal' }}>{statusMsg}</div>}

      <div className="ge-card" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <h3 style={{ margin: 0 }}>Saldos por Cliente</h3>
          <span className="ge-badge ge-badge-info">{filteredClientes.length} clientes</span>
        </div>

        <div style={{ position: 'relative' }}>
          <Search size={15} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-soft)', pointerEvents: 'none' }} />
          <input
            type="search"
            className="ge-input"
            style={{ paddingLeft: 34 }}
            placeholder="Buscar por nombre, código o dirección..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {filteredClientes.length === 0 ? (
          <div style={{ color: 'var(--text-soft)', fontSize: '0.88rem', padding: '12px 4px' }}>
            No se encontraron clientes para la búsqueda ingresada.
          </div>
        ) : (
          <div className="ge-cc-client-list">
            {filteredClientes.map((c) => {
              const isSelected = detailModalOpen && selected?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`ge-cc-client-row ${isSelected ? 'is-active' : ''}`}
                  onClick={() => openClienteDetail(c)}
                >
                  <div className="ge-cc-client-info">
                    <span className="ge-cc-client-name">{c.nombre_completo}</span>
                    <span className="ge-cc-client-meta">
                      {c.codigo_cliente}
                      {c.envases_en_comodato > 0 ? ` · ${c.envases_en_comodato} envases` : ''}
                    </span>
                  </div>
                  <div className="ge-cc-client-right">
                    <span className={`ge-badge ${Number(c.saldo_cuenta_corriente) > 0 ? 'ge-badge-warning' : 'ge-badge-success'}`}>
                      ${Number(c.saldo_cuenta_corriente).toLocaleString('es-AR')}
                    </span>
                    <ChevronRight size={16} style={{ color: 'var(--text-soft)', flexShrink: 0 }} />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {detailModalOpen && selected && (
        <div className="ge-modal-backdrop">
          <div
            className="ge-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`Cuenta corriente de ${selected.nombre_completo}`}
            style={{ maxWidth: 820 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <h3 style={{ margin: 0, overflowWrap: 'anywhere' }}>{selected.nombre_completo}</h3>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-soft)', marginTop: 4 }}>
                  {selected.codigo_cliente} · Saldo actual:{' '}
                  <strong style={{ color: 'var(--primary)', fontSize: '1.02rem' }}>
                    ${Number(selected.saldo_cuenta_corriente).toLocaleString('es-AR')}
                  </strong>{' '}
                  · Envases: {selected.envases_en_comodato}
                </div>
              </div>
              <button type="button" className="ge-btn ge-btn-sm" aria-label="Cerrar detalle" onClick={closeDetailModal}>
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              <button type="button" className="ge-btn ge-btn-sm" onClick={handleSendResumen}>
                <Mail size={14} /> Enviar Resumen
              </button>
              <button type="button" className="ge-btn ge-btn-sm ge-btn-primary" onClick={() => setPayModal(true)}>
                <PlusCircle size={14} /> Registrar Pago / Ajuste
              </button>
            </div>

            {modalMsg && (
              <div className="ge-badge ge-badge-info" style={{ padding: '8px 12px', marginBottom: 12, whiteSpace: 'normal' }}>
                {modalMsg}
              </div>
            )}

            {loadingDetail ? (
              <div style={{ color: 'var(--text-soft)', fontSize: '0.88rem', padding: '14px 0' }}>
                Cargando movimientos...
              </div>
            ) : movimientos.length === 0 ? (
              <div style={{ color: 'var(--text-soft)', fontSize: '0.88rem', padding: '14px 0' }}>
                Este cliente aún no registra movimientos en cuenta corriente.
              </div>
            ) : (
              <div className="ge-table-wrap ge-table-wrap-cards">
                <table className="ge-table ge-table-cards">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Tipo</th>
                      <th>Forma Pago</th>
                      <th>Monto</th>
                      <th>Anotaciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movimientos.map((m) => (
                      <tr key={m.id}>
                        <td data-label="Fecha">{new Date(m.fecha_movimiento).toLocaleDateString('es-AR')}</td>
                        <td data-label="Tipo">
                          <span className={`ge-badge ${['pago', 'ajuste_credito'].includes(m.tipo) ? 'ge-badge-success' : 'ge-badge-warning'}`}>
                            {m.tipo}
                          </span>
                        </td>
                        <td data-label="Forma Pago">{m.forma_pago || '-'}</td>
                        <td data-label="Monto">
                          <strong>${Number(m.monto).toLocaleString('es-AR')}</strong>
                        </td>
                        <td data-label="Anotaciones">
                          {m.anotaciones || '-'}
                          {m.comprobante_ref ? ` (Ref: ${m.comprobante_ref})` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {payModal && selected && (
        <div className="ge-modal-backdrop" style={{ zIndex: 120 }}>
          <div
            className="ge-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Registrar movimiento en cuenta corriente"
            style={{ maxWidth: 460 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
              <h3 style={{ margin: 0, overflowWrap: 'anywhere' }}>Registrar Movimiento · {selected.nombre_completo}</h3>
              <button type="button" className="ge-btn ge-btn-sm" aria-label="Cerrar formulario" onClick={() => setPayModal(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveMovimiento} style={{ display: 'grid', gap: 10 }}>
              <div>
                <label className="ge-label">Tipo de movimiento</label>
                <select className="ge-select" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                  <option value="pago">Pago recibido (resta deuda)</option>
                  <option value="cargo">Cargo / Deuda (suma deuda)</option>
                  <option value="ajuste_credito">Nota de Crédito / Bonificación</option>
                  <option value="ajuste_debito">Nota de Débito</option>
                </select>
              </div>
              <div>
                <label className="ge-label">Monto</label>
                <input type="number" step="0.01" min="1" required className="ge-input" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} />
              </div>
              <div>
                <label className="ge-label">Forma de pago</label>
                <select className="ge-select" value={form.forma_pago} onChange={(e) => setForm({ ...form, forma_pago: e.target.value })}>
                  <option value="efectivo">Efectivo</option>
                  <option value="transferencia">Transferencia Bancaria</option>
                  <option value="mercadopago">Mercado Pago / QR</option>
                  <option value="tarjeta">Tarjeta Débito/Crédito</option>
                </select>
              </div>
              <div>
                <label className="ge-label">Comprobante / Referencia</label>
                <input className="ge-input" value={form.comprobante_ref} onChange={(e) => setForm({ ...form, comprobante_ref: e.target.value })} placeholder="Ej: TRF-1042" />
              </div>
              <div>
                <label className="ge-label">Anotaciones</label>
                <textarea className="ge-textarea" rows={2} value={form.anotaciones} onChange={(e) => setForm({ ...form, anotaciones: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ge-btn" onClick={() => setPayModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="ge-btn ge-btn-primary">
                  <Wallet size={15} /> Guardar Movimiento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
