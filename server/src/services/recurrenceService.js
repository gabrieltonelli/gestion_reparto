const DIAS_SEMANA_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DIAS_SEMANA_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES_NOMBRES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

function parseIsoDate(isoStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoStr || '').trim());
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function formatUtcDate(date) {
  return date.toISOString().slice(0, 10);
}

function makeUtcDate(year, month1To12, day) {
  return new Date(Date.UTC(year, month1To12 - 1, day));
}

function daysInMonthUtc(year, month1To12) {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

function addDaysIso(isoStr, days) {
  const p = parseIsoDate(isoStr);
  if (!p) return null;
  const d = makeUtcDate(p.year, p.month, p.day);
  d.setUTCDate(d.getUTCDate() + Number(days || 0));
  return formatUtcDate(d);
}

function addMonthsIso(isoStr, months) {
  const p = parseIsoDate(isoStr);
  if (!p) return null;
  const totalMonths = (p.year * 12 + (p.month - 1)) + Number(months || 0);
  const newYear = Math.floor(totalMonths / 12);
  const newMonth = (totalMonths % 12) + 1;
  const clampedDay = Math.min(p.day, daysInMonthUtc(newYear, newMonth));
  return formatUtcDate(makeUtcDate(newYear, newMonth, clampedDay));
}

function getIsoDow(isoStr) {
  const p = parseIsoDate(isoStr);
  if (!p) return 1;
  return makeUtcDate(p.year, p.month, p.day).getUTCDay();
}

/**
 * Calcula la fecha YYYY-MM-DD del N-ésimo (1..4 o -1 último) día de semana (0..6) de un mes.
 */
function resolveOrdinalWeekdayInMonth(year, month1To12, ordinal, weekday0To6) {
  const totalDays = daysInMonthUtc(year, month1To12);
  const ord = Number(ordinal);
  const targetDow = Number(weekday0To6);

  if (ord === -1) {
    const lastDate = makeUtcDate(year, month1To12, totalDays);
    const diff = (lastDate.getUTCDay() - targetDow + 7) % 7;
    return formatUtcDate(makeUtcDate(year, month1To12, totalDays - diff));
  }

  const clampedOrd = Math.max(1, Math.min(4, ord || 1));
  const firstDow = makeUtcDate(year, month1To12, 1).getUTCDay();
  const offset = (targetDow - firstDow + 7) % 7;
  const day = 1 + offset + (clampedOrd - 1) * 7;
  if (day > totalDays) {
    // Fallback al último existente si el mes no tiene 5ta ocurrencia aunque solo pedimos hasta 4
    const lastDate = makeUtcDate(year, month1To12, totalDays);
    const diff = (lastDate.getUTCDay() - targetDow + 7) % 7;
    return formatUtcDate(makeUtcDate(year, month1To12, totalDays - diff));
  }
  return formatUtcDate(makeUtcDate(year, month1To12, day));
}

/**
 * Genera todas las fechas YYYY-MM-DD materializadas para una programación única o cíclica estilo Google Calendar.
 */
function generateRecurrenceDates(rule = {}) {
  const fechaInicio = String(rule.fecha_inicio || rule.fecha || '').slice(0, 10);
  const startParts = parseIsoDate(fechaInicio);
  if (!startParts) {
    throw new Error('La fecha de inicio debe tener formato AAAA-MM-DD.');
  }

  if (!rule.es_ciclica) {
    return [fechaInicio];
  }

  const periodicidad = ['diaria', 'semanal', 'quincenal', 'mensual', 'anual'].includes(rule.periodicidad)
    ? rule.periodicidad
    : 'semanal';
  const intervalo = Math.max(1, parseInt(rule.intervalo, 10) || 1);
  const finTipo = ['nunca', 'fecha', 'ocurrencias'].includes(rule.fin_tipo) ? rule.fin_tipo : 'nunca';

  const horizonMonths = Math.max(1, Number(process.env.AGENDA_RECURRENCE_HORIZON_MONTHS || 3));
  const hardMax = Math.max(1, Number(process.env.AGENDA_RECURRENCE_MAX_OCCURRENCES || 60));

  let maxCount = hardMax;
  let endDate = addMonthsIso(
    fechaInicio,
    periodicidad === 'anual' ? Math.max(horizonMonths, 24) : horizonMonths
  );

  if (finTipo === 'fecha' && rule.fecha_fin) {
    const finStr = String(rule.fecha_fin).slice(0, 10);
    if (!parseIsoDate(finStr)) {
      throw new Error('La fecha de finalización debe tener formato AAAA-MM-DD.');
    }
    if (finStr < fechaInicio) {
      throw new Error('La fecha de finalización no puede ser anterior a la fecha de inicio.');
    }
    endDate = finStr;
  } else if (finTipo === 'ocurrencias') {
    const requested = Math.max(1, parseInt(rule.max_ocurrencias, 10) || 1);
    maxCount = Math.min(requested, hardMax);
    endDate = addMonthsIso(fechaInicio, periodicidad === 'anual' ? 120 : 48);
  }

  const dates = [];
  const pushIfValid = (iso) => {
    if (!iso || iso < fechaInicio || iso > endDate) return false;
    if (dates[dates.length - 1] !== iso && !dates.includes(iso)) {
      dates.push(iso);
    }
    return dates.length < maxCount;
  };

  if (periodicidad === 'diaria') {
    let cursor = fechaInicio;
    let safety = 0;
    while (cursor <= endDate && dates.length < maxCount && safety < 2000) {
      pushIfValid(cursor);
      cursor = addDaysIso(cursor, intervalo);
      safety++;
    }
  } else if (periodicidad === 'semanal' || periodicidad === 'quincenal') {
    const stepWeeks = periodicidad === 'quincenal' ? intervalo * 2 : intervalo;
    const rawDays = Array.isArray(rule.dias_semana) ? rule.dias_semana : [];
    const normalizedDays = [...new Set(rawDays.map((d) => Number(d)).filter((d) => d >= 0 && d <= 6))];
    const selectedDays = normalizedDays.length > 0 ? normalizedDays : [getIsoDow(fechaInicio)];

    // Ordenar días respetando la semana lun->dom (1..6, luego 0)
    const orderedWeekDays = [...selectedDays].sort((a, b) => {
      const oa = a === 0 ? 7 : a;
      const ob = b === 0 ? 7 : b;
      return oa - ob;
    });

    const startDow = getIsoDow(fechaInicio);
    const diffToMonday = startDow === 0 ? -6 : 1 - startDow;
    let weekMonday = addDaysIso(fechaInicio, diffToMonday);
    let safety = 0;

    while (weekMonday <= endDate && dates.length < maxCount && safety < 1000) {
      for (const dow of orderedWeekDays) {
        const offsetFromMonday = dow === 0 ? 6 : dow - 1;
        const candidate = addDaysIso(weekMonday, offsetFromMonday);
        if (!pushIfValid(candidate) && dates.length >= maxCount) break;
      }
      weekMonday = addDaysIso(weekMonday, stepWeeks * 7);
      safety++;
    }
  } else if (periodicidad === 'mensual') {
    const modoMensual = rule.modo_mensual === 'ordinal_semana' ? 'ordinal_semana' : 'dia_mes';
    const diaMes = Math.max(1, Math.min(31, parseInt(rule.dia_mes, 10) || startParts.day));
    const ordinalSemana =
      rule.ordinal_semana !== undefined && rule.ordinal_semana !== null && rule.ordinal_semana !== ''
        ? Number(rule.ordinal_semana)
        : Math.min(4, Math.ceil(startParts.day / 7));
    const diaSemanaMensual =
      rule.dia_semana_mensual !== undefined && rule.dia_semana_mensual !== null && rule.dia_semana_mensual !== ''
        ? Number(rule.dia_semana_mensual)
        : getIsoDow(fechaInicio);

    let monthOffset = 0;
    let safety = 0;
    while (dates.length < maxCount && safety < 500) {
      const totalM = startParts.year * 12 + (startParts.month - 1) + monthOffset;
      const y = Math.floor(totalM / 12);
      const m = (totalM % 12) + 1;
      const candidate =
        modoMensual === 'ordinal_semana'
          ? resolveOrdinalWeekdayInMonth(y, m, ordinalSemana, diaSemanaMensual)
          : formatUtcDate(makeUtcDate(y, m, Math.min(diaMes, daysInMonthUtc(y, m))));

      if (candidate > endDate) break;
      pushIfValid(candidate);
      monthOffset += intervalo;
      safety++;
    }
  } else if (periodicidad === 'anual') {
    const mesAnual = Math.max(1, Math.min(12, parseInt(rule.mes_anual, 10) || startParts.month));
    const modoMensual = rule.modo_mensual === 'ordinal_semana' ? 'ordinal_semana' : 'dia_mes';
    const diaMes = Math.max(1, Math.min(31, parseInt(rule.dia_mes, 10) || startParts.day));
    const ordinalSemana =
      rule.ordinal_semana !== undefined && rule.ordinal_semana !== null && rule.ordinal_semana !== ''
        ? Number(rule.ordinal_semana)
        : Math.min(4, Math.ceil(startParts.day / 7));
    const diaSemanaMensual =
      rule.dia_semana_mensual !== undefined && rule.dia_semana_mensual !== null && rule.dia_semana_mensual !== ''
        ? Number(rule.dia_semana_mensual)
        : getIsoDow(fechaInicio);

    let yearCursor = startParts.year;
    let safety = 0;
    while (dates.length < maxCount && safety < 100) {
      const candidate =
        modoMensual === 'ordinal_semana'
          ? resolveOrdinalWeekdayInMonth(yearCursor, mesAnual, ordinalSemana, diaSemanaMensual)
          : formatUtcDate(makeUtcDate(yearCursor, mesAnual, Math.min(diaMes, daysInMonthUtc(yearCursor, mesAnual))));

      if (candidate > endDate) break;
      pushIfValid(candidate);
      yearCursor += intervalo;
      safety++;
    }
  }

  return dates.sort();
}

function describeRecurrenceRule(rule = {}) {
  if (!rule.es_ciclica) return 'Por única vez';

  const periodicidad = rule.periodicidad || 'semanal';
  const intervalo = Math.max(1, parseInt(rule.intervalo, 10) || 1);
  const startParts = parseIsoDate(rule.fecha_inicio || rule.fecha) || { year: 2026, month: 1, day: 1 };
  const ordinalNames = { 1: '1er', 2: '2do', 3: '3er', 4: '4to', '-1': 'último' };

  let baseDesc = '';
  if (periodicidad === 'diaria') {
    baseDesc = intervalo === 1 ? 'Diaria (todos los días)' : `Cada ${intervalo} días`;
  } else if (periodicidad === 'semanal' || periodicidad === 'quincenal') {
    const rawDays = Array.isArray(rule.dias_semana) ? rule.dias_semana : [];
    const days = rawDays.length > 0 ? rawDays : [getIsoDow(rule.fecha_inicio || rule.fecha)];
    const labels = [...new Set(days.map(Number))]
      .sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b))
      .map((d) => DIAS_SEMANA_CORTOS[d]);
    if (periodicidad === 'quincenal') {
      baseDesc = `Quincenal (cada ${intervalo * 2} sem.) · ${labels.join(', ')}`;
    } else {
      baseDesc = intervalo === 1 ? `Semanal · ${labels.join(', ')}` : `Cada ${intervalo} semanas · ${labels.join(', ')}`;
    }
  } else if (periodicidad === 'mensual') {
    const prefix = intervalo === 1 ? 'Mensual' : `Cada ${intervalo} meses`;
    if (rule.modo_mensual === 'ordinal_semana') {
      const ord = ordinalNames[Number(rule.ordinal_semana || 1)] || '1er';
      const dow = DIAS_SEMANA_LARGOS[Number(rule.dia_semana_mensual ?? 1)];
      baseDesc = `${prefix} · El ${ord} ${dow} del mes`;
    } else {
      const dMes = parseInt(rule.dia_mes, 10) || startParts.day;
      baseDesc = `${prefix} · Día ${dMes} de cada mes`;
    }
  } else if (periodicidad === 'anual') {
    const prefix = intervalo === 1 ? 'Anual' : `Cada ${intervalo} años`;
    const mesName = MESES_NOMBRES[(parseInt(rule.mes_anual, 10) || startParts.month) - 1] || 'enero';
    if (rule.modo_mensual === 'ordinal_semana') {
      const ord = ordinalNames[Number(rule.ordinal_semana || 1)] || '1er';
      const dow = DIAS_SEMANA_LARGOS[Number(rule.dia_semana_mensual ?? 1)];
      baseDesc = `${prefix} · El ${ord} ${dow} de ${mesName}`;
    } else {
      const dMes = parseInt(rule.dia_mes, 10) || startParts.day;
      baseDesc = `${prefix} · ${dMes} de ${mesName}`;
    }
  }

  let finDesc = 'Sin fecha límite';
  if (rule.fin_tipo === 'fecha' && rule.fecha_fin) {
    finDesc = `Hasta ${rule.fecha_fin}`;
  } else if (rule.fin_tipo === 'ocurrencias' && rule.max_ocurrencias) {
    finDesc = `${rule.max_ocurrencias} salidas`;
  }

  return `${baseDesc} · ${finDesc}`;
}

