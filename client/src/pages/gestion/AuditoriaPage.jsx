import React, { useEffect, useState } from 'react';
import { RefreshCw, Eye, X, FileSpreadsheet } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { downloadExcel } from '../../utils/exportExcel';

export default function AuditoriaPage() {
  const [logs, setLogs] = useState([]);
  const [tabla, setTabla] = useState('');
  const [operacion, setOperacion] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);

  const load = async () => {
    const params = new URLSearchParams();
    if (tabla) params.set('tabla', tabla);
    if (operacion) params.set('operacion', operacion);
    const res = await apiFetch(`/gestion/auditoria?${params.toString()}`);
    setLogs(res.logs || []);
  };

  useEffect(() => {
    load();
  }, [tabla, operacion]);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16, minWidth: 0 }}>
      <div className="ge-section-header">
        <div>
          <h2 style={{ margin: 0 }}>Auditoría</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Registro inmutable de altas, modificaciones y eliminaciones.
          </p>
        </div>

        <div className="ge-section-actions">
          <select className="ge-select" value={tabla} onChange={(e) => setTabla(e.target.value)}>
            <option value="">Todas las tablas</option>
            {['usuarios', 'clientes', 'recorridos', 'agenda_reparto', 'entregas', 'movimientos_cuenta_corriente', 'solicitudes_reclamos', 'productos', 'planes_promociones'].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select className="ge-select" value={operacion} onChange={(e) => setOperacion(e.target.value)}>
            <option value="">Todas</option>
            <option value="INSERT">INSERT</option>
            <option value="UPDATE">UPDATE</option>
            <option value="DELETE">DELETE</option>
          </select>
          <button type="button" className="ge-btn" onClick={load}>
            <RefreshCw size={15} />
          </button>
          <button
            type="button"
            className="ge-btn ge-btn-icon-mobile"
            aria-label="Exportar Excel"
            title="Exportar Excel"
            onClick={() =>
              downloadExcel(
                `auditoria-${new Date().toISOString().slice(0, 10)}.xlsx`,
                ['ID', 'Fecha', 'Tabla', 'Operación', 'Usuario', 'Rol', 'IP', 'Descripción'],
                logs.map((l) => [l.id, l.created_at, l.tabla_afectada, l.operacion, l.usuario_email, l.usuario_rol, l.ip_origen, l.accion_descripcion]),
                { sheetName: 'Auditoria' }
              )
            }
          >
            <FileSpreadsheet size={15} /> <span className="ge-btn-label-hide">Excel</span>
          </button>
        </div>
      </div>

      <div className="ge-card">
        <div className="ge-table-wrap">
          <table className="ge-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tabla</th>
                <th>Op</th>
                <th>Usuario</th>
                <th>Descripción</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{new Date(l.created_at).toLocaleString('es-AR')}</td>
                  <td><code>{l.tabla_afectada}</code></td>
                  <td>
                    <span className={`ge-badge ${l.operacion === 'INSERT' ? 'ge-badge-success' : l.operacion === 'DELETE' ? 'ge-badge-danger' : 'ge-badge-info'}`}>
                      {l.operacion}
                    </span>
                  </td>
                  <td>
                    <div>{l.usuario_email}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-soft)' }}>{l.usuario_rol}</div>
                  </td>
                  <td>{l.accion_descripcion}</td>
                  <td>
                    <button type="button" className="ge-btn ge-btn-sm" onClick={() => setSelectedLog(l)}>
                      <Eye size={14} /> JSON
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedLog && (
        <div className="ge-modal-backdrop">
          <div className="ge-modal">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Detalle de Auditoría #{selectedLog.id}</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setSelectedLog(null)}>
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: '0.85rem' }}>
              <strong>Tabla:</strong> {selectedLog.tabla_afectada} · <strong>Op:</strong> {selectedLog.operacion} · <strong>IP:</strong> {selectedLog.ip_origen}
            </p>
            <div style={{ display: 'grid', gap: 10 }}>
              <div>
                <div className="ge-label">Datos Anteriores (OLD)</div>
                <pre style={{ background: 'var(--bg-subtle)', padding: 10, borderRadius: 8, fontSize: '0.76rem', overflowX: 'auto' }}>
                  {JSON.stringify(selectedLog.datos_anteriores, null, 2)}
                </pre>
              </div>
              <div>
                <div className="ge-label">Datos Nuevos (NEW)</div>
                <pre style={{ background: 'var(--bg-subtle)', padding: 10, borderRadius: 8, fontSize: '0.76rem', overflowX: 'auto' }}>
                  {JSON.stringify(selectedLog.datos_nuevos, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
