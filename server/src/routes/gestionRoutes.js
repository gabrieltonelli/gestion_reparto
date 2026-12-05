const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { withAudit } = require('../config/sequelize');
const {
  ConfiguracionEmpresa,
  Usuario,
  PuntoDespacho,
  Producto,
  PlanPromocion,
  Cliente,
  Recorrido,
  RecorridoOperario,
  RecorridoCliente,
  AgendaReparto,
  Entrega,
  Auditoria,
} = require('../models');
const { requireAuth, requireRole, serializeSafeUser } = require('../middlewares/auth');
const { optimizeStops } = require('../services/routeOptimizer');
const { generateTempPassword, syncSupabasePassword } = require('../services/passwordService');
const emailService = require('../services/emailService');

const router = express.Router();
router.use(requireAuth, requireRole('sysadmin', 'administrador'));

function computePlanStatus(plan) {
  const today = new Date().toISOString().slice(0, 10);
  if (!plan.activo) return 'inactivo';
  if (plan.vigente_desde && plan.vigente_desde > today) return 'programado';
  if (plan.vigente_hasta && plan.vigente_hasta < today) return 'vencido';
  return 'vigente';
}

// =============================================================================
// CONFIGURACIÓN DE EMPRESA Y TIPO DE SERVICIO
// =============================================================================
router.get('/configuracion', async (req, res) => {
  const config = await ConfiguracionEmpresa.findOne();
  return res.json({ configuracion: config });
});

