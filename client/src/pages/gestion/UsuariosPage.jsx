import React, { useEffect, useState } from 'react';
import { UserPlus, MapPin, ShieldCheck, X } from 'lucide-react';
import { apiFetch } from '../../utils/api';

export default function UsuariosPage() {
  const [usuarios, setUsuarios] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    email: '',
    nombre_completo: '',
    telefono: '',
    password: '',
    rol: 'operario',
    vehiculo_info: '',
    geolocalizacion_habilitada: true,
  });

  const load = async () => {
    const res = await apiFetch('/gestion/usuarios');
    setUsuarios(res.usuarios || []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    await apiFetch('/gestion/usuarios', { method: 'POST', body: JSON.stringify(form) });
    setModalOpen(false);
    setForm({ email: '', nombre_completo: '', telefono: '', password: '', rol: 'operario', vehiculo_info: '', geolocalizacion_habilitada: true });
    load();
  };

  const updateUsuario = async (id, patch) => {
    await apiFetch(`/gestion/usuarios/${id}`, { method: 'PUT', body: JSON.stringify(patch) });
    load();
  };

  const toggleGeo = async (u) => {
    await apiFetch(`/gestion/usuarios/${u.id}/geolocalizacion`, {
      method: 'PATCH',
      body: JSON.stringify({ geolocalizacion_habilitada: !u.geolocalizacion_habilitada }),
    });
    load();
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0 }}>Gestión de Usuarios, Roles y Control de GPS</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Administrá cuentas autorizadas (SysAdmins, Administradores, Operarios) y habilitá/deshabilitá el envío de geolocalización por operario.
          </p>
        </div>
        <button type="button" className="ge-btn ge-btn-primary" onClick={() => setModalOpen(true)}>
          <UserPlus size={16} /> Nuevo Usuario
        </button>
      </div>

      <div className="ge-card">
        <div className="ge-table-wrap">
          <table className="ge-table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Email</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Envío Geolocalización</th>
                <th>Vehículo</th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.nombre_completo}</strong></td>
                  <td>{u.email}</td>
                  <td>
                    <select className="ge-select" style={{ width: 'auto' }} value={u.rol} onChange={(e) => updateUsuario(u.id, { rol: e.target.value })}>
                      <option value="sysadmin">SysAdmin</option>
                      <option value="administrador">Administrador</option>
                      <option value="operario">Operario</option>
                      <option value="pendiente_aprobacion">Pendiente aprobación</option>
                    </select>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`ge-btn ge-btn-sm ${u.habilitado ? 'ge-btn-success' : 'ge-btn-danger'}`}
                      onClick={() => updateUsuario(u.id, { habilitado: !u.habilitado })}
                    >
                      <ShieldCheck size={14} /> {u.habilitado ? 'Habilitado' : 'Deshabilitado'}
                    </button>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`ge-btn ge-btn-sm ${u.geolocalizacion_habilitada ? 'ge-btn-primary' : ''}`}
                      onClick={() => toggleGeo(u)}
                    >
                      <MapPin size={14} /> {u.geolocalizacion_habilitada ? 'GPS Activo' : 'GPS Bloqueado'}
                    </button>
                  </td>
                  <td>{u.vehiculo_info || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="ge-modal-backdrop">
          <div className="ge-modal" style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Alta de Usuario</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreate} style={{ display: 'grid', gap: 10 }}>
              <div>
                <label className="ge-label">Nombre completo</label>
                <input className="ge-input" required value={form.nombre_completo} onChange={(e) => setForm({ ...form, nombre_completo: e.target.value })} />
              </div>
              <div>
                <label className="ge-label">Email</label>
                <input type="email" className="ge-input" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <label className="ge-label">Contraseña inicial</label>
                <input type="password" className="ge-input" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </div>
              <div>
                <label className="ge-label">Rol</label>
                <select className="ge-select" value={form.rol} onChange={(e) => setForm({ ...form, rol: e.target.value })}>
                  <option value="operario">Operario</option>
                  <option value="administrador">Administrador</option>
                  <option value="sysadmin">SysAdmin</option>
                </select>
              </div>
              <div>
                <label className="ge-label">Vehículo (para operarios)</label>
                <input className="ge-input" value={form.vehiculo_info} onChange={(e) => setForm({ ...form, vehiculo_info: e.target.value })} />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={form.geolocalizacion_habilitada} onChange={(e) => setForm({ ...form, geolocalizacion_habilitada: e.target.checked })} />
                Habilitar envío de geolocalización en tiempo real
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ge-btn" onClick={() => setModalOpen(false)}>Cancelar</button>
                <button type="submit" className="ge-btn ge-btn-primary">Crear Usuario</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
