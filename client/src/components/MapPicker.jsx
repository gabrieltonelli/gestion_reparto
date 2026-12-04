import React from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import { createPinIcon } from '../utils/leafletIcons';

const defaultTileUrl = import.meta.env.VITE_OSM_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

function ClickWatcher({ onSelect }) {
  useMapEvents({
    click(e) {
      onSelect(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

export default function MapPicker({ lat, lng, onSelect, height = 240 }) {
  const centerLat = Number(lat) || Number(import.meta.env.VITE_DEFAULT_MAP_LAT || -34.6037);
  const centerLng = Number(lng) || Number(import.meta.env.VITE_DEFAULT_MAP_LNG || -58.3816);

  return (
    <div>
      <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)', marginBottom: 6 }}>
        Hacé clic en el mapa para fijar la ubicación exacta ({centerLat}, {centerLng})
      </div>
      <div style={{ height, borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border-color)' }}>
        <MapContainer center={[centerLat, centerLng]} zoom={14} style={{ height: '100%', width: '100%' }}>
          <TileLayer url={defaultTileUrl} attribution="&copy; OpenStreetMap" />
          <ClickWatcher onSelect={onSelect} />
          <Marker position={[centerLat, centerLng]} icon={createPinIcon('#0284c7', '📍')} />
        </MapContainer>
      </div>
    </div>
  );
}
