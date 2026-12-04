import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Link } from 'react-router-dom';
import { Mail, RefreshCw, Truck, CheckCircle2, Wallet, AlertCircle, Users, Package, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../../utils/api';

const COLORS = ['#0284c7', '#059669', '#f59e0b', '#7c3aed', '#ef4444'];

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [emailStatus, setEmailStatus] = useState('');
  const [sendingMail, setSendingMail] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/dashboard/resumen');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSendReport = async () => {
    setSendingMail(true);
    setEmailStatus('');
    try {
      const res = await apiFetch('/dashboard/enviar-informe', { method: 'POST', body: JSON.stringify({}) });
      setEmailStatus(res.message || 'Informe enviado.');
    } catch (err) {
      setEmailStatus(`Error: ${err.message}`);
    } finally {
      setSendingMail(false);
    }
  };

  if (loading || !data) {
    return <div className="ge-card">Cargando métricas del tablero ejecutivo...</div>;
  }

  const { kpis, series, empresa, ultimasSolicitudes, alertas } = data;
  const sym = empresa?.simbolo_moneda || '$';

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0 }}>Dashboard Ejecutivo · {empresa?.nombre_empresa || 'Gestión de Entregas'}</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--text-soft)', fontSize: '0.88rem' }}>
            Servicio configurado: <strong>{empresa?.tipo_servicio}</strong> · Fecha: {kpis.fechaHoy}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="ge-btn" onClick={loadData}>
            <RefreshCw size={15} /> Actualizar
          </button>
          <button type="button" className="ge-btn ge-btn-primary" onClick={handleSendReport} disabled={sendingMail}>
            <Mail size={15} /> {sendingMail ? 'Enviando...' : 'Enviar Informe por Email'}
          </button>
        </div>
      </div>

      {emailStatus && (
        <div className="ge-badge ge-badge-info" style={{ padding: '10px 14px', borderRadius: 10 }}>
          {emailStatus}
        </div>
      )}

      <div className="ge-grid-kpi">
        <div className="ge-card">
          <div className="ge-kpi-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Entregas Hoy</span> <CheckCircle2 size={16} color="var(--success)" />
          </div>
          <div className="ge-kpi-value">
            {kpis.entregasHoyCompletadas} / {kpis.entregasHoyTotal}
          </div>
        </div>
        <div className="ge-card">
          <div className="ge-kpi-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Recaudación Hoy</span> <Wallet size={16} color="var(--primary)" />
          </div>
          <div className="ge-kpi-value">
            {sym}
            {kpis.recaudacionHoy.toLocaleString('es-AR')}
          </div>
        </div>
        <div className="ge-card">
          <div className="ge-kpi-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Operarios Activos</span> <Truck size={16} color="var(--success)" />
          </div>
          <div className="ge-kpi-value">
            {kpis.operariosConectados} / {kpis.operariosTotal}
          </div>
        </div>
        <div className="ge-card">
          <div className="ge-kpi-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Saldo Cta. Cte.</span> <Users size={16} color="var(--warning)" />
          </div>
          <div className="ge-kpi-value">
            {sym}
            {kpis.saldoTotalClientes.toLocaleString('es-AR')}
          </div>
        </div>
        <div className="ge-card">
          <div className="ge-kpi-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Solicitudes / Reclamos</span> <AlertCircle size={16} color="var(--danger)" />
          </div>
          <div className="ge-kpi-value">{kpis.solicitudesAbiertas}</div>
        </div>
        <div className="ge-card">
          <div className="ge-kpi-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Envases Comodato</span> <Package size={16} color="var(--primary)" />
          </div>
          <div className="ge-kpi-value">{kpis.envasesEnComodato}</div>
        </div>
      </div>

      <div className="ge-grid-2">
        <div className="ge-card">
          <h3 style={{ marginTop: 0 }}>Entregas y Recaudación (Últimos 7 días)</h3>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <BarChart data={series.ultimos7Dias}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                <XAxis dataKey="fecha" stroke="var(--text-soft)" />
                <YAxis stroke="var(--text-soft)" />
                <Tooltip />
                <Bar dataKey="entregas" name="Programadas" fill="#94a3b8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="completadas" name="Completadas" fill="#0284c7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ge-card">
          <h3 style={{ marginTop: 0 }}>Distribución por Forma de Pago</h3>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie data={series.formasPago} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={92} label>
                  {series.formasPago.map((entry, idx) => (
                    <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {alertas && (
        <div className="ge-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <AlertTriangle size={18} color="var(--warning)" />
            <h3 style={{ margin: 0 }}>Alertas Inteligentes de Negocio</h3>
          </div>
          <div className="ge-grid-kpi" style={{ marginBottom: 0 }}>
            <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}>
              <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 6 }}>
                Deudores &ge; {sym}{alertas.umbrales?.debtThreshold?.toLocaleString('es-AR')} ({alertas.deudoresCriticos?.length || 0})
              </div>
              {(alertas.deudoresCriticos || []).length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-soft)' }}>Sin saldos críticos</div>
              ) : (
                alertas.deudoresCriticos.map((d) => (
                  <div key={d.id} style={{ fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                    <span>{d.nombre_completo}</span>
                    <strong>{sym}{Number(d.saldo_cuenta_corriente).toLocaleString('es-AR')}</strong>
                  </div>
                ))
              )}
              <Link to="/gestion/cuenta-corriente" style={{ fontSize: '0.78rem', display: 'inline-block', marginTop: 6 }}>
                Ver Cuenta Corriente →
              </Link>
            </div>

            <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}>
              <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 6 }}>
                Stock Bajo (&le; {alertas.umbrales?.lowStockThreshold}) ({alertas.stockBajo?.length || 0})
              </div>
              {(alertas.stockBajo || []).length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-soft)' }}>Stock saludable</div>
              ) : (
                alertas.stockBajo.map((p) => (
                  <div key={p.id} style={{ fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                    <span>{p.nombre}</span>
                    <strong>{p.stock_disponible}</strong>
                  </div>
                ))
              )}
              <Link to="/gestion/productos-planes" style={{ fontSize: '0.78rem', display: 'inline-block', marginTop: 6 }}>
                Ver Productos →
              </Link>
            </div>

            <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}>
              <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 6 }}>
                Planes/Promos por vencer ({alertas.planesPorVencer?.length || 0})
              </div>
              {(alertas.planesPorVencer || []).length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-soft)' }}>Sin vencimientos próximos</div>
              ) : (
                alertas.planesPorVencer.map((pl) => (
                  <div key={pl.id} style={{ fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                    <span>{pl.nombre}</span>
                    <strong>{pl.vigente_hasta}</strong>
                  </div>
                ))
              )}
              <Link to="/gestion/productos-planes" style={{ fontSize: '0.78rem', display: 'inline-block', marginTop: 6 }}>
                Gestionar Vigencias →
              </Link>
            </div>

            <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}>
              <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 6 }}>
                Ausentes / Reprogramadas ({alertas.entregasAusentes?.length || 0})
              </div>
              {(alertas.entregasAusentes || []).length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-soft)' }}>Sin entregas pendientes de reprogramar</div>
              ) : (
                alertas.entregasAusentes.map((e) => (
                  <div key={e.id} style={{ fontSize: '0.8rem', marginBottom: 2 }}>
                    {e.cliente?.nombre_completo} ({e.estado})
                  </div>
                ))
              )}
              <Link to="/gestion/agenda" style={{ fontSize: '0.78rem', display: 'inline-block', marginTop: 6 }}>
                Ir a Agenda →
              </Link>
            </div>
          </div>
        </div>
      )}

      <div className="ge-card">
        <h3 style={{ marginTop: 0 }}>Últimas Solicitudes y Reclamos</h3>
        <div className="ge-table-wrap">
          <table className="ge-table">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Cliente</th>
                <th>Tipo</th>
                <th>Origen</th>
                <th>Estado</th>
                <th>Asunto</th>
              </tr>
            </thead>
            <tbody>
              {ultimasSolicitudes.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.numero_ticket}</strong></td>
                  <td>{s.cliente?.nombre_completo}</td>
                  <td>{s.tipo.replace('_', ' ')}</td>
                  <td><span className="ge-badge ge-badge-info">{s.origen}</span></td>
                  <td>
                    <span className={`ge-badge ${s.estado === 'resuelto' ? 'ge-badge-success' : 'ge-badge-warning'}`}>
                      {s.estado}
                    </span>
                  </td>
                  <td>{s.titulo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
