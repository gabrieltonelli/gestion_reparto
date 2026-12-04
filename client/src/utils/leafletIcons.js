import L from 'leaflet';

export function createPinIcon(color = '#0284c7', label = '') {
  return L.divIcon({
    className: 'ge-custom-pin',
    html: `<div style="background:${color}; color:#fff; width:30px; height:30px; border-radius:50% 50% 50% 0; transform:rotate(-45deg); display:flex; align-items:center; justify-content:center; border:2px solid #fff; box-shadow:0 2px 6px rgba(0,0,0,0.35);">
      <span style="transform:rotate(45deg); font-size:11px; font-weight:800;">${label}</span>
    </div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28],
  });
}

export function createOperatorIcon(online = true) {
  const color = online ? '#059669' : '#64748b';
  return L.divIcon({
    className: 'ge-op-pin',
    html: `<div style="background:${color}; color:#fff; width:34px; height:34px; border-radius:50%; display:flex; align-items:center; justify-content:center; border:3px solid #fff; box-shadow:0 3px 8px rgba(0,0,0,0.38); font-weight:800; font-size:12px;">🚚</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -16],
  });
}
