import React, { useEffect, useState } from 'react';
import { Save, Bell, Mail } from 'lucide-react';
import { apiFetch } from '../../utils/api';

export default function ConfiguracionPage() {
  const [form, setForm] = useState({
    nombre_empresa: '',
    tipo_servicio: 'reparto_agua',
    moneda: 'ARS',
    simbolo_moneda: '$',
    radio_geocerca_metros: 250,
    intervalo_gps_segundos: 15,
    email_informes: '',
    logo_url: '',
  });
  const [feedbacks, setFeedbacks] = useState([]);
  const [statusMsg, setStatusMsg] = useState('');

  const load = async () => {
    const [cRes, fbRes] = await Promise.all([apiFetch('/gestion/configuracion'), apiFetch('/feedback')]);
    if (cRes.configuracion) {
      setForm({
        nombre_empresa: cRes.configuracion.nombre_empresa || '',
        tipo_servicio: cRes.configuracion.tipo_servicio || 'reparto_agua',
        moneda: cRes.configuracion.moneda || 'ARS',
        simbolo_moneda: cRes.configuracion.simbolo_moneda || '$',
        radio_geocerca_metros: cRes.configuracion.radio_geocerca_metros || 250,
        intervalo_gps_segundos: cRes.configuracion.intervalo_gps_segundos || 15,
        email_informes: cRes.configuracion.email_informes || '',
        logo_url: cRes.configuracion.logo_url || '',
      });
    }
    setFeedbacks(fbRes.feedbacks || []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    await apiFetch('/gestion/configuracion', { method: 'PUT', body: JSON.stringify(form) });
    setStatusMsg('Configuración guardada correctamente.');
  };

  const handleTestPush = async () => {
    const res = await apiFetch('/push/test', { method: 'POST' });
    setStatusMsg(res.message);
  };

  const handleTestEmail = async () => {
    const res = await apiFetch('/gestion/test-email', {
      method: 'POST',
      body: JSON.stringify({ email: form.email_informes }),
    });
    setStatusMsg(res.message);
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div>
        <h2 style={{ margin: 0 }}>Configuración del Sistema, Notificaciones y Feedback</h2>
        <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
          Parametrización del tipo de servicio, geocerca, SMTP, Push y revisión de sugerencias recibidas.
        </p>
      </div>

      {statusMsg && <div className="ge-badge ge-badge-info" style={{ padding: '10px 14px' }}>{statusMsg}</div>}

      <div className="ge-grid-2">
        <form onSubmit={handleSave} className="ge-card" style={{ display: 'grid', gap: 12 }}>
          <h3 style={{ margin: 0 }}>Parámetros de Servicio</h3>
          <div>
            <label className="ge-label">Nombre de la empresa</label>
            <input className="ge-input" value={form.nombre_empresa} onChange={(e) => setForm({ ...form, nombre_empresa: e.target.value })} />
          </div>
          <div>
            <label className="ge-label">Tipo de servicio configurado</label>
            <select className="ge-select" value={form.tipo_servicio} onChange={(e) => setForm({ ...form, tipo_servicio: e.target.value })}>
              <option value="reparto_agua">Reparto de Agua y Soda</option>
              <option value="mercaderia">Entrega de Mercadería / Paquetería</option>
              <option value="gas_envasado">Gas Envasado</option>
              <option value="personalizado">Servicio a Domicilio Personalizado</option>
            </select>
          </div>
          <div className="ge-grid-2" style={{ gap: 10 }}>
            <div>
              <label className="ge-label">Símbolo moneda</label>
              <input className="ge-input" value={form.simbolo_moneda} onChange={(e) => setForm({ ...form, simbolo_moneda: e.target.value })} />
            </div>
            <div>
              <label className="ge-label">Radio geocerca (metros)</label>
              <input type="number" className="ge-input" value={form.radio_geocerca_metros} onChange={(e) => setForm({ ...form, radio_geocerca_metros: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="ge-label">Email destinatario de informes</label>
            <input type="email" className="ge-input" value={form.email_informes} onChange={(e) => setForm({ ...form, email_informes: e.target.value })} />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="submit" className="ge-btn ge-btn-primary">
              <Save size={15} /> Guardar Cambios
            </button>
            <button type="button" className="ge-btn" onClick={handleTestEmail}>
              <Mail size={15} /> Probar SMTP
            </button>
            <button type="button" className="ge-btn" onClick={handleTestPush}>
              <Bell size={15} /> Probar Push
            </button>
          </div>
        </form>

        <div className="ge-card">
          <h3 style={{ marginTop: 0 }}>Feedback y Sugerencias de la App</h3>
          <div style={{ display: 'grid', gap: 10, maxHeight: 390, overflowY: 'auto' }}>
            {feedbacks.map((fb) => (
              <div key={fb.id} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-subtle)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                  <span className="ge-badge ge-badge-info">{fb.categoria} · ⭐ {fb.calificacion}/5</span>
                  <span style={{ color: 'var(--text-soft)' }}>{fb.rol_autor} · {fb.ruta_vista}</span>
                </div>
                <p style={{ margin: '6px 0 2px', fontSize: '0.88rem' }}>{fb.mensaje}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
