import React, { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Navigation, Route as RouteIcon, ExternalLink } from 'lucide-react';
import L from 'leaflet';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import { apiFetch } from '../../utils/api';
import { createPinIcon, createOperatorIcon } from '../../utils/leafletIcons';
import { optimizeStops, fetchOsrmDrivingRoute } from '../../utils/routeOptimizer';

const tileUrl = import.meta.env.VITE_OSM_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const defaultLat = Number(import.meta.env.VITE_DEFAULT_MAP_LAT || -34.6037);
const defaultLng = Number(import.meta.env.VITE_DEFAULT_MAP_LNG || -58.3816);
const defaultZoom = Number(import.meta.env.VITE_DEFAULT_MAP_ZOOM || 13);

function hasCoords(lat, lng) {
  if (lat === null || lat === undefined || lat === '') return false;
  if (lng === null || lng === undefined || lng === '') return false;
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
}

function FitMapBounds({ points, boundsKey }) {
  const map = useMap();

  useEffect(() => {
    if (!points || points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 14);
      return;
    }
    const bounds = L.latLngBounds(points);
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    }
  }, [map, boundsKey, points]);

  return null;
}

export default function OperarioMapaPage() {
  const outletCtx = useOutletContext() || {};
  const [localJornada, setLocalJornada] = useState(null);
  const [osrmRoute, setOsrmRoute] = useState(null);

  useEffect(() => {
    if (!outletCtx.jornada) {
      apiFetch('/operario/mi-jornada').then(setLocalJornada).catch(() => {});
    }
  }, [outletCtx.jornada]);

  const jornada = outletCtx.jornada || localJornada;
  const myPos = outletCtx.myPos;

  const { origin, orderedStops, directWaypoints, allFitPoints, totalKm, boundsKey } = useMemo(() => {
    if (!jornada) {
      return {
        origin: null,
        orderedStops: [],
        directWaypoints: [],
        allFitPoints: [],
        totalKm: 0,
        boundsKey: 'empty',
      };
    }

    const entregas = (jornada.agendas || []).flatMap((a) => a.entregas || []);
    const stopsWithCoords = entregas
      .filter((ent) => hasCoords(ent.cliente?.lat, ent.cliente?.lng))
      .map((ent) => ({
        ...ent,
        lat: Number(ent.cliente.lat),
        lng: Number(ent.cliente.lng),
      }));

    const firstDespacho = (jornada.agendas || []).find((a) =>
      hasCoords(a.puntoDespacho?.lat, a.puntoDespacho?.lng)
    )?.puntoDespacho;

    const orig = hasCoords(myPos?.lat, myPos?.lng)
      ? { lat: Number(myPos.lat), lng: Number(myPos.lng), label: 'Tu ubicación actual' }
      : firstDespacho
        ? { lat: Number(firstDespacho.lat), lng: Number(firstDespacho.lng), label: firstDespacho.nombre || 'Base' }
        : stopsWithCoords[0]
          ? { lat: stopsWithCoords[0].lat, lng: stopsWithCoords[0].lng, label: 'Inicio de ruta' }
          : null;

    const { orderedStops: optimized, totalKm: km } = optimizeStops(orig, stopsWithCoords);

    const waypoints = [];
    if (orig) waypoints.push([orig.lat, orig.lng]);
    for (const st of optimized) {
      waypoints.push([st.lat, st.lng]);
    }

    const key = [
      orig ? `${orig.lat.toFixed(4)},${orig.lng.toFixed(4)}` : 'no-orig',
      ...optimized.map((s) => `${s.id}:${s.lat.toFixed(4)},${s.lng.toFixed(4)}`),
    ].join('|');

    return {
      origin: orig,
      orderedStops: optimized,
      directWaypoints: waypoints,
      allFitPoints: waypoints,
      totalKm: km,
      boundsKey: key,
    };
  }, [jornada, myPos?.lat, myPos?.lng]);

  useEffect(() => {
    setOsrmRoute(null);
    if (directWaypoints.length < 2) return undefined;

    const controller = new AbortController();
    fetchOsrmDrivingRoute(directWaypoints, controller.signal).then((route) => {
      if (route && !controller.signal.aborted) {
        setOsrmRoute(route);
      }
    });

    return () => controller.abort();
  }, [boundsKey, directWaypoints]);

  if (!jornada) return <div className="ge-card">Cargando mapa de recorrido...</div>;

  const polylinePoints = osrmRoute?.coordinates || directWaypoints;
  const center = origin ? [origin.lat, origin.lng] : [defaultLat, defaultLng];
  const displayKm = osrmRoute ? osrmRoute.distanceKm : totalKm;

  return (
    <div className="ge-card" style={{ padding: 12, display: 'grid', gap: 10 }}>
      <div className="ge-stops-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <Navigation size={18} color="var(--primary)" style={{ flexShrink: 0 }} />
          <h3>Mapa de Paradas del Día</h3>
        </div>
        <span className="ge-stops-pill">
          <RouteIcon size={12} />
          {orderedStops.length} parada{orderedStops.length === 1 ? '' : 's'}
          {orderedStops.length > 0 ? ` · ~${displayKm} km` : ''}
          {osrmRoute?.durationMin ? ` · ${osrmRoute.durationMin} min` : ''}
        </span>
      </div>

      {orderedStops.length === 0 ? (
        <div style={{ padding: 20, borderRadius: 10, background: 'var(--bg-subtle)', color: 'var(--text-soft)', textAlign: 'center', fontSize: '0.88rem' }}>
          No hay paradas con coordenadas geográficas asignadas para hoy.
        </div>
      ) : (
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            isolation: 'isolate',
            height: '62dvh',
            minHeight: 340,
            borderRadius: 10,
            overflow: 'hidden',
            border: '1px solid var(--border-color)',
          }}
        >
          <MapContainer center={center} zoom={defaultZoom} style={{ height: '100%', width: '100%' }}>
            <TileLayer url={tileUrl} attribution="&copy; OpenStreetMap" />
            <FitMapBounds points={allFitPoints} boundsKey={boundsKey} />

            {polylinePoints.length >= 2 && (
              <Polyline
                positions={polylinePoints}
                pathOptions={{
                  color: '#0284c7',
                  weight: 4,
                  opacity: 0.9,
                }}
              />
            )}

            {origin && (
              <Marker position={[origin.lat, origin.lng]} icon={createOperatorIcon(true)}>
                <Popup>
                  <strong>{origin.label}</strong>
                </Popup>
              </Marker>
            )}

            {orderedStops.map((ent, idx) => (
              <Marker
                key={ent.id}
                position={[ent.lat, ent.lng]}
                icon={createPinIcon(ent.estado === 'entregado' ? '#059669' : '#0284c7', String(idx + 1))}
              >
                <Popup>
                  <div style={{ display: 'grid', gap: 4, minWidth: 160 }}>
                    <strong>
                      #{idx + 1} · {ent.cliente?.nombre_completo}
                    </strong>
                    <span style={{ fontSize: '0.82rem' }}>{ent.cliente?.direccion}</span>
                    <span style={{ fontSize: '0.78rem', color: '#475569' }}>
                      Estado: <strong>{ent.estado}</strong> (Orden orig. #{ent.orden})
                    </span>
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${ent.lat},${ent.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.8rem', fontWeight: 700, color: '#0284c7' }}
                    >
                      Abrir en Maps <ExternalLink size={12} />
                    </a>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      )}
    </div>
  );
}