router.put('/configuracion', async (req, res) => {
  try {
    const updated = await withAudit({ ...req, actionDesc: 'Actualización configuración de empresa y servicio' }, async (transaction) => {
      let config = await ConfiguracionEmpresa.findOne({ transaction });
      const payload = {
        nombre_empresa: req.body.nombre_empresa,
        tipo_servicio: req.body.tipo_servicio,
        moneda: req.body.moneda,
        simbolo_moneda: req.body.simbolo_moneda,
        radio_geocerca_metros: Number(req.body.radio_geocerca_metros || 250),
        intervalo_gps_segundos: Number(req.body.intervalo_gps_segundos || 15),
        email_informes: req.body.email_informes,
        logo_url: req.body.logo_url,
        config_extra: req.body.config_extra || {},
      };
      if (!config) {
        config = await ConfiguracionEmpresa.create(payload, { transaction });
      } else {
        await config.update(payload, { transaction });
      }
      return config;
    });
    return res.json({ configuracion: updated });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =============================================================================
// USUARIOS, ROLES Y HABILITACIÓN DE GEOLOCALIZACIÓN
// =============================================================================
router.get('/usuarios', async (req, res) => {
  const users = await Usuario.findAll({ order: [['created_at', 'DESC']] });
  return res.json({ usuarios: users.map(serializeSafeUser) });
});

router.post('/usuarios', async (req, res) => {
  try {
    const {
      email,
      nombre_completo,
      telefono,
      password,
      rol,
      vehiculo_info,
      geolocalizacion_habilitada,
      debe_cambiar_password,
    } = req.body;
    if (!email || !nombre_completo || !rol) {
      return res.status(400).json({ error: 'Email, nombre completo y rol son obligatorios.' });
    }
    if (rol === 'sysadmin' && req.user.rol !== 'sysadmin') {
      return res.status(403).json({ error: 'Solo un SysAdmin puede crear otros SysAdmins.' });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const exists = await Usuario.findOne({ where: { email: normalizedEmail } });
    if (exists) {
      return res.status(409).json({ error: 'Ya existe un usuario con ese email.' });
    }

    const hash = password ? await bcrypt.hash(String(password), 10) : null;
    const supabaseUid = password
      ? await syncSupabasePassword(
          { email: normalizedEmail, nombre_completo: String(nombre_completo).trim(), rol },
          String(password)
        )
      : null;

    const created = await withAudit({ ...req, actionDesc: `Alta de usuario ${normalizedEmail} (${rol})` }, async (transaction) => {
      return Usuario.create(
        {
          email: normalizedEmail,
          nombre_completo: String(nombre_completo).trim(),
          telefono: telefono || null,
          password_hash: hash,
          supabase_uid: supabaseUid,
          rol,
          vehiculo_info: vehiculo_info || null,
          habilitado: true,
          debe_cambiar_password: Boolean(debe_cambiar_password),
          geolocalizacion_habilitada: geolocalizacion_habilitada !== undefined ? Boolean(geolocalizacion_habilitada) : rol === 'operario',
        },
        { transaction }
      );
    });
    return res.status(201).json({ usuario: serializeSafeUser(created) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/usuarios/:id', async (req, res) => {
  try {
    const target = await Usuario.findByPk(req.params.id);
    if (!target) return res.status(404).json({ error: 'Usuario no encontrado.' });

    if (req.user.rol !== 'sysadmin') {
      if (!['operario', 'pendiente_aprobacion'].includes(target.rol)) {
        return res.status(403).json({
          error: 'Un Administrador solo puede modificar usuarios operarios o pendientes.',
        });
      }
      if (req.body.rol === 'sysadmin') {
        return res.status(403).json({ error: 'Solo un SysAdmin puede asignar rol SysAdmin.' });
      }
    }

    const fields = {};
    if (req.body.email !== undefined) {
      const normalizedEmail = String(req.body.email).trim().toLowerCase();
      if (!normalizedEmail) {
        return res.status(400).json({ error: 'El correo electrónico no puede estar vacío.' });
      }
      if (normalizedEmail !== target.email.toLowerCase()) {
        const conflict = await Usuario.findOne({
          where: { email: normalizedEmail, id: { [Op.ne]: target.id } },
        });
        if (conflict) {
          return res.status(409).json({ error: 'Ya existe otro usuario registrado con ese correo.' });
        }
        fields.email = normalizedEmail;
      }
    }

    if (req.body.nombre_completo !== undefined) fields.nombre_completo = String(req.body.nombre_completo).trim();
    if (req.body.telefono !== undefined) fields.telefono = req.body.telefono ? String(req.body.telefono).trim() : null;
    if (req.body.rol !== undefined) fields.rol = req.body.rol;
    if (req.body.habilitado !== undefined) fields.habilitado = Boolean(req.body.habilitado);
    if (req.body.geolocalizacion_habilitada !== undefined) {
      fields.geolocalizacion_habilitada = Boolean(req.body.geolocalizacion_habilitada);
    }
    if (req.body.vehiculo_info !== undefined) {
      fields.vehiculo_info = req.body.vehiculo_info ? String(req.body.vehiculo_info).trim() : null;
    }
    if (req.body.password) {
      fields.password_hash = await bcrypt.hash(String(req.body.password), 10);
      fields.supabase_uid = await syncSupabasePassword(
        { ...target.toJSON(), email: fields.email || target.email },
        String(req.body.password)
      );
    }

    const updated = await withAudit({ ...req, actionDesc: `Actualización de usuario ${target.email}` }, async (transaction) => {
      await target.update(fields, { transaction });
      return target;
    });

    return res.json({ usuario: serializeSafeUser(updated) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/usuarios/:id/geolocalizacion', async (req, res) => {
  try {
    const target = await Usuario.findByPk(req.params.id);
    if (!target) return res.status(404).json({ error: 'Usuario no encontrado.' });
    const enabled = Boolean(req.body.geolocalizacion_habilitada);

    await withAudit(
      { ...req, actionDesc: `${enabled ? 'Habilitar' : 'Deshabilitar'} GPS para ${target.email}` },
      async (transaction) => {
        await target.update({ geolocalizacion_habilitada: enabled }, { transaction });
      }
    );

    return res.json({ usuario: serializeSafeUser(target) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/gestion/usuarios/:id/reset-password
 * Permite a un Administrador (para operarios/pendientes) o SysAdmin (cualquier usuario)
 * definir o generar una contraseña temporal con cambio obligatorio opcional.
 */
router.post('/usuarios/:id/reset-password', async (req, res) => {
  try {
    const target = await Usuario.findByPk(req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    // Regla jerárquica: Administrador solo puede gestionar operarios o pendientes; SysAdmin a todos
    if (
      req.user.rol !== 'sysadmin' &&
      !['operario', 'pendiente_aprobacion'].includes(target.rol)
    ) {
      return res.status(403).json({
        error: 'Un Administrador solo puede establecer o resetear la contraseña de operarios o cuentas pendientes.',
      });
    }

    const { password, generar_temporal = false, es_temporal = true, enviar_email = false } = req.body;
    const finalPassword = generar_temporal ? generateTempPassword() : String(password || '').trim();

    if (finalPassword.length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
    }

    const passwordHash = await bcrypt.hash(finalPassword, 10);
    const supabaseUid = await syncSupabasePassword(target, finalPassword);

    await withAudit(
      {
        ...req,
        actionDesc: `Restablecimiento de contraseña${es_temporal ? ' temporal' : ''} para ${target.email}`,
      },
      async (transaction) => {
        await target.update(
          {
            password_hash: passwordHash,
            debe_cambiar_password: Boolean(es_temporal),
            supabase_uid: target.supabase_uid || supabaseUid,
          },
          { transaction }
        );
      }
    );

    let emailResult = null;
    if (enviar_email && target.email) {
      try {
        const loginUrl = `${(
          process.env.PUBLIC_SITE_URL ||
          process.env.CLIENT_URL ||
          process.env.URL ||
          'http://localhost:5173'
        ).replace(/\/+$/, '')}/login`;
        const header = await emailService.getHeaderHtml(
          'Credenciales de Acceso',
          'Gestión de Entregas (GE)'
        );
        emailResult = await emailService.sendMail(
          {
            to: target.email,
            subject: '[GE] Tu contraseña de acceso fue actualizada',
            html: `
              <div style="font-family:Segoe UI, Arial, sans-serif; max-width:560px; margin:0 auto; border:1px solid #e2e8f0; border-radius:10px; overflow:hidden;">
                ${header}
                <div style="padding:20px;">
                  <p>Hola <strong>${target.nombre_completo}</strong>,</p>
                  <p>Un administrador generó una nueva contraseña ${es_temporal ? '<strong>temporal</strong> ' : ''}para tu cuenta:</p>
                  <p style="background:#f1f5f9; padding:12px 16px; border-radius:8px; font-size:18px; font-weight:700; letter-spacing:0.5px;">
                    ${finalPassword}
                  </p>
                  ${
                    es_temporal
                      ? '<p>Al ingresar por primera vez, el sistema te pedirá definir tu contraseña personal.</p>'
                      : ''
                  }
                  <p><a href="${loginUrl}" style="display:inline-block; background:#0284c7; color:#fff; padding:10px 18px; border-radius:8px; text-decoration:none; font-weight:600;">Ingresar al sistema</a></p>
                </div>
              </div>
            `,
          },
          'internal'
        );
      } catch (mailErr) {
        emailResult = { ok: false, error: mailErr.message };
      }
    }

    return res.json({
      message: `Contraseña ${es_temporal ? 'temporal ' : ''}actualizada para ${target.nombre_completo}.`,
      usuario: serializeSafeUser(target),
      temporaryPassword: finalPassword,
      emailResult,
    });
  } catch (err) {
    console.error('[POST /api/gestion/usuarios/:id/reset-password Error]:', err);
    return res.status(500).json({ error: err.message });
  }
});

// =============================================================================
// PUNTOS DE DESPACHO
// =============================================================================
router.get('/puntos-despacho', async (req, res) => {
  const puntos = await PuntoDespacho.findAll({ order: [['es_principal', 'DESC'], ['nombre', 'ASC']] });
  return res.json({ puntos });
});

router.post('/puntos-despacho', async (req, res) => {
  try {
    const created = await withAudit({ ...req, actionDesc: `Alta punto de despacho: ${req.body.nombre}` }, async (transaction) => {
      return PuntoDespacho.create(req.body, { transaction });
    });
    return res.status(201).json({ punto: created });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/puntos-despacho/:id', async (req, res) => {
  try {
    const punto = await PuntoDespacho.findByPk(req.params.id);
    if (!punto) return res.status(404).json({ error: 'Punto de despacho no encontrado.' });
    await withAudit({ ...req, actionDesc: `Actualización punto de despacho: ${punto.nombre}` }, async (transaction) => {
      await punto.update(req.body, { transaction });
    });
    return res.json({ punto });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/puntos-despacho/:id', async (req, res) => {
  try {
    const punto = await PuntoDespacho.findByPk(req.params.id);
    if (!punto) return res.status(404).json({ error: 'Punto de despacho no encontrado.' });
    await withAudit({ ...req, actionDesc: `Eliminación punto de despacho: ${punto.nombre}` }, async (transaction) => {
      await punto.destroy({ transaction });
    });
    return res.json({ message: 'Punto de despacho eliminado.' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =============================================================================
// PRODUCTOS
// =============================================================================
router.get('/productos', async (req, res) => {
  const productos = await Producto.findAll({ order: [['nombre', 'ASC']] });
  return res.json({ productos });
});

router.post('/productos', async (req, res) => {
  try {
    const created = await withAudit({ ...req, actionDesc: `Alta producto: ${req.body.nombre}` }, async (transaction) => {
      return Producto.create(req.body, { transaction });
    });
    return res.status(201).json({ producto: created });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/productos/:id', async (req, res) => {
  try {
    const prod = await Producto.findByPk(req.params.id);
    if (!prod) return res.status(404).json({ error: 'Producto no encontrado.' });
    await withAudit({ ...req, actionDesc: `Actualización producto: ${prod.nombre}` }, async (transaction) => {
      await prod.update(req.body, { transaction });
    });
    return res.json({ producto: prod });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/productos/:id', async (req, res) => {
  try {
    const prod = await Producto.findByPk(req.params.id);
    if (!prod) return res.status(404).json({ error: 'Producto no encontrado.' });
    await withAudit({ ...req, actionDesc: `Eliminación producto: ${prod.nombre}` }, async (transaction) => {
      await prod.destroy({ transaction });
    });
    return res.json({ message: 'Producto eliminado.' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =============================================================================
// PLANES Y PROMOCIONES CON VIGENCIAS
// =============================================================================
router.get('/planes', async (req, res) => {
  const planes = await PlanPromocion.findAll({
    include: [{ model: Producto, as: 'producto', attributes: ['id', 'nombre', 'sku'] }],
    order: [['vigente_desde', 'DESC']],
  });
  return res.json({
    planes: planes.map((p) => ({
      ...p.toJSON(),
      estado_vigencia: computePlanStatus(p),
    })),
  });
});

router.post('/planes', async (req, res) => {
  try {
    const created = await withAudit({ ...req, actionDesc: `Alta plan/promoción: ${req.body.nombre}` }, async (transaction) => {
      return PlanPromocion.create(req.body, { transaction });
    });
    return res.status(201).json({ plan: { ...created.toJSON(), estado_vigencia: computePlanStatus(created) } });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/planes/:id', async (req, res) => {
  try {
    const plan = await PlanPromocion.findByPk(req.params.id);
    if (!plan) return res.status(404).json({ error: 'Plan/Promoción no encontrado.' });
    await withAudit({ ...req, actionDesc: `Actualización plan/promoción: ${plan.nombre}` }, async (transaction) => {
      await plan.update(req.body, { transaction });
    });
    return res.json({ plan: { ...plan.toJSON(), estado_vigencia: computePlanStatus(plan) } });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/planes/:id', async (req, res) => {
  try {
    const plan = await PlanPromocion.findByPk(req.params.id);
    if (!plan) return res.status(404).json({ error: 'Plan no encontrado.' });
    await withAudit({ ...req, actionDesc: `Eliminación plan: ${plan.nombre}` }, async (transaction) => {
      await plan.destroy({ transaction });
    });
    return res.json({ message: 'Plan eliminado.' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =============================================================================
// CLIENTES Y GENERACIÓN DE QR ÚNICO
// =============================================================================
router.get('/clientes', async (req, res) => {
  const { q } = req.query;
  const where = {};
  if (q) {
    where[Op.or] = [
      { nombre_completo: { [Op.iLike]: `%${q}%` } },
      { codigo_cliente: { [Op.iLike]: `%${q}%` } },
      { direccion: { [Op.iLike]: `%${q}%` } },
    ];
  }
  const clientes = await Cliente.findAll({
    where,
    include: [
      { model: PlanPromocion, as: 'plan', attributes: ['id', 'nombre', 'tipo'] },
      { model: PuntoDespacho, as: 'puntoDespacho', attributes: ['id', 'nombre'] },
    ],
    order: [['codigo_cliente', 'ASC']],
  });
  return res.json({ clientes });
});

router.post('/clientes', async (req, res) => {
  try {
    const count = await Cliente.count();
    const codigo = req.body.codigo_cliente || `CLI-${String(count + 1).padStart(3, '0')}`;
    const qrToken = `qr-${crypto.randomUUID().slice(0, 12)}`;
    const created = await withAudit({ ...req, actionDesc: `Alta cliente ${req.body.nombre_completo}` }, async (transaction) => {
      return Cliente.create(
        {
          ...req.body,
          codigo_cliente: codigo,
          qr_token: qrToken,
          lat: Number(req.body.lat || -34.6037),
          lng: Number(req.body.lng || -58.3816),
        },
        { transaction }
      );
    });
    return res.status(201).json({ cliente: created });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/clientes/:id', async (req, res) => {
  try {
    const cliente = await Cliente.findByPk(req.params.id);
    if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado.' });
    await withAudit({ ...req, actionDesc: `Actualización cliente ${cliente.nombre_completo}` }, async (transaction) => {
      const payload = { ...req.body };
      delete payload.qr_token;
      await cliente.update(payload, { transaction });
    });
    return res.json({ cliente });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/clientes/:id/regenerar-qr', async (req, res) => {
  try {
    const cliente = await Cliente.findByPk(req.params.id);
    if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado.' });
    const newToken = `qr-${crypto.randomUUID().slice(0, 12)}`;
    await withAudit({ ...req, actionDesc: `Regeneración QR para cliente ${cliente.codigo_cliente}` }, async (transaction) => {
      await cliente.update({ qr_token: newToken }, { transaction });
    });
    return res.json({ cliente });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =============================================================================
// RECORRIDOS (M:N CON OPERARIOS Y PARADAS ORDENADAS)
// =============================================================================
router.get('/recorridos', async (req, res) => {
  const recorridos = await Recorrido.findAll({
    include: [
      { model: PuntoDespacho, as: 'puntoDespacho', attributes: ['id', 'nombre', 'lat', 'lng'] },
      {
        model: Usuario,
        as: 'operarios',
        attributes: ['id', 'nombre_completo', 'email', 'vehiculo_info', 'conectado'],
        through: { attributes: ['es_titular'] },
      },
      {
        model: RecorridoCliente,
        as: 'paradas',
        include: [{ model: Cliente, as: 'cliente', attributes: ['id', 'codigo_cliente', 'nombre_completo', 'direccion', 'lat', 'lng'] }],
      },
    ],
    order: [
      ['nombre', 'ASC'],
      [{ model: RecorridoCliente, as: 'paradas' }, 'orden', 'ASC'],
    ],
  });
  return res.json({ recorridos });
});

router.post('/recorridos', async (req, res) => {
  try {
    const { operarios = [], clienteIds = [], ...recData } = req.body;
    const created = await withAudit({ ...req, actionDesc: `Creación de recorrido ${recData.nombre}` }, async (transaction) => {
      const rec = await Recorrido.create(recData, { transaction });
      if (operarios.length > 0) {
        await RecorridoOperario.bulkCreate(
          operarios.map((op) => ({
            recorrido_id: rec.id,
            operario_id: typeof op === 'string' ? op : op.operario_id,
            es_titular: typeof op === 'object' ? Boolean(op.es_titular) : false,
          })),
          { transaction }
        );
      }
      if (clienteIds.length > 0) {
        await RecorridoCliente.bulkCreate(
          clienteIds.map((cid, idx) => ({
            recorrido_id: rec.id,
            cliente_id: cid,
            orden: idx + 1,
          })),
          { transaction }
        );
      }
      return rec;
    });
    return res.status(201).json({ recorrido: created });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/recorridos/:id', async (req, res) => {
  try {
    const rec = await Recorrido.findByPk(req.params.id);
    if (!rec) return res.status(404).json({ error: 'Recorrido no encontrado.' });
    const { operarios, clienteIds, ...recData } = req.body;

    await withAudit({ ...req, actionDesc: `Actualización recorrido ${rec.nombre}` }, async (transaction) => {
      await rec.update(recData, { transaction });

      if (Array.isArray(operarios)) {
        await RecorridoOperario.destroy({ where: { recorrido_id: rec.id }, transaction });
        if (operarios.length > 0) {
          await RecorridoOperario.bulkCreate(
            operarios.map((op) => ({
              recorrido_id: rec.id,
              operario_id: typeof op === 'string' ? op : op.operario_id,
              es_titular: typeof op === 'object' ? Boolean(op.es_titular) : false,
            })),
            { transaction }
          );
        }
      }

      if (Array.isArray(clienteIds)) {
        await RecorridoCliente.destroy({ where: { recorrido_id: rec.id }, transaction });
        if (clienteIds.length > 0) {
          await RecorridoCliente.bulkCreate(
            clienteIds.map((cid, idx) => ({
              recorrido_id: rec.id,
              cliente_id: cid,
              orden: idx + 1,
            })),
            { transaction }
          );
        }
      }
    });

    return res.json({ message: 'Recorrido actualizado correctamente.' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/gestion/recorridos/:id/optimizar
 * Optimiza el orden de paradas del recorrido usando Nearest Neighbor + 2-opt.
 */
router.post('/recorridos/:id/optimizar', async (req, res) => {
  try {
    const rec = await Recorrido.findByPk(req.params.id, {
      include: [
        { model: PuntoDespacho, as: 'puntoDespacho' },
        {
          model: RecorridoCliente,
          as: 'paradas',
          include: [{ model: Cliente, as: 'cliente' }],
        },
      ],
      order: [[{ model: RecorridoCliente, as: 'paradas' }, 'orden', 'ASC']],
    });
    if (!rec) return res.status(404).json({ error: 'Recorrido no encontrado.' });

    const stops = (rec.paradas || [])
      .filter((p) => p.cliente?.lat != null && p.cliente?.lng != null)
      .map((p) => ({
        id: p.id,
        cliente_id: p.cliente_id,
        nombre: p.cliente.nombre_completo,
        lat: Number(p.cliente.lat),
        lng: Number(p.cliente.lng),
      }));

    const origin = rec.puntoDespacho
      ? { lat: Number(rec.puntoDespacho.lat), lng: Number(rec.puntoDespacho.lng) }
      : null;

    const result = optimizeStops(origin, stops);

    await withAudit(
      { ...req, actionDesc: `Optimización geográfica de recorrido ${rec.nombre} (${result.originalKm}km -> ${result.optimizedKm}km)` },
      async (transaction) => {
        for (let i = 0; i < result.orderedStops.length; i++) {
          await RecorridoCliente.update(
            { orden: i + 1 },
            { where: { id: result.orderedStops[i].id }, transaction }
          );
        }
      }
    );

    return res.json({
      message: `Recorrido optimizado: ${result.originalKm} km → ${result.optimizedKm} km (ahorro ${result.savedKm} km / ${result.savedPct}%).`,
      ...result,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =============================================================================
// AGENDA DE REPARTO
// =============================================================================
router.get('/agenda', async (req, res) => {
  const where = {};
  if (req.query.fecha) {
    where.fecha = req.query.fecha;
  }
  const agendas = await AgendaReparto.findAll({
    where,
    include: [
      { model: Recorrido, as: 'recorrido', attributes: ['id', 'nombre', 'zona', 'color_hex'] },
      { model: Usuario, as: 'operario', attributes: ['id', 'nombre_completo', 'email', 'vehiculo_info'] },
      { model: PuntoDespacho, as: 'puntoDespacho', attributes: ['id', 'nombre'] },
      {
        model: Entrega,
        as: 'entregas',
        include: [{ model: Cliente, as: 'cliente', attributes: ['id', 'codigo_cliente', 'nombre_completo', 'direccion', 'lat', 'lng'] }],
      },
    ],
    order: [
      ['fecha', 'DESC'],
      [{ model: Entrega, as: 'entregas' }, 'orden', 'ASC'],
    ],
  });
  return res.json({ agendas });
});

router.post('/agenda/generar', async (req, res) => {
  try {
    const { fecha, recorrido_id, operario_id, hora_inicio, hora_fin, observaciones } = req.body;
    if (!fecha || !recorrido_id) {
      return res.status(400).json({ error: 'Debe indicar fecha y recorrido.' });
    }

    const recorrido = await Recorrido.findByPk(recorrido_id, {
      include: [
        { model: RecorridoCliente, as: 'paradas', include: [{ model: Cliente, as: 'cliente', include: [{ model: PlanPromocion, as: 'plan', include: [{ model: Producto, as: 'producto' }] }] }] },
      ],
    });
    if (!recorrido) return res.status(404).json({ error: 'Recorrido no encontrado.' });

    const createdAgenda = await withAudit(
      { ...req, actionDesc: `Generación de agenda ${fecha} para recorrido ${recorrido.nombre}` },
      async (transaction) => {
        const agenda = await AgendaReparto.create(
          {
            fecha,
            recorrido_id: recorrido.id,
            operario_id: operario_id || null,
            punto_despacho_id: recorrido.punto_despacho_id || null,
            estado: 'programada',
            hora_inicio: hora_inicio || '08:00',
            hora_fin: hora_fin || '13:30',
            observaciones: observaciones || null,
          },
          { transaction }
        );

        const paradasOrdenadas = [...(recorrido.paradas || [])].sort((a, b) => a.orden - b.orden);
        for (const p of paradasOrdenadas) {
          const prod = p.cliente?.plan?.producto;
          const precio = prod ? Number(prod.precio_unitario || 4500) : 4500;
          await Entrega.create(
            {
              agenda_id: agenda.id,
              cliente_id: p.cliente_id,
              operario_id: operario_id || null,
              orden: p.orden,
              estado: 'pendiente',
              detalle_items: prod ? [{ producto_id: prod.id, nombre: prod.nombre, cantidad: 1, precio_unitario: precio }] : [],
              monto_total: precio,
              monto_cobrado: 0,
              anotaciones: p.notas_parada || null,
            },
            { transaction }
          );
        }
        return agenda;
      }
    );

    return res.status(201).json({ agenda: createdAgenda });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/agenda/:id', async (req, res) => {
  try {
    const agenda = await AgendaReparto.findByPk(req.params.id);
    if (!agenda) return res.status(404).json({ error: 'Agenda no encontrada.' });

    await withAudit({ ...req, actionDesc: `Actualización agenda ${agenda.fecha}` }, async (transaction) => {
      await agenda.update(req.body, { transaction });
      if (req.body.operario_id) {
        await Entrega.update(
          { operario_id: req.body.operario_id },
          { where: { agenda_id: agenda.id, estado: 'pendiente' }, transaction }
        );
      }
    });
    return res.json({ agenda });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/gestion/agenda/:id/optimizar
 * Reordena las entregas pendientes de una agenda según cercanía geográfica.
 */
router.post('/agenda/:id/optimizar', async (req, res) => {
  try {
    const agenda = await AgendaReparto.findByPk(req.params.id, {
      include: [
        { model: PuntoDespacho, as: 'puntoDespacho' },
        { model: Entrega, as: 'entregas', include: [{ model: Cliente, as: 'cliente' }] },
      ],
      order: [[{ model: Entrega, as: 'entregas' }, 'orden', 'ASC']],
    });
    if (!agenda) return res.status(404).json({ error: 'Agenda no encontrada.' });

    const completadas = (agenda.entregas || []).filter((e) => e.estado === 'entregado');
    const pendientes = (agenda.entregas || [])
      .filter((e) => e.estado !== 'entregado' && e.cliente?.lat != null && e.cliente?.lng != null)
      .map((e) => ({
        id: e.id,
        lat: Number(e.cliente.lat),
        lng: Number(e.cliente.lng),
      }));

    const origin = agenda.puntoDespacho
      ? { lat: Number(agenda.puntoDespacho.lat), lng: Number(agenda.puntoDespacho.lng) }
      : null;

    const result = optimizeStops(origin, pendientes);
    const offset = completadas.length;

    await withAudit(
      { ...req, actionDesc: `Optimización de paradas en agenda ${agenda.fecha}` },
      async (transaction) => {
        for (let i = 0; i < result.orderedStops.length; i++) {
          await Entrega.update(
            { orden: offset + i + 1 },
            { where: { id: result.orderedStops[i].id }, transaction }
          );
        }
      }
    );

    return res.json({
      message: `Paradas pendientes optimizadas (${result.originalKm} km → ${result.optimizedKm} km).`,
      ...result,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/gestion/entregas/:id/reprogramar
 * Marca una entrega como reprogramada y genera la nueva parada en la fecha indicada.
 */
router.post('/entregas/:id/reprogramar', async (req, res) => {
  try {
    const { nueva_fecha, observaciones } = req.body;
    if (!nueva_fecha) {
      return res.status(400).json({ error: 'Debe indicar la nueva fecha de entrega.' });
    }

    const entrega = await Entrega.findByPk(req.params.id, {
      include: [
        { model: AgendaReparto, as: 'agenda' },
        { model: Cliente, as: 'cliente' },
      ],
    });
    if (!entrega) return res.status(404).json({ error: 'Entrega no encontrada.' });

    const nuevaEntrega = await withAudit(
      { ...req, actionDesc: `Reprogramación de entrega de ${entrega.cliente?.nombre_completo} para ${nueva_fecha}` },
      async (transaction) => {
        await entrega.update(
          {
            estado: 'reprogramado',
            anotaciones: observaciones
              ? `${entrega.anotaciones ? entrega.anotaciones + ' | ' : ''}Reprogramado a ${nueva_fecha}: ${observaciones}`
              : `${entrega.anotaciones ? entrega.anotaciones + ' | ' : ''}Reprogramado a ${nueva_fecha}`,
          },
          { transaction }
        );

        let targetAgenda = await AgendaReparto.findOne({
          where: { fecha: nueva_fecha, recorrido_id: entrega.agenda.recorrido_id },
          transaction,
        });

        if (!targetAgenda) {
          targetAgenda = await AgendaReparto.create(
            {
              fecha: nueva_fecha,
              recorrido_id: entrega.agenda.recorrido_id,
              operario_id: entrega.agenda.operario_id || entrega.operario_id || null,
              punto_despacho_id: entrega.agenda.punto_despacho_id || null,
              estado: 'programada',
              hora_inicio: entrega.agenda.hora_inicio || '08:00',
              hora_fin: entrega.agenda.hora_fin || '13:30',
              observaciones: 'Agenda creada automáticamente por reprogramación',
            },
            { transaction }
          );
        }

        const countTarget = await Entrega.count({ where: { agenda_id: targetAgenda.id }, transaction });
        return Entrega.create(
          {
            agenda_id: targetAgenda.id,
            cliente_id: entrega.cliente_id,
            operario_id: targetAgenda.operario_id || entrega.operario_id || null,
            orden: countTarget + 1,
            estado: 'pendiente',
            detalle_items: entrega.detalle_items || [],
            monto_total: entrega.monto_total || 0,
            monto_cobrado: 0,
            anotaciones: observaciones || `Reprogramado desde ${entrega.agenda.fecha}`,
          },
          { transaction }
        );
      }
    );

    return res.status(201).json({ message: `Entrega reprogramada para ${nueva_fecha}.`, entrega: nuevaEntrega });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =============================================================================
// AUDITORÍA DEL SISTEMA (TRIGGERS POSTGRESQL)
// =============================================================================
router.get('/auditoria', async (req, res) => {
  const { tabla, operacion, limit = 100 } = req.query;
  const where = {};
  if (tabla) where.tabla_afectada = tabla;
  if (operacion) where.operacion = operacion;

  const logs = await Auditoria.findAll({
    where,
    order: [['id', 'DESC']],
    limit: Math.min(Number(limit) || 100, 300),
  });
  return res.json({ logs });
});

module.exports = router;
