import React, { useEffect, useState, useCallback } from 'react';
import {
  Navigation,
  CheckCircle2,
  MapPin,
  Radio,
  X,
  ExternalLink,
  Bell,
  PackageCheck,
  MessageCircle,
  WifiOff,
  RefreshCw,
  Search,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { subscribeToWebPush } from '../../utils/pushClient';
import { getQueuedOps, enqueueOp, flushQueue } from '../../utils/offlineQueue';
import SignaturePad from '../../components/SignaturePad';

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

function cleanPhoneForWa(phone) {
  if (!phone) return '';
  return String(phone).replace(/[^0-9]/g, '');
}

export default function OperarioHomePage() {
  const [jornada, setJornada] = useState(null);
  const [myPos, setMyPos] = useState({ lat: -34.6012, lng: -58.3845 });
  const [gpsStatus, setGpsStatus] = useState('Listo');
  const [searchStop, setSearchStop] = useState('');
  const [deliveryModal, setDeliveryModal] = useState(null);
  const [paymentModal, setPaymentModal] = useState(null);
  const [receiptInfo, setReceiptInfo] = useState(null);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(() => getQueuedOps().length);

  const [form, setForm] = useState({
    estado: 'entregado',
    monto_total: 0,
    envases_entregados: 1,
    envases_devueltos: 1,
    anotaciones: '',
    firma_cliente_dataurl: '',
    registrar_cobro: false,
    monto_cobrado: 0,
    forma_pago: 'efectivo',
    comprobante_ref: '',
    anotaciones_cobro: '',
  });

  const [payForm, setPayForm] = useState({
    monto: '',
    forma_pago: 'efectivo',
    comprobante_ref: '',
    anotaciones: '',
  });

  const loadJornada = useCallback(async () => {
    const res = await apiFetch('/operario/mi-jornada');
    setJornada(res);
  }, []);

  const trySyncOffline = useCallback(async () => {
    const result = await flushQueue(apiFetch);
    setPendingOfflineCount(result.remaining);
    if (result.synced > 0) {
      setGpsStatus(`Sincronizadas ${result.synced} operaciones offline`);
      await loadJornada();
    }
  }, [loadJornada]);

  useEffect(() => {
    loadJornada();
    const onOnline = () => trySyncOffline();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [loadJornada, trySyncOffline]);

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
    const importe = Number(entrega.monto_total || 4500);
    setForm({
      estado: 'entregado',
      monto_total: importe,
      envases_entregados: 1,
      envases_devueltos: 1,
      anotaciones: entrega.anotaciones || '',
      firma_cliente_dataurl: '',
      registrar_cobro: false,
      monto_cobrado: importe,
      forma_pago: 'efectivo',
      comprobante_ref: '',
      anotaciones_cobro: '',
    });
  };

  const openPayment = (cliente) => {
    setPaymentModal(cliente);
    setPayForm({
      monto: Number(cliente?.saldo_cuenta_corriente) > 0 ? String(Number(cliente.saldo_cuenta_corriente)) : '',
      forma_pago: 'efectivo',
      comprobante_ref: '',
      anotaciones: '',
    });
  };

  const submitDelivery = async (e) => {
    e.preventDefault();
    if (!deliveryModal) return;

    const cobroActivo = Boolean(form.registrar_cobro) && form.estado === 'entregado';
    const payload = {
      estado: form.estado,
      monto_total: Number(form.monto_total || 0),
      envases_entregados: Number(form.envases_entregados || 0),
      envases_devueltos: Number(form.envases_devueltos || 0),
      anotaciones: form.anotaciones,
      firma_cliente_dataurl: form.firma_cliente_dataurl,
      lat_entrega: myPos.lat,
      lng_entrega: myPos.lng,
      registrar_cobro: cobroActivo,
      monto_cobrado: cobroActivo ? Number(form.monto_cobrado || 0) : 0,
      forma_pago: cobroActivo ? form.forma_pago : null,
      comprobante_ref: cobroActivo ? form.comprobante_ref : null,
      anotaciones_cobro: cobroActivo ? form.anotaciones_cobro : null,
    };

    try {
      const res = await apiFetch(`/operario/entregas/${deliveryModal.id}/registrar`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setReceiptInfo({
        tipo: 'entrega',
        cliente: deliveryModal.cliente,
        numero_recibo: res.entrega?.numero_recibo,
        cobro_registrado: Boolean(res.cobro_registrado),
        monto_cobrado: res.monto_cobrado || 0,
        forma_pago: payload.forma_pago,
        estado: payload.estado,
      });
      setDeliveryModal(null);
      loadJornada();
    } catch (err) {
      if (!err.status || err.status >= 500) {
        const count = enqueueOp({
          path: `/operario/entregas/${deliveryModal.id}/registrar`,
          method: 'POST',
          body: payload,
        });
        setPendingOfflineCount(count);
        setDeliveryModal(null);
        setGpsStatus('Sin conexión: entrega guardada en cola offline para sincronizar.');
      } else {
        setGpsStatus(err.message);
      }
    }
  };

  const submitPayment = async (e) => {
    e.preventDefault();
    if (!paymentModal) return;
    const payload = {
      cliente_id: paymentModal.id,
      monto: Number(payForm.monto),
      forma_pago: payForm.forma_pago,
      comprobante_ref: payForm.comprobante_ref,
      anotaciones: payForm.anotaciones || 'Cobro independiente en recorrido',
    };

    try {
      const res = await apiFetch('/operario/pagos', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setReceiptInfo({
        tipo: 'pago',
        cliente: paymentModal,
        cobro_registrado: true,
        monto_cobrado: payload.monto,
        forma_pago: payload.forma_pago,
        nuevoSaldo: res.nuevoSaldo,
      });
      setPaymentModal(null);
      loadJornada();
    } catch (err) {
      if (!err.status || err.status >= 500) {
        const count = enqueueOp({
          path: '/operario/pagos',
          method: 'POST',
          body: payload,
        });
        setPendingOfflineCount(count);
        setPaymentModal(null);
        setGpsStatus('Sin conexión: cobro guardado en cola offline para sincronizar.');
      } else {
        setGpsStatus(err.message);
      }
    }
  };

  if (!jornada) return <div className="ge-card">Cargando ruta del día...</div>;

  const caja = jornada.resumenCaja || {};
  const carga = jornada.resumenCarga || [];
  const searchLower = searchStop.trim().toLowerCase();

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {pendingOfflineCount > 0 && (
        <div className="ge-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderColor: 'var(--warning)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem' }}>
            <WifiOff size={16} color="var(--warning)" />
            <strong>{pendingOfflineCount} registro(s) pendientes de sincronizar</strong>
          </div>
          <button type="button" className="ge-btn ge-btn-sm ge-btn-primary" onClick={trySyncOffline}>
            <RefreshCw size={14} /> Sincronizar
          </button>
        </div>
      )}

      {receiptInfo && (
        <div className="ge-card" style={{ borderColor: 'var(--success)', display: 'grid', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>
              {receiptInfo.tipo === 'pago'
                ? 'Cobro registrado correctamente'
                : `Comprobante generado: ${receiptInfo.numero_recibo || 'Registrado'}`}
            </strong>
            <button type="button" className="ge-btn ge-btn-sm" onClick={() => setReceiptInfo(null)}>
              <X size={14} />
            </button>
          </div>
          <div style={{ fontSize: '0.85rem' }}>
            {receiptInfo.cliente?.nombre_completo} ·{' '}
            {receiptInfo.cobro_registrado
              ? `Cobro registrado: $${Number(receiptInfo.monto_cobrado).toLocaleString('es-AR')} (${receiptInfo.forma_pago})`
              : 'Entrega registrada sin cobro'}
          </div>
          {cleanPhoneForWa(receiptInfo.cliente?.telefono) && (
            <a
              href={`https://wa.me/${cleanPhoneForWa(receiptInfo.cliente.telefono)}?text=${encodeURIComponent(
                receiptInfo.tipo === 'pago'
                  ? `Hola ${receiptInfo.cliente.nombre_completo}, confirmamos la recepción de tu pago por $${receiptInfo.monto_cobrado} (${receiptInfo.forma_pago}). ¡Gracias!`
                  : receiptInfo.cobro_registrado
                  ? `Hola ${receiptInfo.cliente.nombre_completo}, confirmamos tu entrega (${receiptInfo.numero_recibo || ''}) y cobro por $${receiptInfo.monto_cobrado} (${receiptInfo.forma_pago}). ¡Gracias!`
                  : `Hola ${receiptInfo.cliente.nombre_completo}, confirmamos tu entrega (${receiptInfo.numero_recibo || ''}). ¡Gracias!`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="ge-btn ge-btn-sm ge-btn-success"
            >
              <MessageCircle size={14} /> Enviar Comprobante por WhatsApp
            </a>
          )}
        </div>
      )}

      {/* Tarjeta Hoja de Carga y Mi Caja del Día */}
      <div className="ge-card" style={{ display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <PackageCheck size={18} color="var(--primary)" />
          <strong>Hoja de Carga y Mi Caja del Día</strong>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: '0.82rem' }}>
          <div style={{ padding: 8, borderRadius: 8, background: 'var(--bg-subtle)' }}>
            <div style={{ color: 'var(--text-soft)' }}>Efectivo mano</div>
            <strong>${Number(caja.efectivo || 0).toLocaleString('es-AR')}</strong>
          </div>
          <div style={{ padding: 8, borderRadius: 8, background: 'var(--bg-subtle)' }}>
            <div style={{ color: 'var(--text-soft)' }}>Digital (TRF/MP)</div>
            <strong>${Number((caja.transferencia || 0) + (caja.mercadopago || 0)).toLocaleString('es-AR')}</strong>
          </div>
          <div style={{ padding: 8, borderRadius: 8, background: 'var(--bg-subtle)' }}>
            <div style={{ color: 'var(--text-soft)' }}>Envases E / D</div>
            <strong>{caja.envases_entregados || 0} / {caja.envases_devueltos || 0}</strong>
          </div>
        </div>
        {carga.length > 0 && (
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            <strong>Carga del vehículo:</strong>{' '}
            {carga.map((c) => `${c.nombre} (${c.cantidad_pendiente} pend. / ${c.cantidad_total} total)`).join(' · ')}
          </div>
        )}
      </div>

      {/* Geolocalización */}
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

      {/* Buscador rápido */}
      <div className="ge-card" style={{ display: 'flex', gap: 8, alignItems: 'center', padding: 10 }}>
        <Search size={16} color="var(--text-soft)" />
        <input
          className="ge-input"
          placeholder="Filtrar parada por cliente o dirección..."
          value={searchStop}
          onChange={(e) => setSearchStop(e.target.value)}
        />
      </div>

      {jornada.agendas.length === 0 ? (
        <div className="ge-card">No tenés recorridos agendados para hoy ({jornada.fecha}).</div>
      ) : (
        jornada.agendas.map((ag) => {
          const entregasFiltradas = (ag.entregas || []).filter((ent) => {
            if (!searchLower) return true;
            return (
              ent.cliente?.nombre_completo?.toLowerCase().includes(searchLower) ||
              ent.cliente?.direccion?.toLowerCase().includes(searchLower)
            );
          });
          return (
            <div key={ag.id} style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0 }}>{ag.recorrido?.nombre}</h3>
                <span className="ge-badge ge-badge-info">{entregasFiltradas.length} paradas</span>
              </div>

              {entregasFiltradas.map((ent) => {
                const dist = calcDistanceMeters(myPos.lat, myPos.lng, ent.cliente?.lat, ent.cliente?.lng);
                const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${ent.cliente?.lat},${ent.cliente?.lng}`;
                const waPhone = cleanPhoneForWa(ent.cliente?.telefono);
                return (
                  <div key={ent.id} className="ge-card" style={{ display: 'grid', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>
                          Parada #{ent.orden} {dist !== null ? `· A ${dist} m` : ''}
                          {ent.numero_recibo ? ` · ${ent.numero_recibo}` : ''}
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
                      {waPhone && (
                        <a
                          href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                            `Hola ${ent.cliente.nombre_completo}, estamos en camino con tu reparto.`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="ge-btn ge-btn-sm"
                        >
                          <MessageCircle size={14} /> WhatsApp
                        </a>
                      )}
                      <button type="button" className="ge-btn ge-btn-sm ge-btn-primary" onClick={() => openDelivery(ent)}>
                        <CheckCircle2 size={14} /> {ent.estado === 'entregado' ? 'Editar Entrega' : 'Registrar Entrega'}
                      </button>
                      {ent.cliente && (
                        <button type="button" className="ge-btn ge-btn-sm" onClick={() => openPayment(ent.cliente)}>
                          <Wallet size={14} /> Cobrar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })
      )}

      {/* Modal de Registro de Entrega (Cobro estrictamente opcional) */}
      {deliveryModal && (
        <div className="ge-modal-backdrop" role="dialog" aria-modal="true" aria-label="Registrar entrega">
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
              <div>
                <label className="ge-label">Importe de la entrega ($) (0 si es abono prepago)</label>
                <input type="number" min="0" className="ge-input" value={form.monto_total} onChange={(e) => setForm({ ...form, monto_total: e.target.value })} />
              </div>
              <div className="ge-grid-2" style={{ gap: 8 }}>
                <div>
                  <label className="ge-label">Envases entregados</label>
                  <input type="number" min="0" className="ge-input" value={form.envases_entregados} onChange={(e) => setForm({ ...form, envases_entregados: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Envases devueltos</label>
                  <input type="number" min="0" className="ge-input" value={form.envases_devueltos} onChange={(e) => setForm({ ...form, envases_devueltos: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="ge-label">Anotaciones de entrega</label>
                <textarea
                  className="ge-textarea"
                  rows={2}
                  placeholder="Ej: Dejó 2 envases vacíos en portería..."
                  value={form.anotaciones}
                  onChange={(e) => setForm({ ...form, anotaciones: e.target.value })}
                />
              </div>

              <SignaturePad onChange={(dataUrl) => setForm((prev) => ({ ...prev, firma_cliente_dataurl: dataUrl }))} />

              {form.estado === 'entregado' && (
                <div style={{ padding: 10, borderRadius: 10, border: '1px solid var(--border-color)', background: 'var(--bg-subtle)', display: 'grid', gap: 8 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.88rem', fontWeight: 600, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={form.registrar_cobro}
                      onChange={(e) => setForm({ ...form, registrar_cobro: e.target.checked })}
                    />
                    Registrar también un cobro en esta visita (opcional)
                  </label>

                  {form.registrar_cobro && (
                    <div style={{ display: 'grid', gap: 8 }}>
                      <div className="ge-grid-2" style={{ gap: 8 }}>
                        <div>
                          <label className="ge-label">Monto cobrado ($)</label>
                          <input
                            type="number"
                            min="1"
                            step="0.01"
                            required
                            className="ge-input"
                            value={form.monto_cobrado}
                            onChange={(e) => setForm({ ...form, monto_cobrado: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="ge-label">Forma de pago</label>
                          <select className="ge-select" value={form.forma_pago} onChange={(e) => setForm({ ...form, forma_pago: e.target.value })}>
                            <option value="efectivo">Efectivo</option>
                            <option value="transferencia">Transferencia</option>
                            <option value="mercadopago">Mercado Pago</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="ge-label">Comprobante / Notas del cobro (opcional)</label>
                        <input
                          className="ge-input"
                          placeholder="Ej: Nro transferencia o detalle"
                          value={form.anotaciones_cobro}
                          onChange={(e) => setForm({ ...form, anotaciones_cobro: e.target.value })}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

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

      {/* Modal de Cobro Independiente */}
      {paymentModal && (
        <div className="ge-modal-backdrop" role="dialog" aria-modal="true" aria-label="Registrar cobro independiente">
          <div className="ge-modal" style={{ maxWidth: 440 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Cobro · {paymentModal.nombre_completo}</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setPaymentModal(null)}>
                <X size={16} />
              </button>
            </div>
            <p style={{ marginTop: 0, fontSize: '0.84rem', color: 'var(--text-soft)' }}>
              Saldo actual en cuenta corriente: <strong>${Number(paymentModal.saldo_cuenta_corriente || 0).toLocaleString('es-AR')}</strong>
            </p>
            <form onSubmit={submitPayment} style={{ display: 'grid', gap: 10 }}>
              <div>
                <label className="ge-label">Monto cobrado ($)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  className="ge-input"
                  value={payForm.monto}
                  onChange={(e) => setPayForm({ ...payForm, monto: e.target.value })}
                />
              </div>
              <div>
                <label className="ge-label">Forma de pago</label>
                <select className="ge-select" value={payForm.forma_pago} onChange={(e) => setPayForm({ ...payForm, forma_pago: e.target.value })}>
                  <option value="efectivo">Efectivo</option>
                  <option value="transferencia">Transferencia</option>
                  <option value="mercadopago">Mercado Pago / QR</option>
                </select>
              </div>
              <div>
                <label className="ge-label">Comprobante / Referencia (opcional)</label>
                <input
                  className="ge-input"
                  placeholder="Nro de operación"
                  value={payForm.comprobante_ref}
                  onChange={(e) => setPayForm({ ...payForm, comprobante_ref: e.target.value })}
                />
              </div>
              <div>
                <label className="ge-label">Anotaciones</label>
                <textarea
                  className="ge-textarea"
                  rows={2}
                  placeholder="Detalle del cobro..."
                  value={payForm.anotaciones}
                  onChange={(e) => setPayForm({ ...payForm, anotaciones: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ge-btn" onClick={() => setPaymentModal(null)}>
                  Cancelar
                </button>
                <button type="submit" className="ge-btn ge-btn-primary">
                  <Wallet size={15} /> Guardar Cobro
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
