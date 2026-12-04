const { haversineMeters } = require('../utils/geo');

function totalRouteMeters(origin, stops) {
  if (!stops || stops.length === 0) return 0;
  let total = 0;
  let prev = origin && origin.lat != null && origin.lng != null ? origin : stops[0];

  for (const s of stops) {
    const d = haversineMeters(prev.lat, prev.lng, s.lat, s.lng);
    if (d != null) total += d;
    prev = s;
  }
  return total;
}

/**
 * Optimiza el orden de paradas desde un punto de origen usando Nearest Neighbor + 2-opt.
 * Cada item de `stops` debe tener `{ id, lat, lng }`.
 */
function optimizeStops(origin, stops) {
  if (!Array.isArray(stops) || stops.length <= 1) {
    const km = Math.round((totalRouteMeters(origin, stops || []) / 1000) * 100) / 100;
    return { orderedStops: stops || [], originalKm: km, optimizedKm: km, savedKm: 0, savedPct: 0 };
  }

  const validOrigin =
    origin && origin.lat != null && origin.lng != null
      ? { lat: Number(origin.lat), lng: Number(origin.lng) }
      : { lat: Number(stops[0].lat), lng: Number(stops[0].lng) };

  const normalized = stops.map((s) => ({
    ...s,
    lat: Number(s.lat),
    lng: Number(s.lng),
  }));

  const originalMeters = totalRouteMeters(validOrigin, normalized);

  // 1. Nearest Neighbor desde el origen
  const remaining = [...normalized];
  const nnOrder = [];
  let current = validOrigin;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineMeters(current.lat, current.lng, remaining[i].lat, remaining[i].lng);
      const dist = d == null ? Infinity : d;
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    const [picked] = remaining.splice(bestIdx, 1);
    nnOrder.push(picked);
    current = picked;
  }

  // 2. Mejora local 2-opt manteniendo el origen fijo
  let route = [...nnOrder];
  let improved = true;
  let iterations = 0;
  while (improved && iterations < 50) {
    improved = false;
    iterations++;
    let bestMeters = totalRouteMeters(validOrigin, route);

    for (let i = 0; i < route.length - 1; i++) {
      for (let j = i + 1; j < route.length; j++) {
        const candidate = [
          ...route.slice(0, i),
          ...route.slice(i, j + 1).reverse(),
          ...route.slice(j + 1),
        ];
        const candidateMeters = totalRouteMeters(validOrigin, candidate);
        if (candidateMeters + 0.5 < bestMeters) {
          route = candidate;
          bestMeters = candidateMeters;
          improved = true;
        }
      }
    }
  }

  const optimizedMeters = totalRouteMeters(validOrigin, route);
  const originalKm = Math.round((originalMeters / 1000) * 100) / 100;
  const optimizedKm = Math.round((optimizedMeters / 1000) * 100) / 100;
  const savedKm = Math.max(0, Math.round((originalKm - optimizedKm) * 100) / 100);
  const savedPct = originalKm > 0 ? Math.round((savedKm / originalKm) * 1000) / 10 : 0;

  return {
    orderedStops: route,
    originalKm,
    optimizedKm,
    savedKm,
    savedPct,
  };
}

module.exports = { optimizeStops };
