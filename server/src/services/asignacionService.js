function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Evalúa una asignación de plan o producto a una fecha de referencia (YYYY-MM-DD),
 * resolviendo el vencimiento efectivo ("lo que se cumpla primero") y su estado operativo.
 */
function evaluateAssignment(asig, refDateStr = todayIsoDate()) {
  const plain = typeof asig?.toJSON === 'function' ? asig.toJSON() : { ...asig };
  const refDate = String(refDateStr || todayIsoDate()).slice(0, 10);

  let vencimiento_efectivo = null;
  let origen_vencimiento = null;

  if (plain.tipo === 'plan') {
    const asigVenc = plain.fecha_vencimiento || null;
    const planVenc = plain.plan?.vigente_hasta || null;

    if (asigVenc && planVenc) {
      if (asigVenc === planVenc) {
        vencimiento_efectivo = asigVenc;
        origen_vencimiento = 'ambos';
      } else if (asigVenc < planVenc) {
        vencimiento_efectivo = asigVenc;
        origen_vencimiento = 'asignacion';
      } else {
        vencimiento_efectivo = planVenc;
        origen_vencimiento = 'plan';
      }
    } else if (asigVenc) {
      vencimiento_efectivo = asigVenc;
      origen_vencimiento = 'asignacion';
    } else if (planVenc) {
      vencimiento_efectivo = planVenc;
      origen_vencimiento = 'plan';
    }
  } else if (plain.tipo === 'producto') {
    vencimiento_efectivo = plain.fecha_vencimiento || null;
    origen_vencimiento = plain.fecha_vencimiento ? 'asignacion' : null;
  }

  let estado_efectivo = 'activo';
  const catalogInactive =
    (plain.tipo === 'plan' && plain.plan && plain.plan.activo === false) ||
    (plain.tipo === 'producto' && plain.producto && plain.producto.activo === false);

  if (!plain.activo || catalogInactive) {
    estado_efectivo = 'inactivo';
  } else if (vencimiento_efectivo && refDate > vencimiento_efectivo) {
    estado_efectivo = 'vencido';
  } else if (plain.tipo === 'plan' && plain.plan?.vigente_desde && refDate < plain.plan.vigente_desde) {
    estado_efectivo = 'programado';
  } else if (plain.pausado_hasta && refDate <= plain.pausado_hasta) {
    estado_efectivo = 'pausado';
  }

  return {
    ...plain,
    vencimiento_efectivo,
    origen_vencimiento,
    estado_efectivo,
    esta_pausado: estado_efectivo === 'pausado',
    esta_vencido: estado_efectivo === 'vencido',
  };
}

function serializeClienteWithAssignments(cliente, refDateStr = todayIsoDate()) {
  const plain = typeof cliente?.toJSON === 'function' ? cliente.toJSON() : { ...cliente };
  const sorted = [...(plain.asignaciones || [])].sort(
    (a, b) => new Date(b.asignado_at || b.created_at || 0) - new Date(a.asignado_at || a.created_at || 0)
  );
  return {
    ...plain,
    asignaciones: sorted.map((a) => evaluateAssignment(a, refDateStr)),
  };
}

module.exports = {
  todayIsoDate,
  evaluateAssignment,
  serializeClienteWithAssignments,
};
