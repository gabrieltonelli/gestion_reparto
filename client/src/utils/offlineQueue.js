const QUEUE_KEY = 'ge_offline_ops';

export function getQueuedOps() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

export function enqueueOp(op) {
  const list = getQueuedOps();
  list.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    ...op,
  });
  localStorage.setItem(QUEUE_KEY, JSON.stringify(list));
  return list.length;
}

export async function flushQueue(apiFetch) {
  const list = getQueuedOps();
  if (list.length === 0) return { synced: 0, remaining: 0 };

  const remaining = [];
  let synced = 0;

  for (const op of list) {
    try {
      await apiFetch(op.path, {
        method: op.method || 'POST',
        body: JSON.stringify(op.body),
      });
      synced++;
    } catch (err) {
      // Si es un error de red o 5xx, conservar en cola; si es 4xx, descartar para no trabar la cola
      if (!err.status || err.status >= 500) {
        remaining.push(op);
      }
    }
  }

  if (remaining.length === 0) {
    localStorage.removeItem(QUEUE_KEY);
  } else {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  }

  return { synced, remaining: remaining.length };
}
