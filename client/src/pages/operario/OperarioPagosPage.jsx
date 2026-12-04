import React, { useEffect, useState } from 'react';
import { Wallet, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../../utils/api';

export default function OperarioPagosPage() {
  const [clientes, setClientes] = useState([]);
  const [form, setForm] = useState({ cliente_id: '', monto: '', forma_pago: 'efectivo', comprobante_ref: '', anotaciones: '' });
  const [okMsg, setOkMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/operario/mi-jornada').then((res) => {
      setClientes(res.clientes || []);
      if (res.clientes?.length > 0) {
        setForm((prev) => ({ ...prev, cliente_id: res.clientes[0].id }));
      }
    });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setOkMsg('');
    setError('');
    try {
      const res = await apiFetch('/operario/pagos', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setOkMsg(`Pago registrado. Saldo actualizado del cliente: $${Number(res.nuevoSaldo).toLocaleString('es-AR')}`);
      setForm((prev) => ({ ...prev, monto: '', comprobante_ref: '', anotaciones: '' }));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="ge-card">
      <h2 style={{ marginTop: 0 }}>Registrar Cobro de Cliente</h2>
      {okMsg && (
        <div className="ge-badge ge-badge-success" style={{ padding: 10, width: '100%', marginBottom: 12 }}>
          <CheckCircle2 size={16} /> {okMsg}
        </div>
      )}
      {error && <div className="ge-badge ge-badge-danger" style={{ padding: 10, marginBottom: 12 }}>{error}</div>}

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
        <div>
          <label className="ge-label">Cliente</label>
          <select className="ge-select" required value={form.cliente_id} onChange={(e) => setForm({ ...form, cliente_id: e.target.value })}>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre_completo} (Saldo: ${Number(c.saldo_cuenta_corriente).toLocaleString('es-AR')})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="ge-label">Monto cobrado ($)</label>
          <input type="number" min="1" step="0.01" required className="ge-input" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} />
        </div>
        <div>
          <label className="ge-label">Forma de pago</label>
          <select className="ge-select" value={form.forma_pago} onChange={(e) => setForm({ ...form, forma_pago: e.target.value })}>
            <option value="efectivo">Efectivo</option>
            <option value="transferencia">Transferencia</option>
            <option value="mercadopago">Mercado Pago / QR</option>
          </select>
        </div>
        <div>
          <label className="ge-label">Comprobante / Referencia</label>
          <input className="ge-input" placeholder="Nro de operación" value={form.comprobante_ref} onChange={(e) => setForm({ ...form, comprobante_ref: e.target.value })} />
        </div>
        <div>
          <label className="ge-label">Anotaciones</label>
          <textarea className="ge-textarea" rows={3} required placeholder="Detalle del cobro en domicilio..." value={form.anotaciones} onChange={(e) => setForm({ ...form, anotaciones: e.target.value })} />
        </div>
        <button type="submit" className="ge-btn ge-btn-primary">
          <Wallet size={16} /> Registrar Pago
        </button>
      </form>
    </div>
  );
}
