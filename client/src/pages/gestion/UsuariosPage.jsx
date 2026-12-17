import React, { useEffect, useState } from 'react';
import { UserPlus, MapPin, ShieldCheck, X, KeyRound, Copy, Check, RefreshCw, Eye, EyeOff, Edit } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

const USERNAME_REGEX = /^[a-z0-9._-]{2,80}$/;

const EMPTY_FORM = {
  email: '',
  username: '',
  nombre_completo: '',
  telefono: '',
  password: '',
  rol: 'operario',
  vehiculo_info: '',
  habilitado: true,
  geolocalizacion_habilitada: true,
  debe_cambiar_password: true,
};

export default function UsuariosPage() {
  const { user: currentUser } = useAuth();
  const [usuarios, setUsuarios] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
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
  const [statusMsg, setStatusMsg] = useState('');

  const [form, setForm] = useState(EMPTY_FORM);

  const load = async () => {
    const res = await apiFetch('/gestion/usuarios');
    setUsuarios(res.usuarios || []);
  };

  useEffect(() => {
    load();
  }, []);

  const canManageUser = (target) => {
    if (!currentUser) return false;
    if (currentUser.rol === 'sysadmin') return true;
    return ['operario', 'pendiente_aprobacion'].includes(target.rol);
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setForm(EMPTY_FORM);
    setErrorMsg('');
    setModalOpen(true);
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    setForm({
      email: u.email || '',
      username: u.username || '',
      nombre_completo: u.nombre_completo || '',
      telefono: u.telefono || '',
      password: '',
      rol: u.rol || 'operario',
      vehiculo_info: u.vehiculo_info || '',
      habilitado: Boolean(u.habilitado),
      geolocalizacion_habilitada: Boolean(u.geolocalizacion_habilitada),
      debe_cambiar_password: Boolean(u.debe_cambiar_password),
    });
    setErrorMsg('');
    setModalOpen(true);
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');

    const normalizedUsername = form.username.trim().toLowerCase();
    if (normalizedUsername) {
      if (!USERNAME_REGEX.test(normalizedUsername)) {
        setErrorMsg(
          'El nombre de usuario debe tener entre 2 y 80 caracteres (letras, números, punto, guion o guion bajo, sin espacios ni @).'
        );
        return;
      }
      const duplicate = usuarios.find(
        (u) =>
          u.username &&
          String(u.username).trim().toLowerCase() === normalizedUsername &&
          (!editingUser || u.id !== editingUser.id)
      );
      if (duplicate) {
        setErrorMsg(
          `El nombre de usuario "${normalizedUsername}" ya existe (asignado a ${duplicate.nombre_completo}).`
        );
        return;
      }
    }

    try {
      if (editingUser) {
        const { password, debe_cambiar_password, ...rest } = form;
        const editPayload = { ...rest, username: normalizedUsername || null };
        await apiFetch(`/gestion/usuarios/${editingUser.id}`, {
          method: 'PUT',
          body: JSON.stringify(editPayload),
        });
        setStatusMsg(`Usuario ${form.nombre_completo} actualizado correctamente.`);
      } else {
        await apiFetch('/gestion/usuarios', {
          method: 'POST',
          body: JSON.stringify({ ...form, username: normalizedUsername || null }),
        });
        setStatusMsg(`Usuario ${form.nombre_completo} creado correctamente.`);
      }
      setModalOpen(false);
      setEditingUser(null);
      setForm(EMPTY_FORM);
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
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
      <div className="ge-section-header">
        <div>
          <h2 style={{ margin: 0 }}>Usuarios</h2>
          <p style={{ margin: '3px 0 0', color: 'var(--text-soft)', fontSize: '0.86rem' }}>
            Administrá cuentas autorizadas, editá datos de operarios, definí o reseteá contraseñas temporales y controlá el GPS.
          </p>
        </div>
        <div className="ge-section-actions">
          <button type="button" className="ge-btn ge-btn-primary ge-btn-compact-mobile" onClick={openCreateModal} aria-label="Nuevo Usuario" title="Nuevo Usuario">
            <UserPlus size={16} /> <span className="ge-btn-label-full">Nuevo Usuario</span><span className="ge-btn-label-short">Nuevo</span>
          </button>
        </div>
      </div>

      {statusMsg && <div className="ge-badge ge-badge-success" style={{ padding: '10px 14px' }}>{statusMsg}</div>}

      <div className="ge-card ge-card-table-cards">
        <div className="ge-table-wrap ge-table-wrap-cards">
          <table className="ge-table ge-table-cards">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Usuario</th>
                <th>Email / Teléfono</th>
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
                  <td data-label="Nombre">
                    <div>
                      <div style={{ fontWeight: 700 }}>{u.nombre_completo}</div>
                      {u.debe_cambiar_password && (
                        <span className="ge-badge ge-badge-warning" style={{ marginTop: 4 }}>
                          Clave temporal
                        </span>
                      )}
                    </div>
                  </td>
                  <td data-label="Usuario">
                    {u.username ? (
                      <span className="ge-badge ge-badge-info">@{u.username}</span>
                    ) : (
                      <span style={{ color: 'var(--text-soft)' }}>-</span>
                    )}
                  </td>
                  <td data-label="Email / Teléfono">
                    <div>
                      <div>{u.email}</div>
                      {u.telefono && <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>{u.telefono}</div>}
                    </div>
                  </td>
                  <td data-label="Rol">
                    <select
                      className="ge-select"
                      style={{ width: 'auto' }}
                      value={u.rol}
                      disabled={!canManageUser(u)}
                      onChange={(e) => updateUsuario(u.id, { rol: e.target.value })}
                    >
                      <option value="sysadmin">SysAdmin</option>
                      <option value="administrador">Administrador</option>
                      <option value="operario">Operario</option>
                      <option value="pendiente_aprobacion">Pendiente aprobación</option>
                    </select>
                  </td>
                  <td data-label="Estado">
                    <button
                      type="button"
                      className={`ge-btn ge-btn-sm ${u.habilitado ? 'ge-btn-success' : 'ge-btn-danger'}`}
                      disabled={!canManageUser(u)}
                      onClick={() => updateUsuario(u.id, { habilitado: !u.habilitado })}
                    >
                      <ShieldCheck size={14} /> {u.habilitado ? 'Habilitado' : 'Deshabilitado'}
                    </button>
                  </td>
                  <td data-label="Geolocalización">
                    <button
                      type="button"
                      className={`ge-btn ge-btn-sm ${u.geolocalizacion_habilitada ? 'ge-btn-primary' : ''}`}
                      disabled={!canManageUser(u)}
                      onClick={() => toggleGeo(u)}
                    >
                      <MapPin size={14} /> {u.geolocalizacion_habilitada ? 'GPS Activo' : 'GPS Bloqueado'}
                    </button>
                  </td>
                  <td data-label="Vehículo">{u.vehiculo_info || '-'}</td>
                  <td className="ge-td-actions">
                    {canManageUser(u) ? (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" className="ge-btn ge-btn-sm" onClick={() => openEditModal(u)}>
                          <Edit size={14} /> Editar
                        </button>
                        <button type="button" className="ge-btn ge-btn-sm" onClick={() => openPwdModal(u)}>
                          <KeyRound size={14} /> Contraseña
                        </button>
                      </div>
                    ) : (
                      <div>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>Solo SysAdmin</span>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="ge-modal-backdrop" role="dialog" aria-modal="true" aria-label={editingUser ? 'Editar usuario' : 'Alta de usuario'}>
          <div className="ge-modal" style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{editingUser ? `Editar Usuario · ${editingUser.nombre_completo}` : 'Alta de Usuario'}</h3>
              <button type="button" className="ge-btn ge-btn-sm" onClick={() => setModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            {errorMsg && <div className="ge-badge ge-badge-danger" style={{ width: '100%', padding: 8, marginBottom: 10, whiteSpace: 'normal' }}>{errorMsg}</div>}
            <form onSubmit={handleSaveUser} style={{ display: 'grid', gap: 10 }}>
              <div>
                <label className="ge-label">Nombre completo</label>
                <input className="ge-input" required value={form.nombre_completo} onChange={(e) => setForm({ ...form, nombre_completo: e.target.value })} />
              </div>
              <div>
                <label className="ge-label">Email</label>
                <input type="email" className="ge-input" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <label className="ge-label">Nombre de usuario (opcional)</label>
                <input
                  type="text"
                  className="ge-input"
                  autoCapitalize="none"
                  autoCorrect="off"
                  placeholder="Ej: operario1 (opcional)"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                />
                <div style={{ fontSize: '0.75rem', color: 'var(--text-soft)', marginTop: 3 }}>
                  Opcional. Permite iniciar sesión sin escribir el correo completo.
                </div>
              </div>
              <div>
                <label className="ge-label">Teléfono</label>
                <input className="ge-input" placeholder="+54 11 ..." value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} />
              </div>
              {!editingUser && (
                <div>
                  <label className="ge-label">Contraseña inicial</label>
                  <input type="password" className="ge-input" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                </div>
              )}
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
              {editingUser ? (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" checked={form.habilitado} onChange={(e) => setForm({ ...form, habilitado: e.target.checked })} />
                  Usuario habilitado para ingresar al sistema
                </label>
              ) : (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" checked={form.debe_cambiar_password} onChange={(e) => setForm({ ...form, debe_cambiar_password: e.target.checked })} />
                  Exigir cambio de contraseña en el primer ingreso
                </label>
              )}
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={form.geolocalizacion_habilitada} onChange={(e) => setForm({ ...form, geolocalizacion_habilitada: e.target.checked })} />
                Habilitar envío de geolocalización en tiempo real
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ge-btn" onClick={() => setModalOpen(false)}>Cancelar</button>
                <button type="submit" className="ge-btn ge-btn-primary">
                  {editingUser ? 'Guardar Cambios' : 'Crear Usuario'}
                </button>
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
