import React, { useEffect, useState } from 'react';
import { Wallet, Mail, PlusCircle, X, Download, Receipt } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { downloadCsv } from '../../utils/exportCsv';

export default function CuentaCorrientePage() {
  const [clientes, setClientes] = useState([]);
  const [selected, setSelected] = useState(null);
  const [movimientos, setMovimientos] = useState([]);
  const [payModal, setPayModal] = useState(false);
  const [form, setForm] = useState({ tipo: 'pago', monto: '', forma_pago: 'efectivo', comprobante_ref: '', anotaciones: '' });
  const [statusMsg, setStatusMsg] = useState('');
  const [periodoAbono, setPeriodoAbono] = useState(new Date().toISOString().slice(0, 7));

  const loadClientes = async () => {
    const res = await apiFetch('/cuenta-corriente/clientes');
    setClientes(res.clientes || []);
    if (!selected && res.clientes?.length > 0) {
      selectCliente(res.clientes[0].id);
    }
  };

  const selectCliente = async (clienteId) => {
    const res = await apiFetch(`/cuenta-corriente/clientes/${clienteId}/movimientos`);
    setSelected(res.cliente);
    setMovimientos(res.movimientos || []);
  };

  useEffect(() => {
    loadClientes();
  }, []);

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
    await selectCliente(selected.id);
    setStatusMsg('Movimiento registrado correctamente en cuenta corriente.');
  };

  const handleSendResumen = async () => {
    if (!selected) return;
    setStatusMsg('');
    try {
      const res = await apiFetch(`/cuenta-corriente/clientes/${selected.id}/enviar-resumen`, { method: 'POST' });
      setStatusMsg(res.message);
    } catch (err) {
      setStatusMsg(`Error: ${err.message}`);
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
      if (selected) await selectCliente(selected.id);
    } catch (err) {
      setStatusMsg(`Error: ${err.message}`);
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      `cuenta-corriente-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Codigo', 'Cliente', 'Direccion', 'Saldo', 'Envases Comodato'],
      clientes.map((c) => [c.codigo_cliente, c.nombre_completo, c.direccion, c.saldo_cuenta_corriente, c.envases_en_comodato])
    );
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="ge-section-header">
        <div>
          <h2 style={{ margin: 0 }}>Cuenta Corriente de Clientes y Pagos</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Control de saldos, formas de pago, ajustes y envío de resúmenes por correo.
          </p>
        </div>
        <div className="ge-section-actions">
          <input type="month" className="ge-input" style={{ width: 'auto', maxWidth: 145 }} value={periodoAbono} onChange={(e) => setPeriodoAbono(e.target.value)} />
          <button type="button" className="ge-btn ge-btn-primary ge-btn-compact-mobile" onClick={handleFacturarAbonos} aria-label="Facturar Abonos del Mes" title="Facturar Abonos del Mes">
            <Receipt size={15} /> <span className="ge-btn-label-full">Facturar Abonos del Mes</span><span className="ge-btn-label-short">Abonos</span>
          </button>
          <button type="button" className="ge-btn ge-btn-icon-mobile" onClick={handleExportCsv} aria-label="Exportar CSV" title="Exportar CSV">
            <Download size={15} /> <span className="ge-btn-label-hide">Exportar CSV</span>
          </button>
        </div>
      </div>

      {statusMsg && <div className="ge-badge ge-badge-info" style={{ padding: '10px 14px' }}>{statusMsg}</div>}

      <div className="ge-grid-split-left">
        <div className="ge-card">
          <h3 style={{ marginTop: 0 }}>Saldos por Cliente</h3>
          <div style={{ display: 'grid', gap: 8 }}>
            {clientes.map((c) => (
              <button
                key={c.id}
                type="button"
                className="ge-btn"
                style={{
                  justifyContent: 'space-between',
                  textAlign: 'left',
                  borderColor: selected?.id === c.id ? 'var(--primary)' : 'var(--border-color)',
                  background: selected?.id === c.id ? 'var(--primary-soft)' : 'var(--bg-subtle)',
                }}
                onClick={() => selectCliente(c.id)}
              >
                <div>
                  <div style={{ fontWeight: 700 }}>{c.nombre_completo}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-soft)' }}>{c.codigo_cliente}</div>
                </div>
                <span className={`ge-badge ${Number(c.saldo_cuenta_corriente) > 0 ? 'ge-badge-warning' : 'ge-badge-success'}`}>
                  ${Number(c.saldo_cuenta_corriente).toLocaleString('es-AR')}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="ge-card">
          {selected ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                <div>
                  <h3 style={{ margin: 0 }}>{selected.nombre_completo}</h3>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-soft)' }}>
                    Saldo actual: <strong style={{ color: 'var(--primary)', fontSize: '1.05rem' }}>${Number(selected.saldo_cuenta_corriente).toLocaleString('es-AR')}</strong> · Envases: {selected.envases_en_comodato}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="ge-btn ge-btn-sm" onClick={handleSendResumen}>
                    <Mail size={14} /> Enviar Resumen
                  </button>
                  <button type="button" className="ge-btn ge-btn-sm ge-btn-primary" onClick={() => setPayModal(true)}>
                    <PlusCircle size={14} /> Registrar Pago / Ajuste
                  </button>
                </div>
              </div>

              <div className="ge-table-wrap">
                <table className="ge-table">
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
                        <td>{new Date(m.fecha_movimiento).toLocaleDateString('es-AR')}</td>
                        <td>
                          <span className={`ge-badge ${['pago', 'ajuste_credito'].includes(m.tipo) ? 'ge-badge-success' : 'ge-badge-warning'}`}>
                            {m.tipo}
                          </span>
                        </td>
                        <td>{m.forma_pago || '-'}</td>
                        <td><strong>${Number(m.monto).toLocaleString('es-AR')}</strong></td>
                        <td>
                          {m.anotaciones || '-'}
                          {m.comprobante_ref ? ` (Ref: ${m.comprobante_ref})` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div style={{ color: 'var(--text-soft)' }}>Seleccione un cliente para ver sus movimientos.</div>
          )}
        </div>
      </div>

      {payModal && selected && (
        <div className="ge-modal-backdrop">
          <div className="ge-modal" style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Registrar Movimiento · {selected.nombre_completo}</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setPayModal(false)}>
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
