import React, { useEffect, useState } from 'react';
import { UserPlus, MapPin, ShieldCheck, X, KeyRound, Copy, Check, RefreshCw, Eye, EyeOff } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

export default function UsuariosPage() {
  const { user: currentUser } = useAuth();
  const [usuarios, setUsuarios] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [pwdModal, setPwdModal] = useState({ open: false, target: null });
  const [pwdForm, setPwdForm] = useState({
    password: '',
    es_temporal: true,
    enviar_email: false,
  });
  const [showPwd, setShowPwd] = useState(false);
  const [pwdResult, setPwdResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [form, setForm] = useState({
    email: '',
    nombre_completo: '',
    telefono: '',
    password: '',
    rol: 'operario',
    vehiculo_info: '',
    geolocalizacion_habilitada: true,
    debe_cambiar_password: true,
  });

  const load = async () => {
    const res = await apiFetch('/gestion/usuarios');
    setUsuarios(res.usuarios || []);
  };

  useEffect(() => {
    load();
  }, []);

  const canManagePassword = (target) => {
    if (!currentUser) return false;
    if (currentUser.rol === 'sysadmin') return true;
    return ['operario', 'pendiente_aprobacion'].includes(target.rol);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiFetch('/gestion/usuarios', { method: 'POST', body: JSON.stringify(form) });
      setModalOpen(false);
      setForm({
        email: '',
        nombre_completo: '',
        telefono: '',
        password: '',
        rol: 'operario',
        vehiculo_info: '',
        geolocalizacion_habilitada: true,
        debe_cambiar_password: true,
      });
      load();
    } catch (err) {
      setErrorMsg(err.message);
    }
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

  const openPwdModal = (u) => {
    setPwdModal({ open: true, target: u });
    setPwdForm({ password: '', es_temporal: true, enviar_email: false });
    setPwdResult(null);
    setCopied(false);
    setShowPwd(true);
    setErrorMsg('');
  };

  const handleResetPassword = async (e, generateAuto = false) => {
    if (e) e.preventDefault();
    if (!pwdModal.target) return;
    setErrorMsg('');
    try {
      const res = await apiFetch(`/gestion/usuarios/${pwdModal.target.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({
          password: generateAuto ? undefined : pwdForm.password,
          generar_temporal: generateAuto,
          es_temporal: generateAuto ? true : pwdForm.es_temporal,
          enviar_email: pwdForm.enviar_email,
        }),
      });
      setPwdResult(res);
      setPwdForm((prev) => ({ ...prev, password: res.temporaryPassword || prev.password }));
      load();
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleCopy = async () => {
    if (!pwdResult?.temporaryPassword) return;
    try {
      await navigator.clipboard.writeText(pwdResult.temporaryPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      // Fallback silencioso
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0 }}>Gestión de Usuarios, Roles y Control de GPS</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Administrá cuentas autorizadas, definí o reseteá contraseñas temporales y controlá el envío de geolocalización por operario.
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
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{u.nombre_completo}</div>
                    {u.debe_cambiar_password && (
                      <span className="ge-badge ge-badge-warning" style={{ marginTop: 4 }}>
                        Clave temporal
                      </span>
                    )}
                  </td>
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
                  <td>
                    {canManagePassword(u) ? (
                      <button type="button" className="ge-btn ge-btn-sm" onClick={() => openPwdModal(u)}>
                        <KeyRound size={14} /> Contraseña
                      </button>
                    ) : (
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>Solo SysAdmin</span>
                    )}
                  </td>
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
            {errorMsg && <div className="ge-badge ge-badge-danger" style={{ marginBottom: 10 }}>{errorMsg}</div>}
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
                  {currentUser?.rol === 'sysadmin' && <option value="sysadmin">SysAdmin</option>}
                </select>
              </div>
              <div>
                <label className="ge-label">Vehículo (para operarios)</label>
                <input className="ge-input" value={form.vehiculo_info} onChange={(e) => setForm({ ...form, vehiculo_info: e.target.value })} />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={form.debe_cambiar_password} onChange={(e) => setForm({ ...form, debe_cambiar_password: e.target.checked })} />
                Exigir cambio de contraseña en el primer ingreso
              </label>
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

      {pwdModal.open && pwdModal.target && (
        <div className="ge-modal-backdrop" role="dialog" aria-modal="true" aria-label="Gestionar contraseña de usuario">
          <div className="ge-modal" style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Contraseña · {pwdModal.target.nombre_completo}</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setPwdModal({ open: false, target: null })}>
                <X size={16} />
              </button>
            </div>
            <p style={{ marginTop: 0, fontSize: '0.84rem', color: 'var(--text-soft)' }}>
              Usuario: <strong>{pwdModal.target.email}</strong> ({pwdModal.target.rol})
            </p>

            {errorMsg && <div className="ge-badge ge-badge-danger" style={{ width: '100%', padding: 8, marginBottom: 10 }}>{errorMsg}</div>}

            {pwdResult ? (
              <div style={{ display: 'grid', gap: 12 }}>
                <div className="ge-badge ge-badge-success" style={{ padding: 10 }}>
                  {pwdResult.message}
                </div>
                <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>Contraseña asignada:</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                    <code style={{ fontSize: '1.1rem', fontWeight: 800 }}>{pwdResult.temporaryPassword}</code>
                    <button type="button" className="ge-btn ge-btn-sm" onClick={handleCopy}>
                      {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copiada' : 'Copiar'}
                    </button>
                  </div>
                </div>
                {pwdResult.emailResult?.message && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-soft)' }}>{pwdResult.emailResult.message}</div>
                )}
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" className="ge-btn ge-btn-primary" onClick={() => setPwdModal({ open: false, target: null })}>
                    Listo
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => handleResetPassword(e, false)} style={{ display: 'grid', gap: 12 }}>
                <div>
                  <label className="ge-label">Nueva contraseña (mínimo 6 caracteres)</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type={showPwd ? 'text' : 'password'}
                      className="ge-input"
                      minLength={6}
                      required
                      placeholder="Escribí una clave o usá Generar temporal"
                      value={pwdForm.password}
                      onChange={(e) => setPwdForm({ ...pwdForm, password: e.target.value })}
                    />
                    <button type="button" className="ge-btn ge-btn-sm" onClick={() => setShowPwd((v) => !v)} aria-label="Mostrar u ocultar contraseña">
                      {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem' }}>
                  <input
                    type="checkbox"
                    checked={pwdForm.es_temporal}
                    onChange={(e) => setPwdForm({ ...pwdForm, es_temporal: e.target.checked })}
                  />
                  Exigir cambio de contraseña en el próximo ingreso (clave temporal)
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem' }}>
                  <input
                    type="checkbox"
                    checked={pwdForm.enviar_email}
                    onChange={(e) => setPwdForm({ ...pwdForm, enviar_email: e.target.checked })}
                  />
                  Enviar la contraseña por correo electrónico al usuario
                </label>

                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                  <button type="button" className="ge-btn" onClick={() => handleResetPassword(null, true)}>
                    <RefreshCw size={14} /> Generar temporal automática
                  </button>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="ge-btn" onClick={() => setPwdModal({ open: false, target: null })}>
                      Cancelar
                    </button>
                    <button type="submit" className="ge-btn ge-btn-primary">
                      Guardar Contraseña
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
