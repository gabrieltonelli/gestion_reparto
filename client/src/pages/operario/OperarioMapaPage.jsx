import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import { apiFetch } from '../../utils/api';
import { createPinIcon, createOperatorIcon } from '../../utils/leafletIcons';

const tileUrl = import.meta.env.VITE_OSM_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

export default function OperarioMapaPage() {
  const [jornada, setJornada] = useState(null);

  useEffect(() => {
    apiFetch('/operario/mi-jornada').then(setJornada);
  }, []);

  if (!jornada) return <div className="ge-card">Cargando mapa de recorrido...</div>;

  const entregas = jornada.agendas.flatMap((a) => a.entregas || []);
  const firstPoint = entregas[0]?.cliente;
  const center = firstPoint ? [Number(firstPoint.lat), Number(firstPoint.lng)] : [-34.6037, -58.3816];

  return (
    <div className="ge-card" style={{ padding: 10 }}>
      <h3 style={{ margin: '4px 8px 10px' }}>Mapa de Paradas del Día</h3>
      <div style={{ height: '65vh', minHeight: 360, borderRadius: 10, overflow: 'hidden' }}>
        <MapContainer center={center} zoom={13} style={{ height: '100%', width: '100%' }}>
          <TileLayer url={tileUrl} attribution="&copy; OpenStreetMap" />
          <Marker position={center} icon={createOperatorIcon(true)}>
            <Popup>Zona operativa actual</Popup>
          </Marker>
          {entregas.map((ent) =>
            ent.cliente?.lat ? (
              <Marker
                key={ent.id}
                position={[Number(ent.cliente.lat), Number(ent.cliente.lng)]}
                icon={createPinIcon(ent.estado === 'entregado' ? '#059669' : '#0284c7', String(ent.orden))}
              >
                <Popup>
                  <strong>{ent.cliente.nombre_completo}</strong>
                  <br />
                  {ent.cliente.direccion}
                  <br />
                  Estado: {ent.estado}
                </Popup>
              </Marker>
            ) : null
          )}
        </MapContainer>
      </div>
    </div>
  );
}
