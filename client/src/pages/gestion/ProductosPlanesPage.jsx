import React, { useEffect, useState } from 'react';
import { Plus, Edit, X } from 'lucide-react';
import { apiFetch } from '../../utils/api';

export default function ProductosPlanesPage() {
  const [tab, setTab] = useState('productos');
  const [productos, setProductos] = useState([]);
  const [planes, setPlanes] = useState([]);
  const [prodModal, setProdModal] = useState(false);
  const [planModal, setPlanModal] = useState(false);
  const [editingProdId, setEditingProdId] = useState(null);
  const [editingPlanId, setEditingPlanId] = useState(null);

  const [prodForm, setProdForm] = useState({
    sku: '',
    nombre: '',
    descripcion: '',
    categoria: 'agua_bidon',
    unidad_medida: 'bidón',
    precio_unitario: 4500,
    es_retornable: true,
    stock_disponible: 100,
  });

  const [planForm, setPlanForm] = useState({
    tipo: 'plan',
    nombre: '',
    descripcion: '',
    precio: 15000,
    descuento_porcentaje: 10,
    frecuencia_dias: 7,
    cantidad_incluida: 4,
    producto_id: '',
    vigente_desde: new Date().toISOString().slice(0, 10),
    vigente_hasta: '',
    activo: true,
  });

  const loadAll = async () => {
    const [pRes, plRes] = await Promise.all([apiFetch('/gestion/productos'), apiFetch('/gestion/planes')]);
    setProductos(pRes.productos || []);
    setPlanes(plRes.planes || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveProducto = async (e) => {
    e.preventDefault();
    const payload = { ...prodForm, precio_unitario: Number(prodForm.precio_unitario), stock_disponible: Number(prodForm.stock_disponible) };
    if (editingProdId) await apiFetch(`/gestion/productos/${editingProdId}`, { method: 'PUT', body: JSON.stringify(payload) });
    else await apiFetch('/gestion/productos', { method: 'POST', body: JSON.stringify(payload) });
    setProdModal(false);
    loadAll();
  };

  const savePlan = async (e) => {
    e.preventDefault();
    const payload = {
      ...planForm,
      precio: Number(planForm.precio),
      descuento_porcentaje: Number(planForm.descuento_porcentaje),
      frecuencia_dias: Number(planForm.frecuencia_dias),
      cantidad_incluida: Number(planForm.cantidad_incluida),
      producto_id: planForm.producto_id || null,
      vigente_hasta: planForm.vigente_hasta || null,
    };
    if (editingPlanId) await apiFetch(`/gestion/planes/${editingPlanId}`, { method: 'PUT', body: JSON.stringify(payload) });
    else await apiFetch('/gestion/planes', { method: 'POST', body: JSON.stringify(payload) });
    setPlanModal(false);
    loadAll();
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
      <div className="ge-section-header">
        <div>
          <h2 style={{ margin: 0 }}>Productos y Planes</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Administrá los artículos de reparto, envases retornables y abonos/promociones con control de vigencias.
          </p>
        </div>
        <div className="ge-section-actions">
          <button type="button" className={`ge-btn ge-btn-compact-mobile ${tab === 'productos' ? 'ge-btn-primary' : ''}`} onClick={() => setTab('productos')}>
            Productos ({productos.length})
          </button>
          <button type="button" className={`ge-btn ge-btn-compact-mobile ${tab === 'planes' ? 'ge-btn-primary' : ''}`} onClick={() => setTab('planes')}>
            <span className="ge-btn-label-full">Planes y Promociones ({planes.length})</span>
            <span className="ge-btn-label-short">Planes ({planes.length})</span>
          </button>
        </div>
      </div>

      {tab === 'productos' ? (
        <div className="ge-card ge-card-table-cards">
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
            <button
              type="button"
              className="ge-btn ge-btn-primary"
              onClick={() => {
                setEditingProdId(null);
                setProdForm({ sku: '', nombre: '', descripcion: '', categoria: 'agua_bidon', unidad_medida: 'bidón', precio_unitario: 4500, es_retornable: true, stock_disponible: 100 });
                setProdModal(true);
              }}
            >
              <Plus size={15} /> Nuevo Producto
            </button>
          </div>
          <div className="ge-table-wrap ge-table-wrap-cards">
            <table className="ge-table ge-table-cards">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Producto</th>
                  <th>Categoría</th>
                  <th>Precio</th>
                  <th>Retornable</th>
                  <th>Stock</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {productos.map((p) => (
                  <tr key={p.id}>
                    <td data-label="SKU"><strong>{p.sku}</strong></td>
                    <td data-label="Producto">
                      <div>
                        <div>{p.nombre}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>{p.unidad_medida}</div>
                      </div>
                    </td>
                    <td data-label="Categoría">{p.categoria}</td>
                    <td data-label="Precio"><strong>${Number(p.precio_unitario).toLocaleString('es-AR')}</strong></td>
                    <td data-label="Retornable">{p.es_retornable ? <span className="ge-badge ge-badge-info">Retornable</span> : 'No'}</td>
                    <td data-label="Stock">{p.stock_disponible}</td>
                    <td className="ge-td-actions">
                      <div>
                        <button
                          type="button"
                          className="ge-btn ge-btn-sm"
                          onClick={() => {
                            setEditingProdId(p.id);
                            setProdForm({ ...p });
                            setProdModal(true);
                          }}
                        >
                          <Edit size={14} /> Editar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="ge-card ge-card-table-cards">
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
            <button
              type="button"
              className="ge-btn ge-btn-primary"
              onClick={() => {
                setEditingPlanId(null);
                setPlanForm({
                  tipo: 'plan',
                  nombre: '',
                  descripcion: '',
                  precio: 15000,
                  descuento_porcentaje: 10,
                  frecuencia_dias: 7,
                  cantidad_incluida: 4,
                  producto_id: productos[0]?.id || '',
                  vigente_desde: new Date().toISOString().slice(0, 10),
                  vigente_hasta: '',
                  activo: true,
                });
                setPlanModal(true);
              }}
            >
              <Plus size={15} /> Nuevo Plan / Promoción
            </button>
          </div>
          <div className="ge-table-wrap ge-table-wrap-cards">
            <table className="ge-table ge-table-cards">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Nombre</th>
                  <th>Precio / Dto.</th>
                  <th>Vigencia</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {planes.map((pl) => (
                  <tr key={pl.id}>
                    <td data-label="Tipo"><span className="ge-badge ge-badge-info">{pl.tipo}</span></td>
                    <td data-label="Nombre">
                      <div>
                        <strong>{pl.nombre}</strong>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>{pl.descripcion}</div>
                      </div>
                    </td>
                    <td data-label="Precio / Dto.">
                      ${Number(pl.precio).toLocaleString('es-AR')} ({pl.descuento_porcentaje}% dto)
                    </td>
                    <td data-label="Vigencia">
                      {pl.vigente_desde} → {pl.vigente_hasta || 'Sin vencimiento'}
                    </td>
                    <td data-label="Estado">
                      <span className={`ge-badge ${pl.estado_vigencia === 'vigente' ? 'ge-badge-success' : 'ge-badge-danger'}`}>
                        {pl.estado_vigencia}
                      </span>
                    </td>
                    <td className="ge-td-actions">
                      <div>
                        <button
                          type="button"
                          className="ge-btn ge-btn-sm"
                          onClick={() => {
                            setEditingPlanId(pl.id);
                            setPlanForm({ ...pl, vigente_hasta: pl.vigente_hasta || '', producto_id: pl.producto_id || '' });
                            setPlanModal(true);
                          }}
                        >
                          <Edit size={14} /> Editar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {prodModal && (
        <div className="ge-modal-backdrop">
          <div className="ge-modal" style={{ maxWidth: 480 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{editingProdId ? 'Editar Producto' : 'Nuevo Producto'}</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setProdModal(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={saveProducto} style={{ display: 'grid', gap: 10 }}>
              <div className="ge-grid-2" style={{ gap: 10 }}>
                <div>
                  <label className="ge-label">SKU</label>
                  <input className="ge-input" required value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Nombre</label>
                  <input className="ge-input" required value={prodForm.nombre} onChange={(e) => setProdForm({ ...prodForm, nombre: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Precio unitario</label>
                  <input type="number" step="0.01" className="ge-input" required value={prodForm.precio_unitario} onChange={(e) => setProdForm({ ...prodForm, precio_unitario: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Stock disponible</label>
                  <input type="number" className="ge-input" value={prodForm.stock_disponible} onChange={(e) => setProdForm({ ...prodForm, stock_disponible: e.target.value })} />
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={prodForm.es_retornable} onChange={(e) => setProdForm({ ...prodForm, es_retornable: e.target.checked })} />
                Es envase retornable en comodato
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ge-btn" onClick={() => setProdModal(false)}>Cancelar</button>
                <button type="submit" className="ge-btn ge-btn-primary">Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {planModal && (
        <div className="ge-modal-backdrop">
          <div className="ge-modal" style={{ maxWidth: 500 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{editingPlanId ? 'Editar Plan / Promoción' : 'Nuevo Plan / Promoción'}</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setPlanModal(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={savePlan} style={{ display: 'grid', gap: 10 }}>
              <div className="ge-grid-2" style={{ gap: 10 }}>
                <div>
                  <label className="ge-label">Tipo</label>
                  <select className="ge-select" value={planForm.tipo} onChange={(e) => setPlanForm({ ...planForm, tipo: e.target.value })}>
                    <option value="plan">Plan de abono</option>
                    <option value="promocion">Promoción</option>
                  </select>
                </div>
                <div>
                  <label className="ge-label">Nombre</label>
                  <input className="ge-input" required value={planForm.nombre} onChange={(e) => setPlanForm({ ...planForm, nombre: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Precio</label>
                  <input type="number" step="0.01" className="ge-input" value={planForm.precio} onChange={(e) => setPlanForm({ ...planForm, precio: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Descuento %</label>
                  <input type="number" step="0.01" className="ge-input" value={planForm.descuento_porcentaje} onChange={(e) => setPlanForm({ ...planForm, descuento_porcentaje: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Vigente desde</label>
                  <input type="date" className="ge-input" required value={planForm.vigente_desde} onChange={(e) => setPlanForm({ ...planForm, vigente_desde: e.target.value })} />
                </div>
                <div>
                  <label className="ge-label">Vigente hasta</label>
                  <input type="date" className="ge-input" value={planForm.vigente_hasta} onChange={(e) => setPlanForm({ ...planForm, vigente_hasta: e.target.value })} />
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={planForm.activo} onChange={(e) => setPlanForm({ ...planForm, activo: e.target.checked })} />
                Activo
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ge-btn" onClick={() => setPlanModal(false)}>Cancelar</button>
                <button type="submit" className="ge-btn ge-btn-primary">Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
