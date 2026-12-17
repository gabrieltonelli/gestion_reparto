import React, { useEffect, useMemo } from 'react';
import { MapPin } from 'lucide-react';
import L from 'leaflet';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import { createPinIcon } from '../utils/leafletIcons';

const tileUrl = import.meta.env.VITE_OSM_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const defaultLat = Number(import.meta.env.VITE_DEFAULT_MAP_LAT || -34.6037);
const defaultLng = Number(import.meta.env.VITE_DEFAULT_MAP_LNG || -58.3816);
const defaultZoom = Number(import.meta.env.VITE_DEFAULT_MAP_ZOOM || 13);

function hasValidCoords(lat, lng) {
  if (lat === null || lat === undefined || lat === '') return false;
  if (lng === null || lng === undefined || lng === '') return false;
  const nLat = Number(lat);
  const nLng = Number(lng);
  return Number.isFinite(nLat) && Number.isFinite(nLng);
}

function FitRouteBounds({ points, boundsKey }) {
  const map = useMap();

  useEffect(() => {
    if (!points || points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 14);
      return;
    }
    const bounds = L.latLngBounds(points);
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [26, 26], maxZoom: 15 });
    }
  }, [map, boundsKey, points]);

  return null;
}

export default function RecorridoRouteMap({ recorrido, height = 230 }) {
  const routeColor = recorrido?.color_hex || '#0284c7';

  const { basePoint, stopPoints, allPoints, missingStops, boundsKey } = useMemo(() => {
    const base =
      recorrido?.puntoDespacho && hasValidCoords(recorrido.puntoDespacho.lat, recorrido.puntoDespacho.lng)
        ? {
            nombre: recorrido.puntoDespacho.nombre || 'Base / Despacho',
            lat: Number(recorrido.puntoDespacho.lat),
            lng: Number(recorrido.puntoDespacho.lng),
          }
        : null;

    const rawParadas = recorrido?.paradas || [];
    const stops = [];
    let missing = 0;

    rawParadas.forEach((p, idx) => {
      const cli = p.cliente;
      if (cli && hasValidCoords(cli.lat, cli.lng)) {
        stops.push({
          id: p.id || `${cli.id}-${idx}`,
          orden: p.orden ?? idx + 1,
          nombre: cli.nombre_completo || 'Cliente',
          direccion: cli.direccion || '',
          lat: Number(cli.lat),
          lng: Number(cli.lng),
        });
      } else {
        missing += 1;
      }
    });

    const pts = [];
    if (base) pts.push([base.lat, base.lng]);
    stops.forEach((s) => pts.push([s.lat, s.lng]));

    const key = [
      base ? `${base.lat},${base.lng}` : 'no-base',
      ...stops.map((s) => `${s.orden}:${s.lat},${s.lng}`),
    ].join('|');

    return {
      basePoint: base,
      stopPoints: stops,
      allPoints: pts,
      missingStops: missing,
      boundsKey: key,
    };
  }, [recorrido]);

  const stopCoords = useMemo(() => stopPoints.map((s) => [s.lat, s.lng]), [stopPoints]);
  const center = allPoints[0] || [defaultLat, defaultLng];

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 6,
          fontSize: '0.78rem',
          fontWeight: 700,
          color: 'var(--text-soft)',
          marginBottom: 6,
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <MapPin size={13} /> Mapa de ruta
        </span>
        <span style={{ fontWeight: 500 }}>
          {basePoint ? 'Base + ' : ''}
          {stopPoints.length} parada{stopPoints.length === 1 ? '' : 's'}
          {missingStops > 0 ? ` (${missingStops} sin GPS)` : ''}
        </span>
      </div>

      {allPoints.length === 0 ? (
        <div
          style={{
            padding: '14px 12px',
            borderRadius: 10,
            border: '1px dashed var(--border-color)',
            background: 'var(--bg-subtle)',
            color: 'var(--text-soft)',
            fontSize: '0.82rem',
            textAlign: 'center',
          }}
        >
          Sin coordenadas geográficas cargadas para trazar la ruta en el mapa.
        </div>
      ) : (
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            isolation: 'isolate',
            height,
            borderRadius: 10,
            overflow: 'hidden',
            border: '1px solid var(--border-color)',
          }}
        >
          <MapContainer
            center={center}
            zoom={defaultZoom}
            scrollWheelZoom={false}
            style={{ height: '100%', width: '100%' }}
          >
            <TileLayer url={tileUrl} attribution="&copy; OpenStreetMap" />
            <FitRouteBounds points={allPoints} boundsKey={boundsKey} />

            {basePoint && stopPoints.length > 0 && (
              <Polyline
                positions={[
                  [basePoint.lat, basePoint.lng],
                  [stopPoints[0].lat, stopPoints[0].lng],
                ]}
                pathOptions={{
                  color: routeColor,
                  weight: 3,
                  opacity: 0.75,
                  dashArray: '6 6',
                }}
              />
            )}

            {stopCoords.length >= 2 && (
              <Polyline
                positions={stopCoords}
                pathOptions={{
                  color: routeColor,
                  weight: 4,
                  opacity: 0.9,
                }}
              />
            )}

            {basePoint && (
              <Marker position={[basePoint.lat, basePoint.lng]} icon={createPinIcon('#0f172a', 'B')}>
                <Popup>
                  <strong>Base / Despacho</strong>
                  <br />
                  {basePoint.nombre}
                </Popup>
              </Marker>
            )}

            {stopPoints.map((stop) => (
              <Marker
                key={stop.id}
                position={[stop.lat, stop.lng]}
                icon={createPinIcon(routeColor, String(stop.orden))}
              >
                <Popup>
                  <strong>
                    #{stop.orden} · {stop.nombre}
                  </strong>
                  {stop.direccion && (
                    <>
                      <br />
                      {stop.direccion}
                    </>
                  )}
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      )}
    </div>
  );
}
