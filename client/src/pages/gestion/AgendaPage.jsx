import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  X,
  Sparkles,
  CalendarClock,
  FileCheck2,
  CalendarDays,
  List,
  ChevronLeft,
  ChevronRight,
  Repeat,
  Send,
  Copy,
  MessageCircle,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';

const WEEKDAYS_MON_FIRST = [
  { dow: 1, short: 'Lun', full: 'Lunes' },
  { dow: 2, short: 'Mar', full: 'Martes' },
  { dow: 3, short: 'Mié', full: 'Miércoles' },
  { dow: 4, short: 'Jue', full: 'Jueves' },
  { dow: 5, short: 'Vie', full: 'Viernes' },
  { dow: 6, short: 'Sáb', full: 'Sábado' },
  { dow: 0, short: 'Dom', full: 'Domingo' },
];

const MESES_LARGO = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const ORDINALES = [
  { value: 1, label: '1er' },
  { value: 2, label: '2do' },
  { value: 3, label: '3er' },
  { value: 4, label: '4to' },
  { value: -1, label: 'Último' },
];

function todayLocalIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoParts(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return { year: new Date().getFullYear(), month: new Date().getMonth() + 1, day: new Date().getDate() };
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

function formatIsoUtc(year, month1To12, day) {
  return `${year}-${String(month1To12).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getIsoDow(iso) {
  const { year, month, day } = parseIsoParts(iso);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function buildMonthGrid(year, month1To12) {
  const firstOfMonth = new Date(Date.UTC(year, month1To12 - 1, 1));
  const firstDow = firstOfMonth.getUTCDay();
  const offsetToMonday = firstDow === 0 ? -6 : 1 - firstDow;
  const gridStart = new Date(Date.UTC(year, month1To12 - 1, 1 + offsetToMonday));

  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setUTCDate(gridStart.getUTCDate() + i);
    const iso = d.toISOString().slice(0, 10);
    cells.push({
      iso,
      dayNum: d.getUTCDate(),
      inCurrentMonth: d.getUTCMonth() + 1 === month1To12 && d.getUTCFullYear() === year,
    });
  }
  return {
    cells,
    desde: cells[0].iso,
    hasta: cells[cells.length - 1].iso,
  };
}

function buildRulePreview(form) {
  if (!form.es_ciclica) {
    return `Se creará una única salida el ${form.fecha}.`;
  }
  const intervalo = Math.max(1, Number(form.intervalo || 1));
  const startParts = parseIsoParts(form.fecha);
  const ordLabel = ORDINALES.find((o) => Number(o.value) === Number(form.ordinal_semana))?.label || '1er';
  const dowLabel = WEEKDAYS_MON_FIRST.find((w) => w.dow === Number(form.dia_semana_mensual))?.full || 'Lunes';
  const mesLabel = MESES_LARGO[(Number(form.mes_anual || startParts.month) - 1 + 12) % 12];

  let base = '';
  if (form.periodicidad === 'diaria') {
    base = intervalo === 1 ? 'Todos los días' : `Cada ${intervalo} días`;
  } else if (form.periodicidad === 'semanal' || form.periodicidad === 'quincenal') {
    const days = (form.dias_semana || []).length > 0 ? form.dias_semana : [getIsoDow(form.fecha)];
    const labels = WEEKDAYS_MON_FIRST.filter((w) => days.includes(w.dow)).map((w) => w.short);
    base =
      form.periodicidad === 'quincenal'
        ? `Cada ${intervalo * 2} semanas (${labels.join(', ')})`
        : `${intervalo === 1 ? 'Cada semana' : `Cada ${intervalo} semanas`} (${labels.join(', ')})`;
  } else if (form.periodicidad === 'mensual') {
    const cada = intervalo === 1 ? 'Cada mes' : `Cada ${intervalo} meses`;
    base =
      form.modo_mensual === 'ordinal_semana'
        ? `${cada}, el ${ordLabel.toLowerCase()} ${dowLabel.toLowerCase()} del mes`
        : `${cada}, el día ${form.dia_mes || startParts.day}`;
  } else if (form.periodicidad === 'anual') {
    const cada = intervalo === 1 ? 'Cada año' : `Cada ${intervalo} años`;
    base =
      form.modo_mensual === 'ordinal_semana'
        ? `${cada} en ${mesLabel}, el ${ordLabel.toLowerCase()} ${dowLabel.toLowerCase()}`
        : `${cada}, el ${form.dia_mes || startParts.day} de ${mesLabel}`;
  }

  let fin = 'sin fecha de finalización (materializa horizonte configurable)';
  if (form.fin_tipo === 'fecha' && form.fecha_fin) {
    fin = `hasta el ${form.fecha_fin}`;
  } else if (form.fin_tipo === 'ocurrencias') {
    fin = `durante ${Math.max(1, Number(form.max_ocurrencias || 1))} salida(s)`;
  }

  return `${base}, desde ${form.fecha}, ${fin}.`;
}

function createInitialForm(defaultDate, recorridos = [], operarios = []) {
  const parts = parseIsoParts(defaultDate);
  const dow = getIsoDow(defaultDate);
  return {
    fecha: defaultDate,
    recorrido_id: recorridos[0]?.id || '',
    operario_id: operarios[0]?.id || '',
    hora_inicio: '08:00',
    hora_fin: '13:30',
    observaciones: '',
    es_ciclica: true,
    periodicidad: 'semanal',
    intervalo: 1,
    dias_semana: [dow],
    modo_mensual: 'dia_mes',
    dia_mes: parts.day,
    ordinal_semana: Math.min(4, Math.ceil(parts.day / 7)),
    dia_semana_mensual: dow,
    mes_anual: parts.month,
    fin_tipo: 'nunca',
    fecha_fin: '',
    max_ocurrencias: 6,
  };
}

export default function AgendaPage() {
  const todayIso = useMemo(() => todayLocalIso(), []);
  const todayParts = useMemo(() => parseIsoParts(todayIso), [todayIso]);

  const [viewMode, setViewMode] = useState('lista');
  const [calMonth, setCalMonth] = useState({ year: todayParts.year, month: todayParts.month });
  const [selectedDay, setSelectedDay] = useState(todayIso);

  const [agendas, setAgendas] = useState([]);
  const [recorridos, setRecorridos] = useState([]);
  const [operarios, setOperarios] = useState([]);
  const [fechaFiltro, setFechaFiltro] = useState('');
  const [operarioFiltro, setOperarioFiltro] = useState('');
  const [recorridoFiltro, setRecorridoFiltro] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [savingAgenda, setSavingAgenda] = useState(false);
  const [formError, setFormError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [receiptModal, setReceiptModal] = useState(null);
  const [reprogModal, setReprogModal] = useState(null);
  const [reprogForm, setReprogForm] = useState({ nueva_fecha: '', observaciones: '' });
  const [form, setForm] = useState(() => createInitialForm(todayIso));

  const [resumenModal, setResumenModal] = useState({
    open: false,
    operario_id: 'todos',
    periodo: 'semanal',
    fecha_ref: todayIso,
    mes: todayIso.slice(0, 7),
    enviar_email: true,
    enviar_push: true,
    loading: false,
    sending: false,
    data: null,
    feedback: '',
    error: '',
  });

  const monthGrid = useMemo(() => buildMonthGrid(calMonth.year, calMonth.month), [calMonth]);

  const loadAll = async () => {
    const params = new URLSearchParams();
    if (viewMode === 'calendario') {
      params.set('desde', monthGrid.desde);
      params.set('hasta', monthGrid.hasta);
    } else if (fechaFiltro) {
      params.set('fecha', fechaFiltro);
    }
    if (operarioFiltro) params.set('operario_id', operarioFiltro);
    if (recorridoFiltro) params.set('recorrido_id', recorridoFiltro);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const [aRes, rRes, uRes] = await Promise.all([
      apiFetch(`/gestion/agenda${qs}`),
      apiFetch('/gestion/recorridos'),
      apiFetch('/gestion/usuarios'),
    ]);
    setAgendas(aRes.agendas || []);
    setRecorridos(rRes.recorridos || []);
    setOperarios((uRes.usuarios || []).filter((u) => u.rol === 'operario' && u.habilitado));
  };

  useEffect(() => {
    loadAll();
  }, [viewMode, calMonth.year, calMonth.month, fechaFiltro, operarioFiltro, recorridoFiltro]);

  const openProgramarModal = (baseDate = todayIso) => {
    setFormError('');
    setForm(createInitialForm(baseDate, recorridos, operarios));
    setModalOpen(true);
  };

  const handleStartDateChange = (newDate) => {
    if (!newDate) {
      setForm((prev) => ({ ...prev, fecha: '' }));
      return;
    }
    const parts = parseIsoParts(newDate);
    const dow = getIsoDow(newDate);
    setForm((prev) => ({
      ...prev,
      fecha: newDate,
      dias_semana: prev.dias_semana.length <= 1 ? [dow] : prev.dias_semana,
      dia_mes: parts.day,
      ordinal_semana: Math.min(4, Math.ceil(parts.day / 7)),
      dia_semana_mensual: dow,
      mes_anual: parts.month,
    }));
  };

  const toggleWeekdayChip = (dow) => {
    setForm((prev) => {
      const exists = prev.dias_semana.includes(dow);
      if (exists && prev.dias_semana.length === 1) return prev;
      const next = exists ? prev.dias_semana.filter((d) => d !== dow) : [...prev.dias_semana, dow];
      return { ...prev, dias_semana: next };
    });
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    setSavingAgenda(true);
    setFormError('');
    try {
      const res = await apiFetch('/gestion/agenda/generar', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          operario_id: form.operario_id || null,
          intervalo: Number(form.intervalo || 1),
          dia_mes: form.dia_mes ? Number(form.dia_mes) : null,
          ordinal_semana: form.ordinal_semana !== undefined ? Number(form.ordinal_semana) : null,
          dia_semana_mensual: form.dia_semana_mensual !== undefined ? Number(form.dia_semana_mensual) : null,
          mes_anual: form.mes_anual ? Number(form.mes_anual) : null,
          max_ocurrencias: form.max_ocurrencias ? Number(form.max_ocurrencias) : null,
        }),
      });
      setModalOpen(false);
      setStatusMsg(res.message || 'Agenda generada correctamente.');
      setSelectedDay(form.fecha);
      await loadAll();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSavingAgenda(false);
    }
  };

  const handleAssignOperario = async (agendaId, operarioId) => {
    await apiFetch(`/gestion/agenda/${agendaId}`, {
      method: 'PUT',
      body: JSON.stringify({ operario_id: operarioId || null }),
    });
    loadAll();
  };

  const handleOptimizeAgenda = async (agendaId) => {
    const res = await apiFetch(`/gestion/agenda/${agendaId}/optimizar`, { method: 'POST' });
    setStatusMsg(res.message);
    loadAll();
  };

  const handleDeleteAgenda = async (ag) => {
    const res = await apiFetch(`/gestion/agenda/${ag.id}`, { method: 'DELETE' });
    setStatusMsg(res.message);
    loadAll();
  };

  const handleCancelSerie = async (serieId) => {
    const res = await apiFetch(`/gestion/agenda/series/${serieId}`, { method: 'DELETE' });
    setStatusMsg(res.message);
    loadAll();
  };

  const openReprogramar = (ent) => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setReprogModal(ent);
    setReprogForm({ nueva_fecha: tomorrow.toISOString().slice(0, 10), observaciones: '' });
  };

  const submitReprogramar = async (e) => {
    e.preventDefault();
    if (!reprogModal) return;
    const res = await apiFetch(`/gestion/entregas/${reprogModal.id}/reprogramar`, {
      method: 'POST',
      body: JSON.stringify(reprogForm),
    });
    setReprogModal(null);
    setStatusMsg(res.message);
    loadAll();
  };

  const shiftMonth = (delta) => {
    setCalMonth((prev) => {
      const total = prev.year * 12 + (prev.month - 1) + delta;
      return { year: Math.floor(total / 12), month: (total % 12) + 1 };
    });
  };

  const goToday = () => {
    setCalMonth({ year: todayParts.year, month: todayParts.month });
    setSelectedDay(todayIso);
  };

  const loadResumenPreview = async (overrides = {}) => {
    const nextState = {
      operario_id: overrides.operario_id ?? resumenModal.operario_id,
      periodo: overrides.periodo ?? resumenModal.periodo,
      fecha_ref: overrides.fecha_ref ?? resumenModal.fecha_ref,
      mes: overrides.mes ?? resumenModal.mes,
    };
    setResumenModal((prev) => ({ ...prev, ...overrides, loading: true, error: '', feedback: '' }));
    try {
      const q = new URLSearchParams({
        operario_id: nextState.operario_id,
        periodo: nextState.periodo,
        fecha_ref: nextState.fecha_ref,
        mes: nextState.mes,
      });
      const data = await apiFetch(`/gestion/agenda/resumen-operario?${q.toString()}`);
      setResumenModal((prev) => ({ ...prev, loading: false, data }));
    } catch (err) {
      setResumenModal((prev) => ({ ...prev, loading: false, error: err.message }));
    }
  };

  const openResumenModal = () => {
    setResumenModal((prev) => ({ ...prev, open: true, feedback: '', error: '' }));
    loadResumenPreview();
  };

  const handleSendResumen = async () => {
    setResumenModal((prev) => ({ ...prev, sending: true, error: '', feedback: '' }));
    try {
      const res = await apiFetch('/gestion/agenda/resumen-operario/enviar', {
        method: 'POST',
        body: JSON.stringify({
          operario_id: resumenModal.operario_id,
          periodo: resumenModal.periodo,
          fecha_ref: resumenModal.fecha_ref,
          mes: resumenModal.mes,
          enviar_email: resumenModal.enviar_email,
          enviar_push: resumenModal.enviar_push,
        }),
      });
      setResumenModal((prev) => ({
        ...prev,
        sending: false,
        feedback: res.message || 'Resumen enviado correctamente.',
      }));
    } catch (err) {
      setResumenModal((prev) => ({ ...prev, sending: false, error: err.message }));
    }
  };

  const agendasByDate = useMemo(() => {
    const map = new Map();
    for (const ag of agendas) {
      if (!map.has(ag.fecha)) map.set(ag.fecha, []);
      map.get(ag.fecha).push(ag);
    }
    return map;
  }, [agendas]);

  const selectedDayAgendas = useMemo(() => {
    return agendasByDate.get(selectedDay) || [];
  }, [agendasByDate, selectedDay]);

  const renderAgendaCard = (ag) => (
    <div key={ag.id} className="ge-card" data-testid="agenda-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="ge-badge ge-badge-info">{ag.fecha}</span>
            <h3 style={{ margin: 0 }}>{ag.recorrido?.nombre}</h3>
            <span className={`ge-badge ${ag.estado === 'completada' ? 'ge-badge-success' : 'ge-badge-warning'}`}>{ag.estado}</span>
            {ag.serie && (
              <span className="ge-badge ge-badge-info" title={ag.serie.descripcion_regla}>
                <Repeat size={12} /> {ag.serie.descripcion_regla || ag.serie.periodicidad}
              </span>
            )}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-soft)', marginTop: 4 }}>
            Horario: {ag.hora_inicio} - {ag.hora_fin} · Base: {ag.puntoDespacho?.nombre || '-'}
            {ag.observaciones ? ` · ${ag.observaciones}` : ''}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="ge-btn ge-btn-sm" onClick={() => handleOptimizeAgenda(ag.id)}>
            <Sparkles size={14} /> Optimizar Paradas
          </button>
          <div style={{ minWidth: 180, flex: '1 1 180px' }}>
            <label className="ge-label">Operario asignado</label>
            <select className="ge-select" value={ag.operario_id || ''} onChange={(e) => handleAssignOperario(ag.id, e.target.value)}>
              <option value="">-- Sin asignar --</option>
              {operarios.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.nombre_completo}
                </option>
              ))}
            </select>
          </div>
          {ag.serie?.id && ag.serie.activa && (
            <button
              type="button"
              className="ge-btn ge-btn-sm"
              title="Cancelar próximas salidas de esta serie cíclica"
              onClick={() => handleCancelSerie(ag.serie.id)}
            >
              Cancelar serie
            </button>
          )}
          {ag.estado === 'programada' && (
            <button
              type="button"
              className="ge-btn ge-btn-sm ge-btn-danger"
              aria-label={`Eliminar agenda ${ag.fecha}`}
              onClick={() => handleDeleteAgenda(ag)}
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="ge-table-wrap ge-table-wrap-cards">
        <table className="ge-table ge-table-cards">
          <thead>
            <tr>
              <th>Orden</th>
              <th>Cliente</th>
              <th>Dirección</th>
              <th>Estado</th>
              <th>Cobrado</th>
              <th>Anotaciones / Comprobante</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {(ag.entregas || []).map((ent) => {
              const hasActions = Boolean(
                ent.numero_recibo ||
                  ent.firma_cliente_dataurl ||
                  (ent.estado !== 'entregado' && ent.estado !== 'reprogramado')
              );
              return (
                <tr key={ent.id}>
                  <td data-label="Orden">#{ent.orden}</td>
                  <td data-label="Cliente"><strong>{ent.cliente?.nombre_completo}</strong></td>
                  <td data-label="Dirección">{ent.cliente?.direccion}</td>
                  <td data-label="Estado">
                    <span className={`ge-badge ${ent.estado === 'entregado' ? 'ge-badge-success' : 'ge-badge-warning'}`}>
                      {ent.estado}
                    </span>
                  </td>
                  <td data-label="Cobrado">
                    {Number(ent.monto_cobrado || 0) > 0 ? (
                      <strong>${Number(ent.monto_cobrado).toLocaleString('es-AR')}</strong>
                    ) : (
                      <span style={{ color: 'var(--text-soft)', fontSize: '0.8rem' }}>Sin cobro</span>
                    )}
                  </td>
                  <td data-label="Anotaciones">
                    <div>
                      {ent.numero_recibo && <div style={{ fontSize: '0.76rem', fontWeight: 700 }}>{ent.numero_recibo}</div>}
                      <div>{ent.anotaciones || '-'}</div>
                    </div>
                  </td>
                  <td className={`ge-td-actions ${!hasActions ? 'is-empty' : ''}`}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {(ent.numero_recibo || ent.firma_cliente_dataurl) && (
                        <button type="button" className="ge-btn ge-btn-sm" onClick={() => setReceiptModal(ent)}>
                          <FileCheck2 size={14} /> Firma/Recibo
                        </button>
                      )}
                      {ent.estado !== 'entregado' && ent.estado !== 'reprogramado' && (
                        <button type="button" className="ge-btn ge-btn-sm" onClick={() => openReprogramar(ent)}>
                          <CalendarClock size={14} /> Reprogramar
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
      <div className="ge-section-header">
        <div>
          <h2 style={{ margin: 0 }}>Agenda de Reparto y Despacho</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Programación única o cíclica estilo calendario, vista mensual y envío de cronogramas a operarios.
          </p>
        </div>

        <div className="ge-section-actions">
          <div className="ge-segmented" role="tablist" aria-label="Modo de visualización de agenda">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'lista'}
              aria-label="Lista por fechas"
              className={`ge-segmented-btn ${viewMode === 'lista' ? 'active' : ''}`}
              onClick={() => setViewMode('lista')}
            >
              <List size={15} /> <span className="ge-btn-label-full">Lista por fechas</span><span className="ge-btn-label-short">Lista</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'calendario'}
              aria-label="Calendario mensual"
              className={`ge-segmented-btn ${viewMode === 'calendario' ? 'active' : ''}`}
              onClick={() => setViewMode('calendario')}
            >
              <CalendarDays size={15} /> <span className="ge-btn-label-full">Calendario mensual</span><span className="ge-btn-label-short">Mes</span>
            </button>
          </div>

          <button type="button" className="ge-btn ge-btn-icon-mobile" onClick={openResumenModal} aria-label="Resumen a Operarios" title="Resumen a Operarios">
            <Send size={15} /> <span className="ge-btn-label-hide">Resumen a Operarios</span>
          </button>

          <button type="button" className="ge-btn ge-btn-primary ge-btn-compact-mobile" onClick={() => openProgramarModal(todayIso)} aria-label="Programar Salida" title="Programar Salida">
            <CalendarPlus size={16} /> <span className="ge-btn-label-full">Programar Salida</span><span className="ge-btn-label-short">Nueva</span>
          </button>
        </div>
      </div>

      {/* Barra de filtros */}
      <div className="ge-card" style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', padding: '12px 16px' }}>
        {viewMode === 'lista' && (
          <div style={{ minWidth: 165 }}>
            <label className="ge-label">Fecha puntual</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="date"
                className="ge-input"
                aria-label="Filtrar por fecha"
                value={fechaFiltro}
                onChange={(e) => setFechaFiltro(e.target.value)}
              />
              {fechaFiltro && (
                <button type="button" className="ge-btn ge-btn-sm" onClick={() => setFechaFiltro('')}>
                  Todas
                </button>
              )}
            </div>
          </div>
        )}

        <div style={{ minWidth: 200, flex: '1 1 200px' }}>
          <label className="ge-label">Filtrar por operario</label>
          <select className="ge-select" aria-label="Filtrar agenda por operario" value={operarioFiltro} onChange={(e) => setOperarioFiltro(e.target.value)}>
            <option value="">Todos los operarios</option>
            {operarios.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre_completo}
              </option>
            ))}
          </select>
        </div>

        <div style={{ minWidth: 200, flex: '1 1 200px' }}>
          <label className="ge-label">Filtrar por recorrido</label>
          <select className="ge-select" aria-label="Filtrar agenda por recorrido" value={recorridoFiltro} onChange={(e) => setRecorridoFiltro(e.target.value)}>
            <option value="">Todos los recorridos</option>
            {recorridos.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      {statusMsg && <div className="ge-badge ge-badge-info" style={{ padding: '10px 14px' }}>{statusMsg}</div>}

      {viewMode === 'calendario' ? (
        <div style={{ display: 'grid', gap: 14 }}>
          <div className="ge-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button type="button" className="ge-btn ge-btn-sm" aria-label="Mes anterior" onClick={() => shiftMonth(-1)}>
                  <ChevronLeft size={16} /> Mes anterior
                </button>
                <button type="button" className="ge-btn ge-btn-sm" onClick={goToday}>
                  Hoy
                </button>
                <button type="button" className="ge-btn ge-btn-sm" aria-label="Mes siguiente" onClick={() => shiftMonth(1)}>
                  Mes siguiente <ChevronRight size={16} />
                </button>
              </div>
              <h3 style={{ margin: 0 }} data-testid="calendar-month-title">
                {MESES_LARGO[calMonth.month - 1]} {calMonth.year}
              </h3>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-soft)' }}>
                {agendas.length} salida(s) visibles en la grilla
              </div>
            </div>

            <div className="ge-cal-wrap">
              <div className="ge-cal-grid" role="grid" aria-label="Calendario mensual de reparto">
                {WEEKDAYS_MON_FIRST.map((wd) => (
                  <div key={wd.dow} className="ge-cal-weekday">
                    {wd.short}
                  </div>
                ))}

                {monthGrid.cells.map((cell) => {
                  const dayAgendas = agendasByDate.get(cell.iso) || [];
                  const isToday = cell.iso === todayIso;
                  const isSelected = cell.iso === selectedDay;
                  return (
                    <div
                      key={cell.iso}
                      data-date={cell.iso}
                      className={`ge-cal-cell ${!cell.inCurrentMonth ? 'is-outside' : ''} ${isToday ? 'is-today' : ''} ${
                        isSelected ? 'is-selected' : ''
                      }`}
                      onClick={() => setSelectedDay(cell.iso)}
                    >
                      <div className="ge-cal-day-header">
                        <span className="ge-cal-day-num">{cell.dayNum}</span>
                        <button
                          type="button"
                          className="ge-cal-add-btn"
                          title={`Programar salida el ${cell.iso}`}
                          aria-label={`Programar salida el ${cell.iso}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openProgramarModal(cell.iso);
                          }}
                        >
                          +
                        </button>
                      </div>

                      <div style={{ display: 'grid', gap: 4 }}>
                        {dayAgendas.slice(0, 3).map((ag) => {
                          const totalP = (ag.entregas || []).length;
                          const compP = (ag.entregas || []).filter((e) => e.estado === 'entregado').length;
                          return (
                            <div
                              key={ag.id}
                              className="ge-cal-event"
                              style={{ borderLeftColor: ag.recorrido?.color_hex || 'var(--primary)' }}
                              title={`${ag.recorrido?.nombre || 'Recorrido'} · ${ag.operario?.nombre_completo || 'Sin asignar'}`}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                                <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {ag.recorrido?.nombre}
                                </strong>
                                {ag.serie && <Repeat size={11} style={{ flexShrink: 0, color: 'var(--primary)' }} />}
                              </div>
                              <div style={{ color: 'var(--text-soft)', display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {ag.operario?.nombre_completo?.split(' ')[0] || 'Sin op.'}
                                </span>
                                <span>{compP}/{totalP}</span>
                              </div>
                            </div>
                          );
                        })}
                        {dayAgendas.length > 3 && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--primary)', fontWeight: 700 }}>
                            +{dayAgendas.length - 3} más
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0 }}>Detalle del día {selectedDay}</h3>
              <button type="button" className="ge-btn ge-btn-sm ge-btn-primary" onClick={() => openProgramarModal(selectedDay)}>
                <CalendarPlus size={14} /> Agregar salida en {selectedDay}
              </button>
            </div>
            {selectedDayAgendas.length === 0 ? (
              <div className="ge-card" style={{ textAlign: 'center', color: 'var(--text-soft)', padding: 20 }}>
                No hay salidas programadas para el día {selectedDay}.
              </div>
            ) : (
              selectedDayAgendas.map(renderAgendaCard)
            )}
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          {agendas.length === 0 ? (
            <div className="ge-card" style={{ textAlign: 'center', color: 'var(--text-soft)', padding: 24 }}>
              No se encontraron salidas para los filtros actuales.
            </div>
          ) : (
            agendas.map(renderAgendaCard)
          )}
        </div>
      )}

      {/* Modal: Programar Agenda (Única o Cíclica estilo Google Calendar) */}
      {modalOpen && (
        <div className="ge-modal-backdrop" role="dialog" aria-modal="true" aria-label="Programar agenda de reparto">
          <div className="ge-modal" style={{ maxWidth: 600 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Programar Nueva Agenda de Reparto</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setModalOpen(false)}>
                <X size={16} />
              </button>
            </div>

            {formError && (
              <div
                style={{
                  background: 'var(--danger-soft)',
                  color: 'var(--danger)',
                  padding: '8px 12px',
                  borderRadius: 8,
                  marginBottom: 10,
                  fontSize: '0.84rem',
                  fontWeight: 600,
                }}
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleGenerate} style={{ display: 'grid', gap: 12 }}>
              <div>
                <label className="ge-label">Modalidad de programación</label>
                <div className="ge-segmented" style={{ width: '100%' }}>
                  <button
                    type="button"
                    aria-pressed={form.es_ciclica}
                    className={`ge-segmented-btn ${form.es_ciclica ? 'active' : ''}`}
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => setForm((prev) => ({ ...prev, es_ciclica: true }))}
                  >
                    <Repeat size={14} /> Cíclica (recurrente)
                  </button>
                  <button
                    type="button"
                    aria-pressed={!form.es_ciclica}
                    className={`ge-segmented-btn ${!form.es_ciclica ? 'active' : ''}`}
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => setForm((prev) => ({ ...prev, es_ciclica: false }))}
                  >
                    Por única vez
                  </button>
                </div>
              </div>

              <div className="ge-grid-2" style={{ gap: 10 }}>
                <div>
                  <label className="ge-label">{form.es_ciclica ? 'Fecha de inicio' : 'Fecha'}</label>
                  <input
                    type="date"
                    required
                    aria-label="Fecha de inicio"
                    className="ge-input"
                    value={form.fecha}
                    onChange={(e) => handleStartDateChange(e.target.value)}
                  />
                </div>
                <div>
                  <label className="ge-label">Recorrido</label>
                  <select
                    required
                    aria-label="Recorrido"
                    className="ge-select"
                    value={form.recorrido_id}
                    onChange={(e) => setForm({ ...form, recorrido_id: e.target.value })}
                  >
                    {recorridos.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="ge-label">Operario responsable</label>
                  <select
                    aria-label="Operario responsable"
                    className="ge-select"
                    value={form.operario_id}
                    onChange={(e) => setForm({ ...form, operario_id: e.target.value })}
                  >
                    <option value="">-- Asignar luego --</option>
                    {operarios.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.nombre_completo}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="ge-grid-2" style={{ gap: 8 }}>
                  <div>
                    <label className="ge-label">Hora inicio</label>
                    <input className="ge-input" value={form.hora_inicio} onChange={(e) => setForm({ ...form, hora_inicio: e.target.value })} />
                  </div>
                  <div>
                    <label className="ge-label">Hora fin</label>
                    <input className="ge-input" value={form.hora_fin} onChange={(e) => setForm({ ...form, hora_fin: e.target.value })} />
                  </div>
                </div>
              </div>

              {form.es_ciclica && (
                <div
                  style={{
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 12,
                    padding: 14,
                    display: 'grid',
                    gap: 10,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Repeat size={15} /> Regla de Recurrencia
                  </div>

                  <div className="ge-grid-2" style={{ gap: 10 }}>
                    <div>
                      <label className="ge-label">Periodicidad</label>
                      <select
                        className="ge-select"
                        aria-label="Periodicidad"
                        value={form.periodicidad}
                        onChange={(e) => setForm((prev) => ({ ...prev, periodicidad: e.target.value }))}
                      >
                        <option value="diaria">Diaria</option>
                        <option value="semanal">Semanal</option>
                        <option value="quincenal">Quincenal</option>
                        <option value="mensual">Mensual</option>
                        <option value="anual">Anual</option>
                      </select>
                    </div>

                    <div>
                      <label className="ge-label">Repetir cada</label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input
                          type="number"
                          min="1"
                          max="30"
                          aria-label="Repetir cada"
                          className="ge-input"
                          style={{ width: 90 }}
                          value={form.intervalo}
                          onChange={(e) => setForm((prev) => ({ ...prev, intervalo: e.target.value }))}
                        />
                        <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                          {form.periodicidad === 'diaria'
                            ? 'día(s)'
                            : form.periodicidad === 'semanal'
                            ? 'semana(s)'
                            : form.periodicidad === 'quincenal'
                            ? 'quincena(s)'
                            : form.periodicidad === 'mensual'
                            ? 'mes(es)'
                            : 'año(s)'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {(form.periodicidad === 'semanal' || form.periodicidad === 'quincenal') && (
                    <div>
                      <label className="ge-label">Repetir los días</label>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {WEEKDAYS_MON_FIRST.map((wd) => {
                          const active = form.dias_semana.includes(wd.dow);
                          return (
                            <button
                              key={wd.dow}
                              type="button"
                              aria-pressed={active}
                              className={`ge-day-chip ${active ? 'active' : ''}`}
                              onClick={() => toggleWeekdayChip(wd.dow)}
                            >
                              {wd.short}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(form.periodicidad === 'mensual' || form.periodicidad === 'anual') && (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {form.periodicidad === 'anual' && (
                        <div>
                          <label className="ge-label">Mes del año</label>
                          <select
                            className="ge-select"
                            aria-label="Mes anual"
                            value={form.mes_anual}
                            onChange={(e) => setForm((prev) => ({ ...prev, mes_anual: Number(e.target.value) }))}
                          >
                            {MESES_LARGO.map((mName, idx) => (
                              <option key={mName} value={idx + 1}>
                                {mName}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div>
                        <label className="ge-label">Variación de día</label>
                        <select
                          className="ge-select"
                          aria-label="Variación mensual"
                          value={form.modo_mensual}
                          onChange={(e) => setForm((prev) => ({ ...prev, modo_mensual: e.target.value }))}
                        >
                          <option value="dia_mes">Por número de día del mes</option>
                          <option value="ordinal_semana">Por día de la semana en el mes (estilo Google Calendar)</option>
                        </select>
                      </div>

                      {form.modo_mensual === 'dia_mes' ? (
                        <div>
                          <label className="ge-label">Número de día (1 a 31)</label>
                          <input
                            type="number"
                            min="1"
                            max="31"
                            className="ge-input"
                            aria-label="Número de día del mes"
                            value={form.dia_mes}
                            onChange={(e) => setForm((prev) => ({ ...prev, dia_mes: e.target.value }))}
                          />
                        </div>
                      ) : (
                        <div className="ge-grid-2" style={{ gap: 8 }}>
                          <div>
                            <label className="ge-label">Orden en el mes</label>
                            <select
                              className="ge-select"
                              aria-label="Ordinal de semana"
                              value={form.ordinal_semana}
                              onChange={(e) => setForm((prev) => ({ ...prev, ordinal_semana: Number(e.target.value) }))}
                            >
                              {ORDINALES.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="ge-label">Día de la semana</label>
                            <select
                              className="ge-select"
                              aria-label="Día de semana mensual"
                              value={form.dia_semana_mensual}
                              onChange={(e) => setForm((prev) => ({ ...prev, dia_semana_mensual: Number(e.target.value) }))}
                            >
                              {WEEKDAYS_MON_FIRST.map((w) => (
                                <option key={w.dow} value={w.dow}>
                                  {w.full}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="ge-grid-2" style={{ gap: 10 }}>
                    <div>
                      <label className="ge-label">Finaliza</label>
                      <select
                        className="ge-select"
                        aria-label="Tipo de finalización"
                        value={form.fin_tipo}
                        onChange={(e) => setForm((prev) => ({ ...prev, fin_tipo: e.target.value }))}
                      >
                        <option value="nunca">Sin fecha límite (próximos meses)</option>
                        <option value="fecha">Hasta una fecha</option>
                        <option value="ocurrencias">Después de N salidas</option>
                      </select>
                    </div>

                    {form.fin_tipo === 'fecha' && (
                      <div>
                        <label className="ge-label">Fecha de finalización</label>
                        <input
                          type="date"
                          required
                          aria-label="Fecha de finalización"
                          className="ge-input"
                          value={form.fecha_fin}
                          onChange={(e) => setForm((prev) => ({ ...prev, fecha_fin: e.target.value }))}
                        />
                      </div>
                    )}

                    {form.fin_tipo === 'ocurrencias' && (
                      <div>
                        <label className="ge-label">Cantidad de salidas</label>
                        <input
                          type="number"
                          min="1"
                          max="60"
                          required
                          aria-label="Cantidad de salidas"
                          className="ge-input"
                          value={form.max_ocurrencias}
                          onChange={(e) => setForm((prev) => ({ ...prev, max_ocurrencias: e.target.value }))}
                        />
                      </div>
                    )}
                  </div>

                  <div style={{ fontSize: '0.8rem', color: 'var(--primary)', fontWeight: 600 }}>
                    Vista previa: {buildRulePreview(form)}
                  </div>
                </div>
              )}

              <div>
                <label className="ge-label">Observaciones</label>
                <textarea
                  className="ge-textarea"
                  rows={2}
                  aria-label="Observaciones de agenda"
                  value={form.observaciones}
                  onChange={(e) => setForm({ ...form, observaciones: e.target.value })}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ge-btn" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="ge-btn ge-btn-primary" disabled={savingAgenda}>
                  {savingAgenda ? 'Generando...' : 'Generar Agenda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Enviar Resumen Semanal / Mensual a Operarios */}
      {resumenModal.open && (
        <div className="ge-modal-backdrop" role="dialog" aria-modal="true" aria-label="Resumen de reparto para operarios">
          <div className="ge-modal" style={{ maxWidth: 740 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Enviar Resumen Semanal o Mensual a Operarios</h3>
              <button
                type="button"
                className="ge-btn ge-btn-sm"
                aria-label="Cerrar resumen operarios"
                onClick={() => setResumenModal((p) => ({ ...p, open: false }))}
              >
                <X size={16} />
              </button>
            </div>

            <div className="ge-grid-2" style={{ gap: 10, marginBottom: 12 }}>
              <div>
                <label className="ge-label">Operario</label>
                <select
                  className="ge-select"
                  aria-label="Operario del resumen"
                  value={resumenModal.operario_id}
                  onChange={(e) => loadResumenPreview({ operario_id: e.target.value })}
                >
                  <option value="todos">Todos los operarios habilitados</option>
                  {operarios.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nombre_completo}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="ge-label">Tipo de período</label>
                <div className="ge-segmented" style={{ width: '100%' }}>
                  <button
                    type="button"
                    className={`ge-segmented-btn ${resumenModal.periodo === 'semanal' ? 'active' : ''}`}
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => loadResumenPreview({ periodo: 'semanal' })}
                  >
                    Semanal
                  </button>
                  <button
                    type="button"
                    className={`ge-segmented-btn ${resumenModal.periodo === 'mensual' ? 'active' : ''}`}
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => loadResumenPreview({ periodo: 'mensual' })}
                  >
                    Mensual
                  </button>
                </div>
              </div>

              {resumenModal.periodo === 'semanal' ? (
                <div>
                  <label className="ge-label">Semana que incluye la fecha</label>
                  <input
                    type="date"
                    className="ge-input"
                    aria-label="Fecha de referencia semanal"
                    value={resumenModal.fecha_ref}
                    onChange={(e) => loadResumenPreview({ fecha_ref: e.target.value })}
                  />
                </div>
              ) : (
                <div>
                  <label className="ge-label">Mes del resumen</label>
                  <input
                    type="month"
                    className="ge-input"
                    aria-label="Mes de referencia"
                    value={resumenModal.mes}
                    onChange={(e) => loadResumenPreview({ mes: e.target.value })}
                  />
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={resumenModal.enviar_email}
                    onChange={(e) => setResumenModal((p) => ({ ...p, enviar_email: e.target.checked }))}
                  />
                  Enviar cronograma detallado por Email
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={resumenModal.enviar_push}
                    onChange={(e) => setResumenModal((p) => ({ ...p, enviar_push: e.target.checked }))}
                  />
                  Enviar notificación Push al dispositivo
                </label>
              </div>
            </div>

            {resumenModal.error && (
              <div style={{ background: 'var(--danger-soft)', color: 'var(--danger)', padding: '8px 12px', borderRadius: 8, marginBottom: 10 }}>
                {resumenModal.error}
              </div>
            )}

            {resumenModal.feedback && (
              <div className="ge-badge ge-badge-success" style={{ padding: '10px 14px', marginBottom: 10, display: 'block' }}>
                {resumenModal.feedback}
              </div>
            )}

            {resumenModal.loading ? (
              <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-soft)' }}>Calculando cronograma...</div>
            ) : (
              <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
                {resumenModal.data && (
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                    Período: {resumenModal.data.label} ({resumenModal.data.desde} al {resumenModal.data.hasta})
                  </div>
                )}
                {(resumenModal.data?.resumenes || []).map((r) => (
                  <div
                    key={r.operario.id}
                    data-testid="resumen-operario-item"
                    style={{
                      border: '1px solid var(--border-color)',
                      borderRadius: 10,
                      padding: 12,
                      display: 'grid',
                      gap: 6,
                      background: 'var(--bg-subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        <strong>{r.operario.nombre_completo}</strong>{' '}
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-soft)' }}>({r.operario.email})</span>
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span className="ge-badge ge-badge-info">{r.total_salidas} salidas</span>
                        <span className="ge-badge ge-badge-success">{r.total_paradas} paradas</span>
                        <button
                          type="button"
                          className="ge-btn ge-btn-sm"
                          onClick={() => navigator.clipboard?.writeText(r.texto_whatsapp)}
                        >
                          <Copy size={13} /> Copiar
                        </button>
                        {r.operario.telefono && (
                          <a
                            href={`https://wa.me/${r.operario.telefono.replace(/\D/g, '')}?text=${encodeURIComponent(r.texto_whatsapp)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="ge-btn ge-btn-sm ge-btn-success"
                          >
                            <MessageCircle size={13} /> WhatsApp
                          </a>
                        )}
                      </div>
                    </div>

                    {r.agendas.length === 0 ? (
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-soft)' }}>Sin salidas asignadas en este período.</div>
                    ) : (
                      <div style={{ display: 'grid', gap: 3, fontSize: '0.8rem' }}>
                        {r.agendas.slice(0, 6).map((a) => (
                          <div key={a.id}>
                            <strong>{a.fecha}</strong> ({a.hora_inicio}-{a.hora_fin}) · {a.recorrido?.nombre} — {a.entregas?.length || 0} paradas
                          </div>
                        ))}
                        {r.agendas.length > 6 && (
                          <div style={{ color: 'var(--text-soft)' }}>+{r.agendas.length - 6} salida(s) más...</div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="ge-btn" onClick={() => setResumenModal((p) => ({ ...p, open: false }))}>
                Cerrar
              </button>
              <button
                type="button"
                className="ge-btn ge-btn-primary"
                disabled={resumenModal.sending || resumenModal.loading}
                onClick={handleSendResumen}
              >
                <Send size={14} /> {resumenModal.sending ? 'Enviando...' : 'Enviar Resumen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {receiptModal && (
        <div className="ge-modal-backdrop">
          <div className="ge-modal" style={{ maxWidth: 440 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Comprobante {receiptModal.numero_recibo || 'de Entrega'}</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setReceiptModal(null)}>
                <X size={16} />
              </button>
            </div>
            <p style={{ margin: '4px 0', fontSize: '0.9rem' }}><strong>Cliente:</strong> {receiptModal.cliente?.nombre_completo}</p>
            <p style={{ margin: '4px 0', fontSize: '0.9rem' }}><strong>Cobrado:</strong> ${Number(receiptModal.monto_cobrado || 0).toLocaleString('es-AR')} ({receiptModal.forma_pago || '-'})</p>
            <p style={{ margin: '4px 0 12px', fontSize: '0.9rem' }}><strong>Anotaciones:</strong> {receiptModal.anotaciones || '-'}</p>
            {receiptModal.firma_cliente_dataurl ? (
              <div>
                <div className="ge-label">Firma digital registrada:</div>
                <img src={receiptModal.firma_cliente_dataurl} alt="Firma cliente" style={{ width: '100%', borderRadius: 8, border: '1px solid var(--border-color)', background: '#fff' }} />
              </div>
            ) : (
              <div style={{ color: 'var(--text-soft)', fontSize: '0.84rem' }}>Sin firma digital adjunta.</div>
            )}
          </div>
        </div>
      )}

      {reprogModal && (
        <div className="ge-modal-backdrop">
          <div className="ge-modal" style={{ maxWidth: 420 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Reprogramar Entrega</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setReprogModal(null)}>
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: '0.88rem' }}>Cliente: <strong>{reprogModal.cliente?.nombre_completo}</strong></p>
            <form onSubmit={submitReprogramar} style={{ display: 'grid', gap: 10 }}>
              <div>
                <label className="ge-label">Nueva fecha</label>
                <input type="date" required className="ge-input" value={reprogForm.nueva_fecha} onChange={(e) => setReprogForm({ ...reprogForm, nueva_fecha: e.target.value })} />
              </div>
              <div>
                <label className="ge-label">Motivo / Observaciones</label>
                <textarea className="ge-textarea" rows={2} value={reprogForm.observaciones} onChange={(e) => setReprogForm({ ...reprogForm, observaciones: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ge-btn" onClick={() => setReprogModal(null)}>Cancelar</button>
                <button type="submit" className="ge-btn ge-btn-primary">Confirmar Reprogramación</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
