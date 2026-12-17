import React, { useEffect, useState, useCallback } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import { RefreshCw, Radio, Power } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { createOperatorIcon, createPinIcon } from '../../utils/leafletIcons';

const tileUrl = import.meta.env.VITE_OSM_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const pollMs = Number(import.meta.env.VITE_LIVE_MAP_POLL_MS || 10000);

export default function LiveMapPage() {
  const [liveData, setLiveData] = useState({ operarios: [], puntosDespacho: [], agendasHoy: [] });
  const [loading, setLoading] = useState(true);

  const fetchLive = useCallback(async () => {
    try {
      const res = await apiFetch('/operario/live');
      setLiveData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLive();
    const timer = setInterval(fetchLive, pollMs);
    return () => clearInterval(timer);
  }, [fetchLive]);

  const toggleGeo = async (op) => {
    await apiFetch(`/gestion/usuarios/${op.id}/geolocalizacion`, {
      method: 'PATCH',
      body: JSON.stringify({ geolocalizacion_habilitada: !op.geolocalizacion_habilitada }),
    });
    fetchLive();
  };

  const centerLat = Number(import.meta.env.VITE_DEFAULT_MAP_LAT || -34.6037);
  const centerLng = Number(import.meta.env.VITE_DEFAULT_MAP_LNG || -58.3816);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="ge-section-header">
        <div>
          <h2 style={{ margin: 0 }}>Visor de Geolocalización en Tiempo Real</h2>
          <p style={{ margin: '3px 0 0', fontSize: '0.85rem', color: 'var(--text-soft)' }}>
            Monitoreo en vivo de repartidores, puntos de despacho y paradas del día.
          </p>
        </div>
        <div className="ge-section-actions">
          <button type="button" className="ge-btn ge-btn-icon-mobile" onClick={fetchLive} aria-label="Actualizar ahora" title="Actualizar ahora">
            <RefreshCw size={16} /> <span className="ge-btn-label-hide">Actualizar ahora</span>
          </button>
        </div>
      </div>

      <div className="ge-grid-split-right">
        <div className="ge-card" style={{ padding: 10 }}>
          <div style={{ height: 480, borderRadius: 10, overflow: 'hidden' }}>
            {!loading && (
              <MapContainer center={[centerLat, centerLng]} zoom={13} style={{ height: '100%', width: '100%' }}>
                <TileLayer url={tileUrl} attribution="&copy; OpenStreetMap" />

                {liveData.puntosDespacho.map((pd) => (
                  <Marker key={pd.id} position={[Number(pd.lat), Number(pd.lng)]} icon={createPinIcon('#7c3aed', '🏭')}>
                    <Popup>
                      <strong>{pd.nombre}</strong>
                      <br />
                      {pd.direccion}
                    </Popup>
                  </Marker>
                ))}

                {liveData.agendasHoy.flatMap((ag) =>
                  (ag.entregas || []).map((ent) =>
                    ent.cliente?.lat && ent.cliente?.lng ? (
                      <Marker
                        key={ent.id}
                        position={[Number(ent.cliente.lat), Number(ent.cliente.lng)]}
                        icon={createPinIcon(ent.estado === 'entregado' ? '#059669' : '#f59e0b', String(ent.orden))}
                      >
                        <Popup>
                          <strong>{ent.cliente.nombre_completo}</strong>
                          <br />
                          {ent.cliente.direccion}
                          <br />
                          Estado: <strong>{ent.estado}</strong>
                        </Popup>
                      </Marker>
                    ) : null
                  )
                )}

                {liveData.operarios.map((op) =>
                  op.ultima_lat && op.ultima_lng ? (
                    <Marker
                      key={op.id}
                      position={[Number(op.ultima_lat), Number(op.ultima_lng)]}
                      icon={createOperatorIcon(op.conectado)}
                    >
                      <Popup>
                        <strong>{op.nombre_completo}</strong>
                        <br />
                        {op.vehiculo_info || 'Sin vehículo asignado'}
                        <br />
                        GPS: {op.geolocalizacion_habilitada ? 'Habilitado' : 'Deshabilitado'}
                        <br />
                        Último reporte:{' '}
                        {op.ultima_conexion_at ? new Date(op.ultima_conexion_at).toLocaleTimeString('es-AR') : 'Sin datos'}
                      </Popup>
                    </Marker>
                  ) : null
                )}
              </MapContainer>
            )}
          </div>
        </div>

        <div className="ge-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 style={{ margin: 0 }}>Operarios y Control GPS</h3>
          {liveData.operarios.map((op) => (
            <div
              key={op.id}
              style={{
                padding: 12,
                borderRadius: 10,
                border: '1px solid var(--border-color)',
                background: 'var(--bg-subtle)',
                display: 'grid',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{op.nombre_completo}</strong>
                <span className={`ge-badge ${op.conectado ? 'ge-badge-success' : 'ge-badge-warning'}`}>
                  <Radio size={12} /> {op.conectado ? 'En línea' : 'Desconectado'}
                </span>
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-soft)' }}>
                {op.vehiculo_info || 'Sin vehículo'} · Precisión: {op.ultima_precision_m || '-'}m
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                <span style={{ fontSize: '0.8rem' }}>
                  Envío GPS: <strong>{op.geolocalizacion_habilitada ? 'Activo' : 'Bloqueado'}</strong>
                </span>
                <button
                  type="button"
                  className={`ge-btn ge-btn-sm ${op.geolocalizacion_habilitada ? 'ge-btn-success' : ''}`}
                  onClick={() => toggleGeo(op)}
                >
                  <Power size={13} /> {op.geolocalizacion_habilitada ? 'Deshabilitar GPS' : 'Habilitar GPS'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
