const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export async function apiFetch(path, options = {}) {
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
  const headers = {
    ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch (e) {
    if (/<html|<!doctype html/i.test(text)) {
      const preMatch = text.match(/<pre>([\s\S]*?)<\/pre>/i);
      const detail = preMatch ? preMatch[1].replace(/<[^>]+>/g, '').trim() : '';
      data = {
        error: detail
          ? `Servicio no disponible en el backend (${response.status}): ${detail}. Verificá que el backend esté actualizado y desplegado.`
          : `Respuesta inesperada del servidor (HTTP ${response.status}). Verificá que el backend esté actualizado y en ejecución.`,
      };
    } else {
      data = { message: text };
    }
  }

  if (!response.ok) {
    const err = new Error(data.error || data.message || `Error HTTP ${response.status}`);
    err.status = response.status;
    err.code = data.code;
    err.data = data;
    throw err;
  }

  return data;
}
