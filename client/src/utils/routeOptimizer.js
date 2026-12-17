export function haversineMeters(lat1, lng1, lat2, lng2) {
  if (
    lat1 === null ||
    lat1 === undefined ||
    lng1 === null ||
    lng1 === undefined ||
    lat2 === null ||
    lat2 === undefined ||
    lng2 === null ||
    lng2 === undefined
  ) {
    return null;
  }
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLng = toRad(Number(lng2) - Number(lng1));
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(Number(lat1))) * Math.cos(toRad(Number(lat2))) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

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
 * Ordena las paradas optimizando el recorrido desde un punto de origen (Nearest Neighbor + 2-opt).
 */
export function optimizeStops(origin, stops) {
  if (!Array.isArray(stops) || stops.length === 0) {
    return { orderedStops: [], totalKm: 0 };
  }
  if (stops.length === 1) {
    const km = Math.round((totalRouteMeters(origin, stops) / 1000) * 100) / 100;
    return { orderedStops: [...stops], totalKm: km };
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

  // 1. Nearest Neighbor desde el origen
  const remaining = [...normalized];
  const route = [];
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
    route.push(picked);
    current = picked;
  }

  // 2. Mejora local 2-opt manteniendo el origen fijo
  let improved = true;
  let iterations = 0;
  while (improved && iterations < 50) {
    improved = false;
    iterations += 1;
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
          route.splice(0, route.length, ...candidate);
          bestMeters = candidateMeters;
          improved = true;
        }
      }
    }
  }

  const totalKm = Math.round((totalRouteMeters(validOrigin, route) / 1000) * 100) / 100;
  return { orderedStops: route, totalKm };
}

/**
 * Consulta opcional al servicio OSRM configurado para obtener la traza vial siguiendo calles reales.
 * Retorna null si está deshabilitado, sin conexión o ante timeout.
 */
export async function fetchOsrmDrivingRoute(waypoints, signal) {
  const baseUrl = (import.meta.env.VITE_OSRM_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!baseUrl || !Array.isArray(waypoints) || waypoints.length < 2) {
    return null;
  }

  const coordsParam = waypoints.map((p) => `${Number(p[1])},${Number(p[0])}`).join(';');
  const url = `${baseUrl}/route/v1/driving/${coordsParam}?overview=full&geometries=geojson`;

  const timeoutController = new AbortController();
  const timer = setTimeout(() => timeoutController.abort(), 4000);
  const onParentAbort = () => timeoutController.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timer);
      return null;
    }
    signal.addEventListener('abort', onParentAbort, { once: true });
  }

  try {
    const res = await fetch(url, { signal: timeoutController.signal });
    if (!res.ok) return null;
    const data = await res.json();
    const route = data?.routes?.[0];
    const coords = route?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return null;

    return {
      coordinates: coords.map(([lng, lat]) => [lat, lng]),
      distanceKm: Math.round((Number(route.distance || 0) / 1000) * 10) / 10,
      durationMin: Math.max(1, Math.round(Number(route.duration || 0) / 60)),
    };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onParentAbort);
  }
}
