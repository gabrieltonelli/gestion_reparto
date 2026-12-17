import React, { useEffect, useState } from 'react';
import { Calculator, FileSpreadsheet, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { downloadExcel } from '../../utils/exportExcel';

export default function RendicionesPage() {
  const [items, setItems] = useState([]);
  const [modalItem, setModalItem] = useState(null);
  const [efectivoRendido, setEfectivoRendido] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const load = async () => {
    const res = await apiFetch('/rendiciones');
    setItems(res.rendiciones || []);
  };

  useEffect(() => {
    load();
  }, []);

  const openCloseModal = (item) => {
    setModalItem(item);
    setEfectivoRendido(
      item.rendicion ? String(item.rendicion.efectivo_rendido) : String(item.resumen.efectivo_esperado)
    );
    setObservaciones(item.rendicion?.observaciones || '');
  };

  const handleCloseRendicion = async (e) => {
    e.preventDefault();
    if (!modalItem) return;
    await apiFetch('/rendiciones/cerrar', {
      method: 'POST',
      body: JSON.stringify({
        agenda_id: modalItem.agenda_id,
        efectivo_rendido: Number(efectivoRendido),
        observaciones,
      }),
    });
    setModalItem(null);
    setStatusMsg('Rendición diaria cerrada y auditada correctamente.');
    load();
  };

  const handleExportExcel = () => {
    downloadExcel(
      `rendiciones-${new Date().toISOString().slice(0, 10)}.xlsx`,
      [
        'Fecha',
        'Recorrido',
        'Operario',
        'Efectivo Esperado',
        'Efectivo Rendido',
        'Diferencia',
        'Transferencias',
        'Mercado Pago',
        'Cuenta Corriente',
        'Envases Entregados',
        'Envases Devueltos',
        'Estado Rendición',
      ],
      items.map((it) => [
        it.fecha,
        it.recorrido?.nombre || '-',
        it.operario?.nombre_completo || 'Sin asignar',
        Number(it.resumen.efectivo_esperado || 0),
        it.rendicion ? Number(it.rendicion.efectivo_rendido || 0) : '',
        it.rendicion ? Number(it.rendicion.diferencia_efectivo || 0) : '',
        Number(it.resumen.transferencias_total || 0),
        Number(it.resumen.mercadopago_total || 0),
        Number(it.resumen.cuenta_corriente_total || 0),
        Number(it.resumen.envases_entregados || 0),
        Number(it.resumen.envases_devueltos || 0),
        it.rendicion ? it.rendicion.estado : 'abierta',
      ]),
      { sheetName: 'Rendiciones' }
    );
  };

  const diferenciaPreview = modalItem
    ? Math.round((Number(efectivoRendido || 0) - modalItem.resumen.efectivo_esperado) * 100) / 100
    : 0;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
      <div className="ge-section-header">
        <div>
          <h2 style={{ margin: 0 }}>Rendición</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Control de efectivo en mano, cobros digitales, cargos a cuenta corriente y retorno de envases al finalizar el reparto.
          </p>
        </div>
        <div className="ge-section-actions">
          <button type="button" className="ge-btn ge-btn-icon-mobile" onClick={handleExportExcel} aria-label="Exportar Excel" title="Exportar Excel">
            <FileSpreadsheet size={15} /> <span className="ge-btn-label-hide">Exportar Excel</span>
          </button>
        </div>
      </div>

      {statusMsg && <div className="ge-badge ge-badge-success" style={{ padding: '10px 14px' }}>{statusMsg}</div>}

      <div className="ge-card ge-card-table-cards">
        <div className="ge-table-wrap ge-table-wrap-cards">
          <table className="ge-table ge-table-cards">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Recorrido / Operario</th>
                <th>Entregas</th>
                <th>Efectivo Esperado</th>
                <th>Digital (TRF/MP)</th>
                <th>Envases (Ent / Dev)</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => {
                const digital = it.resumen.transferencias_total + it.resumen.mercadopago_total;
                const estado = it.rendicion?.estado || 'abierta';
                return (
                  <tr key={it.agenda_id}>
                    <td data-label="Fecha"><strong>{it.fecha}</strong></td>
                    <td data-label="Recorrido / Operario">
                      <div>
                        <div style={{ fontWeight: 600 }}>{it.recorrido?.nombre}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>
                          {it.operario?.nombre_completo || 'Sin asignar'}
                        </div>
                      </div>
                    </td>
                    <td data-label="Entregas">
                      {it.resumen.entregas_completadas} / {it.resumen.entregas_totales}
                    </td>
                    <td data-label="Efectivo Esperado">
                      <div>
                        <strong>${it.resumen.efectivo_esperado.toLocaleString('es-AR')}</strong>
                        {it.rendicion && (
                          <div style={{ fontSize: '0.76rem', color: it.rendicion.diferencia_efectivo === '0.00' || Number(it.rendicion.diferencia_efectivo) === 0 ? 'var(--success)' : 'var(--danger)' }}>
                            Rendido: ${Number(it.rendicion.efectivo_rendido).toLocaleString('es-AR')} (Dif: ${Number(it.rendicion.diferencia_efectivo).toLocaleString('es-AR')})
                          </div>
                        )}
                      </div>
                    </td>
                    <td data-label="Digital (TRF/MP)">${digital.toLocaleString('es-AR')}</td>
                    <td data-label="Envases (Ent / Dev)">
                      {it.resumen.envases_entregados} / {it.resumen.envases_devueltos}
                    </td>
                    <td data-label="Estado">
                      <span
                        className={`ge-badge ${estado === 'rendida' ? 'ge-badge-success' : estado === 'observada' ? 'ge-badge-danger' : 'ge-badge-warning'
                          }`}
                      >
                        {estado === 'rendida' && <CheckCircle2 size={12} />}
                        {estado === 'observada' && <AlertTriangle size={12} />}
                        {estado}
                      </span>
                    </td>
                    <td className="ge-td-actions">
                      <div>
                        <button type="button" className="ge-btn ge-btn-sm ge-btn-primary" onClick={() => openCloseModal(it)}>
                          <Calculator size={14} /> {it.rendicion ? 'Recalcular / Editar' : 'Cerrar Rendición'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {modalItem && (
        <div className="ge-modal-backdrop" role="dialog" aria-modal="true" aria-label="Cerrar rendición de caja">
          <div className="ge-modal" style={{ maxWidth: 480 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Cierre de Rendición · {modalItem.fecha}</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setModalItem(null)}>
                <X size={16} />
              </button>
            </div>
            <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)', marginBottom: 12, fontSize: '0.86rem', display: 'grid', gap: 4 }}>
              <div><strong>Operario:</strong> {modalItem.operario?.nombre_completo || 'Sin asignar'}</div>
              <div><strong>Efectivo esperado según entregas:</strong> ${modalItem.resumen.efectivo_esperado.toLocaleString('es-AR')}</div>
              <div><strong>Transferencias / MP:</strong> ${(modalItem.resumen.transferencias_total + modalItem.resumen.mercadopago_total).toLocaleString('es-AR')}</div>
              <div><strong>Envases (Entregados / Devueltos):</strong> {modalItem.resumen.envases_entregados} / {modalItem.resumen.envases_devueltos}</div>
            </div>

            <form onSubmit={handleCloseRendicion} style={{ display: 'grid', gap: 10 }}>
              <div>
                <label className="ge-label">Efectivo contado físicamente ($)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  className="ge-input"
                  value={efectivoRendido}
                  onChange={(e) => setEfectivoRendido(e.target.value)}
                />
              </div>
              <div className={`ge-badge ${diferenciaPreview === 0 ? 'ge-badge-success' : 'ge-badge-warning'}`} style={{ padding: 8 }}>
                Diferencia de caja: ${diferenciaPreview.toLocaleString('es-AR')} ({diferenciaPreview === 0 ? 'Caja cuadrada' : 'Con diferencia'})
              </div>
              <div>
                <label className="ge-label">Observaciones de arqueo / envases</label>
                <textarea className="ge-textarea" rows={2} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ge-btn" onClick={() => setModalItem(null)}>Cancelar</button>
                <button type="submit" className="ge-btn ge-btn-primary">Confirmar Cierre</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
