import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../../utils/api';

export default function OperarioReclamosPage() {
  const [clientes, setClientes] = useState([]);
  const [form, setForm] = useState({ cliente_id: '', tipo: 'reclamo', prioridad: 'media', titulo: '', descripcion: '' });
  const [okMsg, setOkMsg] = useState('');

  useEffect(() => {
    apiFetch('/operario/mi-jornada').then((res) => {
      setClientes(res.clientes || []);
      if (res.clientes?.length > 0) setForm((p) => ({ ...p, cliente_id: res.clientes[0].id }));
    });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setOkMsg('');
    const res = await apiFetch('/operario/solicitudes', { method: 'POST', body: JSON.stringify(form) });
    setOkMsg(`Ticket ${res.solicitud.numero_ticket} enviado a Administración.`);
    setForm((p) => ({ ...p, titulo: '', descripcion: '' }));
  };

  return (
    <div className="ge-card">
      <h2 style={{ marginTop: 0 }}>Registrar Reclamo o Solicitud</h2>
      {okMsg && (
        <div className="ge-badge ge-badge-success" style={{ padding: 10, width: '100%', marginBottom: 12 }}>
          <CheckCircle2 size={16} /> {okMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
        <div>
          <label className="ge-label">Cliente</label>
          <select className="ge-select" required value={form.cliente_id} onChange={(e) => setForm({ ...form, cliente_id: e.target.value })}>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre_completo} — {c.direccion}
              </option>
            ))}
          </select>
        </div>
        <div className="ge-grid-2" style={{ gap: 10 }}>
          <div>
            <label className="ge-label">Tipo</label>
            <select className="ge-select" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
              <option value="reclamo">Reclamo</option>
              <option value="pedido_especial">Pedido especial</option>
              <option value="cambio_domicilio">Aviso cambio domicilio</option>
            </select>
          </div>
          <div>
            <label className="ge-label">Prioridad</label>
            <select className="ge-select" value={form.prioridad} onChange={(e) => setForm({ ...form, prioridad: e.target.value })}>
              <option value="baja">Baja</option>
              <option value="media">Media</option>
              <option value="alta">Alta</option>
              <option value="urgente">Urgente</option>
            </select>
          </div>
        </div>
        <div>
          <label className="ge-label">Asunto</label>
          <input className="ge-input" required placeholder="Ej: Bidón dañado o solicitud de dispenser" value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
        </div>
        <div>
          <label className="ge-label">Detalle</label>
          <textarea className="ge-textarea" rows={3} required value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} />
        </div>
        <button type="submit" className="ge-btn ge-btn-primary">
          <AlertTriangle size={16} /> Enviar a Gestión
        </button>
      </form>
    </div>
  );
}
