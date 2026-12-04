import React, { useState } from 'react';
import { MessageSquarePlus, X, Send, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../utils/api';

export default function FeedbackModal({ open, onClose }) {
  const [categoria, setCategoria] = useState('sugerencia');
  const [calificacion, setCalificacion] = useState(5);
  const [mensaje, setMensaje] = useState('');
  const [emailContacto, setEmailContacto] = useState('');
  const [sending, setSending] = useState(false);
  const [okMsg, setOkMsg] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSending(true);
    setError('');
    setOkMsg('');
    try {
      const res = await apiFetch('/feedback', {
        method: 'POST',
        body: JSON.stringify({
          categoria,
          calificacion: Number(calificacion),
          mensaje,
          email_contacto: emailContacto || undefined,
          ruta_vista: window.location.pathname,
        }),
      });
      setOkMsg(res.message || '¡Gracias por tu sugerencia!');
      setMensaje('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="ge-modal-backdrop" role="dialog" aria-modal="true" aria-label="Feedback de la aplicación">
      <div className="ge-modal" style={{ maxWidth: 460 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MessageSquarePlus size={20} color="var(--primary)" />
            <h3 style={{ margin: 0 }}>Sugerencias y Feedback</h3>
          </div>
          <button type="button" className="ge-btn ge-btn-sm" onClick={onClose} aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>

        {okMsg ? (
          <div style={{ textAlign: 'center', padding: '18px 8px' }}>
            <CheckCircle2 size={42} color="var(--success)" />
            <p style={{ fontWeight: 600, marginTop: 10 }}>{okMsg}</p>
            <button
              type="button"
              className="ge-btn ge-btn-primary"
              onClick={() => {
                setOkMsg('');
                onClose();
              }}
            >
              Cerrar
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
            <div>
              <label className="ge-label">Tipo de comentario</label>
              <select className="ge-select" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                <option value="sugerencia">Sugerencia de mejora</option>
                <option value="mejora_ux">Experiencia de uso</option>
                <option value="error">Reportar un problema</option>
                <option value="otro">Otro</option>
              </select>
            </div>

            <div>
              <label className="ge-label">Valoración general (1 a 5)</label>
              <select className="ge-select" value={calificacion} onChange={(e) => setCalificacion(e.target.value)}>
                <option value="5">5 - Excelente</option>
                <option value="4">4 - Muy buena</option>
                <option value="3">3 - Buena</option>
                <option value="2">2 - Regular</option>
                <option value="1">1 - Necesita mejoras</option>
              </select>
            </div>

            <div>
              <label className="ge-label">Detalle</label>
              <textarea
                className="ge-textarea"
                rows={4}
                required
                placeholder="Contanos qué te gustaría mejorar o qué inconveniente encontraste..."
                value={mensaje}
                onChange={(e) => setMensaje(e.target.value)}
              />
            </div>

            <div>
              <label className="ge-label">Email de contacto (opcional)</label>
              <input
                type="email"
                className="ge-input"
                placeholder="tu@correo.com"
                value={emailContacto}
                onChange={(e) => setEmailContacto(e.target.value)}
              />
            </div>

            {error && <div className="ge-badge ge-badge-danger">{error}</div>}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="ge-btn" onClick={onClose}>
                Cancelar
              </button>
              <button type="submit" className="ge-btn ge-btn-primary" disabled={sending}>
                <Send size={15} /> {sending ? 'Enviando...' : 'Enviar Feedback'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
