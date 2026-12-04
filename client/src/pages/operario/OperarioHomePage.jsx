import React, { useEffect, useState, useCallback } from 'react';
import { Navigation, CheckCircle2, MapPin, Radio, X, ExternalLink, Bell } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { subscribeToWebPush } from '../../utils/pushClient';

function calcDistanceMeters(lat1, lng1, lat2, lng2) {
  if (!lat1 || !lng1 || !lat2 || !lng2) return null;
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLng = toRad(Number(lng2) - Number(lng1));
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(Number(lat1))) * Math.cos(toRad(Number(lat2))) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export default function OperarioHomePage() {
  const [jornada, setJornada] = useState(null);
  const [myPos, setMyPos] = useState({ lat: -34.6012, lng: -58.3845 });
  const [gpsStatus, setGpsStatus] = useState('Listo');
  const [deliveryModal, setDeliveryModal] = useState(null);
  const [form, setForm] = useState({
    estado: 'entregado',
    monto_total: 0,
    monto_cobrado: 0,
    forma_pago: 'efectivo',
    envases_entregados: 1,
    envases_devueltos: 1,
    anotaciones: '',
  });

  const loadJornada = useCallback(async () => {
    const res = await apiFetch('/operario/mi-jornada');
    setJornada(res);
  }, []);

  useEffect(() => {
    loadJornada();
  }, [loadJornada]);

  const sendLocation = useCallback(
    async (lat, lng, precision = 15) => {
      if (!jornada?.geolocalizacion_habilitada) {
        setGpsStatus('GPS deshabilitado por Administración');
        return;
      }
      try {
        await apiFetch('/operario/ubicacion', {
          method: 'POST',
          body: JSON.stringify({
            lat,
            lng,
            precision_m: precision,
            agenda_id: jornada?.agendas?.[0]?.id || null,
          }),
        });
        setMyPos({ lat, lng });
        setGpsStatus(`Ubicación enviada (${new Date().toLocaleTimeString('es-AR')})`);
      } catch (err) {
        setGpsStatus(err.message);
      }
    },
    [jornada]
  );

  useEffect(() => {
    if (!jornada?.geolocalizacion_habilitada) return;
    if (!navigator.geolocation) return;

    const intervalMs = Number(import.meta.env.VITE_OPERATOR_GPS_INTERVAL_MS || 15000);
    const reportOnce = () => {
      navigator.geolocation.getCurrentPosition(
        (pos) => sendLocation(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy),
        () => {},
        { enableHighAccuracy: true, timeout: 6000 }
      );
    };
    reportOnce();
    const timer = setInterval(reportOnce, intervalMs);
    return () => clearInterval(timer);
  }, [jornada?.geolocalizacion_habilitada, sendLocation]);

  const openDelivery = (entrega) => {
    setDeliveryModal(entrega);
    setForm({
      estado: 'entregado',
      monto_total: Number(entrega.monto_total || 4500),
      monto_cobrado: Number(entrega.monto_total || 4500),
      forma_pago: 'efectivo',
      envases_entregados: 1,
      envases_devueltos: 1,
      anotaciones: entrega.anotaciones || '',
    });
  };

  const submitDelivery = async (e) => {
    e.preventDefault();
    if (!deliveryModal) return;
    await apiFetch(`/operario/entregas/${deliveryModal.id}/registrar`, {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        monto_total: Number(form.monto_total),
        monto_cobrado: Number(form.monto_cobrado),
        envases_entregados: Number(form.envases_entregados),
        envases_devueltos: Number(form.envases_devueltos),
        lat_entrega: myPos.lat,
        lng_entrega: myPos.lng,
      }),
    });
    setDeliveryModal(null);
    loadJornada();
  };

  if (!jornada) return <div className="ge-card">Cargando ruta del día...</div>;

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="ge-card" style={{ display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Radio size={18} color={jornada.geolocalizacion_habilitada ? 'var(--success)' : 'var(--danger)'} />
            <strong>Geolocalización en vivo</strong>
          </div>
          <span className={`ge-badge ${jornada.geolocalizacion_habilitada ? 'ge-badge-success' : 'ge-badge-danger'}`}>
            {jornada.geolocalizacion_habilitada ? 'Habilitada' : 'Bloqueada por Gestión'}
          </span>
        </div>
        <div style={{ fontSize: '0.82rem', color: 'var(--text-soft)' }}>
          Estado: {gpsStatus} · Posición: {myPos.lat.toFixed(4)}, {myPos.lng.toFixed(4)}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="ge-btn ge-btn-sm"
            disabled={!jornada.geolocalizacion_habilitada}
            onClick={() => sendLocation(myPos.lat + 0.0005, myPos.lng - 0.0004, 10)}
          >
            <MapPin size={14} /> Enviar Ubicación Ahora
          </button>
          <button
            type="button"
            className="ge-btn ge-btn-sm"
            onClick={() => subscribeToWebPush().then(() => setGpsStatus('Notificaciones Push activas')).catch((e) => setGpsStatus(e.message))}
          >
            <Bell size={14} /> Activar Push
          </button>
        </div>
      </div>

      {jornada.agendas.length === 0 ? (
        <div className="ge-card">No tenés recorridos agendados para hoy ({jornada.fecha}).</div>
      ) : (
        jornada.agendas.map((ag) => (
          <div key={ag.id} style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>{ag.recorrido?.nombre}</h3>
              <span className="ge-badge ge-badge-info">{ag.entregas?.length || 0} paradas</span>
            </div>

            {(ag.entregas || []).map((ent) => {
              const dist = calcDistanceMeters(myPos.lat, myPos.lng, ent.cliente?.lat, ent.cliente?.lng);
              const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${ent.cliente?.lat},${ent.cliente?.lng}`;
              return (
                <div key={ent.id} className="ge-card" style={{ display: 'grid', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>
                        Parada #{ent.orden} {dist !== null ? `· A ${dist} m` : ''}
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '1.02rem' }}>{ent.cliente?.nombre_completo}</div>
                      <div style={{ fontSize: '0.88rem' }}>
                        {ent.cliente?.direccion} {ent.cliente?.piso_depto || ''} · {ent.cliente?.localidad}
                      </div>
                      {ent.cliente?.referencias_entrega && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)', marginTop: 2 }}>
                          Ref: {ent.cliente.referencias_entrega}
                        </div>
                      )}
                    </div>
                    <span className={`ge-badge ${ent.estado === 'entregado' ? 'ge-badge-success' : 'ge-badge-warning'}`}>
                      {ent.estado}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                    <a href={mapsUrl} target="_blank" rel="noreferrer" className="ge-btn ge-btn-sm">
                      <Navigation size={14} /> Abrir Maps <ExternalLink size={12} />
                    </a>
                    <button type="button" className="ge-btn ge-btn-sm ge-btn-primary" onClick={() => openDelivery(ent)}>
                      <CheckCircle2 size={14} /> {ent.estado === 'entregado' ? 'Editar Registro' : 'Registrar Entrega / Pago'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ))
      )}

      {deliveryModal && (
        <div className="ge-modal-backdrop">
          <div className="ge-modal" style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Entrega · {deliveryModal.cliente?.nombre_completo}</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setDeliveryModal(null)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={submitDelivery} style={{ display: 'grid', gap: 10 }}>
              <div>
                <label className="ge-label">Resultado de la visita</label>
                <select className="ge-select" value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })}>
                  <option value="entregado">Entregado</option>
                  <option value="ausente">Cliente ausente</option>
                  <option value="reprogramado">Reprogramado</option>
                </select>
              </div>
              <div className="ge-grid-2" style={{ gap: 8 }}>
                <div>
                  <label className="ge-label">Importe total ($)</label>
                  <input type="number" className="ge-input" value={form.monto_total} onChange={(e) => setForm({ ...form, monto_total: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Monto cobrado ($)</label>
                  <input type="number" className="ge-input" value={form.monto_cobrado} onChange={(e) => setForm({ ...form, monto_cobrado: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Envases entregados</label>
                  <input type="number" className="ge-input" value={form.envases_entregados} onChange={(e) => setForm({ ...form, envases_entregados: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Envases devueltos</label>
                  <input type="number" className="ge-input" value={form.envases_devueltos} onChange={(e) => setForm({ ...form, envases_devueltos: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="ge-label">Forma de pago</label>
                <select className="ge-select" value={form.forma_pago} onChange={(e) => setForm({ ...form, forma_pago: e.target.value })}>
                  <option value="efectivo">Efectivo</option>
                  <option value="transferencia">Transferencia</option>
                  <option value="mercadopago">Mercado Pago</option>
                  <option value="cuenta_corriente">A Cuenta Corriente (Fiado)</option>
                </select>
              </div>
              <div>
                <label className="ge-label">Anotaciones</label>
                <textarea
                  className="ge-textarea"
                  rows={2}
                  placeholder="Ej: Dejó 2 envases vacíos, pagó con transferencia..."
                  value={form.anotaciones}
                  onChange={(e) => setForm({ ...form, anotaciones: e.target.value })}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ge-btn" onClick={() => setDeliveryModal(null)}>
                  Cancelar
                </button>
                <button type="submit" className="ge-btn ge-btn-success">
                  Confirmar Entrega
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