function computePeriodRange({ periodo = 'semanal', fecha_ref, mes } = {}) {
  if (periodo === 'mensual') {
    const refMes = /^\d{4}-\d{2}$/.test(String(mes || '').trim())
      ? String(mes).trim()
      : new Date().toISOString().slice(0, 7);
    const [y, m] = refMes.split('-').map(Number);
    const lastDay = daysInMonthUtc(y, m);
    const desde = `${refMes}-01`;
    const hasta = `${refMes}-${String(lastDay).padStart(2, '0')}`;
    const mesNombre = MESES_NOMBRES[m - 1] || refMes;
    const label = `${mesNombre.charAt(0).toUpperCase() + mesNombre.slice(1)} ${y}`;
    return { periodo: 'mensual', desde, hasta, label };
  }

  const refIso = parseIsoDate(fecha_ref) ? String(fecha_ref).slice(0, 10) : new Date().toISOString().slice(0, 10);
  const dow = getIsoDow(refIso);
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const desde = addDaysIso(refIso, diffToMonday);
  const hasta = addDaysIso(desde, 6);
  return {
    periodo: 'semanal',
    desde,
    hasta,
    label: `Semana del ${desde} al ${hasta}`,
  };
}

module.exports = {
  generateRecurrenceDates,
  describeRecurrenceRule,
  computePeriodRange,
  addDaysIso,
};
