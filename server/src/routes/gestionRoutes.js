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
  ClienteAsignacion,
  Recorrido,
  RecorridoOperario,
  RecorridoCliente,
  AgendaSerie,
  AgendaReparto,
  Entrega,
  Auditoria,
} = require('../models');
const { requireAuth, requireRole, serializeSafeUser } = require('../middlewares/auth');
const { optimizeStops } = require('../services/routeOptimizer');
const { generateTempPassword, syncSupabasePassword } = require('../services/passwordService');
const { evaluateAssignment, serializeClienteWithAssignments } = require('../services/asignacionService');
const {
  generateRecurrenceDates,
  describeRecurrenceRule,
  computePeriodRange,
} = require('../services/recurrenceService');
const emailService = require('../services/emailService');
const pushService = require('../services/pushService');
const { normalizeUsername } = require('../utils/username');

const ASIGNACIONES_INCLUDE = {
  model: ClienteAsignacion,
  as: 'asignaciones',
  include: [
    {
      model: PlanPromocion,
      as: 'plan',
      attributes: [
        'id',
        'nombre',
        'tipo',
        'precio',
        'vigente_desde',
        'vigente_hasta',
        'cantidad_incluida',
        'producto_id',
        'activo',
      ],
      include: [
        {
          model: Producto,
          as: 'producto',
          attributes: ['id', 'nombre', 'sku', 'precio_unitario', 'unidad_medida', 'activo'],
        },
      ],
    },
    {
      model: Producto,
      as: 'producto',
      attributes: ['id', 'nombre', 'sku', 'precio_unitario', 'unidad_medida', 'activo'],
    },
    {
      model: Usuario,
      as: 'asignadoPor',
      attributes: ['id', 'nombre_completo', 'email'],
    },
  ],
};

function normalizeOptionalIsoDate(val, fieldName) {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  const trimmed = String(val).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new Error(`El campo ${fieldName} debe tener formato AAAA-MM-DD.`);
  }
  return trimmed;
}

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
      username,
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

    let normalizedUsername = null;
    try {
      normalizedUsername = normalizeUsername(username);
    } catch (uErr) {
      return res.status(400).json({ error: uErr.message });
    }
    if (normalizedUsername) {
      const usernameExists = await Usuario.findOne({ where: { username: normalizedUsername } });
      if (usernameExists) {
        return res.status(409).json({ error: 'Ya existe un usuario registrado con ese nombre de usuario.' });
      }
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
          username: normalizedUsername || null,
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
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'El email o nombre de usuario ingresado ya está en uso.' });
    }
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

    if (req.body.username !== undefined) {
      let normalizedUsername;
      try {
        normalizedUsername = normalizeUsername(req.body.username);
      } catch (uErr) {
        return res.status(400).json({ error: uErr.message });
      }
      if (normalizedUsername) {
        const usernameConflict = await Usuario.findOne({
          where: { username: normalizedUsername, id: { [Op.ne]: target.id } },
        });
        if (usernameConflict) {
          return res.status(409).json({ error: 'Ya existe otro usuario registrado con ese nombre de usuario.' });
        }
      }
      fields.username = normalizedUsername;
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
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'El email o nombre de usuario ingresado ya está en uso.' });
    }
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
      ASIGNACIONES_INCLUDE,
    ],
    order: [['codigo_cliente', 'ASC']],
  });
  return res.json({ clientes: clientes.map((c) => serializeClienteWithAssignments(c)) });
});

router.post('/clientes', async (req, res) => {
  try {
    const count = await Cliente.count();
    const codigo = req.body.codigo_cliente || `CLI-${String(count + 1).padStart(3, '0')}`;
    const qrToken = `qr-${crypto.randomUUID().slice(0, 12)}`;
    const created = await withAudit({ ...req, actionDesc: `Alta cliente ${req.body.nombre_completo}` }, async (transaction) => {
      const cli = await Cliente.create(
        {
          ...req.body,
          codigo_cliente: codigo,
          qr_token: qrToken,
          lat: Number(req.body.lat || -34.6037),
          lng: Number(req.body.lng || -58.3816),
        },
        { transaction }
      );
      if (cli.plan_id) {
        await ClienteAsignacion.create(
          {
            cliente_id: cli.id,
            tipo: 'plan',
            plan_id: cli.plan_id,
            cantidad: 1,
            asignado_at: new Date(),
            asignado_por_id: req.user.id,
            activo: true,
            notas: 'Asignación inicial al crear cliente',
          },
          { transaction }
        );
      }
      return cli;
    });
    return res.status(201).json({ cliente: created });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =============================================================================
// ASIGNACIONES DE PLANES Y PRODUCTOS POR CLIENTE (MULTIPLES / REPETIBLES)
// =============================================================================
router.get('/clientes/:id/asignaciones', async (req, res) => {
  try {
    const cliente = await Cliente.findByPk(req.params.id, {
      attributes: ['id', 'codigo_cliente', 'nombre_completo', 'plan_id'],
    });
    if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado.' });

    const rows = await ClienteAsignacion.findAll({
      where: { cliente_id: cliente.id },
      include: ASIGNACIONES_INCLUDE.include,
      order: [
        ['asignado_at', 'DESC'],
        ['created_at', 'DESC'],
      ],
    });
    return res.json({
      cliente,
      asignaciones: rows.map((a) => evaluateAssignment(a)),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/clientes/:id/asignaciones', async (req, res) => {
  try {
    const cliente = await Cliente.findByPk(req.params.id);
    if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado.' });

    const { tipo, plan_id, producto_id, cantidad = 1, activo = true, notas } = req.body;
    if (!['plan', 'producto'].includes(tipo)) {
      return res.status(400).json({ error: 'El tipo de asignación debe ser "plan" o "producto".' });
    }

    const numericQty = Math.max(1, parseInt(cantidad, 10) || 1);
    const pausadoHasta = normalizeOptionalIsoDate(req.body.pausado_hasta, 'pausado_hasta') ?? null;
    const fechaVenc = normalizeOptionalIsoDate(req.body.fecha_vencimiento, 'fecha_vencimiento') ?? null;

    let targetDesc = '';
    if (tipo === 'plan') {
      if (!plan_id) return res.status(400).json({ error: 'Debe seleccionar un plan o promoción.' });
      const plan = await PlanPromocion.findByPk(plan_id);
      if (!plan) return res.status(404).json({ error: 'Plan o promoción no encontrado.' });
      targetDesc = `plan "${plan.nombre}"`;
    } else {
      if (!producto_id) return res.status(400).json({ error: 'Debe seleccionar un producto.' });
      const prod = await Producto.findByPk(producto_id);
      if (!prod) return res.status(404).json({ error: 'Producto no encontrado.' });
      targetDesc = `producto "${prod.nombre}"`;
    }

    const created = await withAudit(
      {
        ...req,
        actionDesc: `Asignación de ${targetDesc} x${numericQty} a cliente ${cliente.nombre_completo}`,
      },
      async (transaction) => {
        return ClienteAsignacion.create(
          {
            cliente_id: cliente.id,
            tipo,
            plan_id: tipo === 'plan' ? plan_id : null,
            producto_id: tipo === 'producto' ? producto_id : null,
            cantidad: numericQty,
            asignado_at: new Date(),
            asignado_por_id: req.user.id,
            pausado_hasta: pausadoHasta,
            fecha_vencimiento: fechaVenc,
            activo: Boolean(activo),
            notas: notas ? String(notas).trim() : null,
          },
          { transaction }
        );
      }
    );

    const reloaded = await ClienteAsignacion.findByPk(created.id, {
      include: ASIGNACIONES_INCLUDE.include,
    });
    return res.status(201).json({ asignacion: evaluateAssignment(reloaded) });
  } catch (err) {
    return res.status(err.message?.includes('AAAA-MM-DD') ? 400 : 500).json({ error: err.message });
  }
});

router.put('/clientes/:id/asignaciones/:asigId', async (req, res) => {
  try {
    const asig = await ClienteAsignacion.findOne({
      where: { id: req.params.asigId, cliente_id: req.params.id },
    });
    if (!asig) return res.status(404).json({ error: 'Asignación no encontrada.' });

    const fields = {};
    if (req.body.cantidad !== undefined) {
      fields.cantidad = Math.max(1, parseInt(req.body.cantidad, 10) || 1);
    }
    if (req.body.pausado_hasta !== undefined) {
      fields.pausado_hasta = normalizeOptionalIsoDate(req.body.pausado_hasta, 'pausado_hasta');
    }
    if (req.body.fecha_vencimiento !== undefined) {
      fields.fecha_vencimiento = normalizeOptionalIsoDate(req.body.fecha_vencimiento, 'fecha_vencimiento');
    }
    if (req.body.activo !== undefined) {
      fields.activo = Boolean(req.body.activo);
    }
    if (req.body.notas !== undefined) {
      fields.notas = req.body.notas ? String(req.body.notas).trim() : null;
    }

    await withAudit(
      { ...req, actionDesc: `Actualización de asignación ${asig.id} para cliente ${req.params.id}` },
      async (transaction) => {
        await asig.update(fields, { transaction });
      }
    );

    const reloaded = await ClienteAsignacion.findByPk(asig.id, {
      include: ASIGNACIONES_INCLUDE.include,
    });
    return res.json({ asignacion: evaluateAssignment(reloaded) });
  } catch (err) {
    return res.status(err.message?.includes('AAAA-MM-DD') ? 400 : 500).json({ error: err.message });
  }
});

router.delete('/clientes/:id/asignaciones/:asigId', async (req, res) => {
  try {
    const asig = await ClienteAsignacion.findOne({
      where: { id: req.params.asigId, cliente_id: req.params.id },
    });
    if (!asig) return res.status(404).json({ error: 'Asignación no encontrada.' });

    await withAudit(
      { ...req, actionDesc: `Eliminación de asignación ${asig.id} del cliente ${req.params.id}` },
      async (transaction) => {
        await asig.destroy({ transaction });
      }
    );
    return res.json({ message: 'Asignación eliminada.' });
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
// AGENDA DE REPARTO (ÚNICA, CÍCLICA, CALENDARIO Y RESUMEN A OPERARIOS)
// =============================================================================
function buildEntregaPayloadForParada(parada, fecha) {
  const clienteAsigs = parada.cliente?.asignaciones || [];
  let detalleItems = [];
  let montoTotal = 0;
  let notaParada = parada.notas_parada || null;

  if (clienteAsigs.length > 0) {
    const activas = clienteAsigs.filter(
      (a) => evaluateAssignment(a, fecha).estado_efectivo === 'activo'
    );

    for (const asig of activas) {
      const cantAsig = Math.max(1, Number(asig.cantidad || 1));
      if (asig.tipo === 'plan' && asig.plan) {
        const plan = asig.plan;
        const prod = plan.producto;
        if (prod) {
          const qty = cantAsig * Math.max(1, Number(plan.cantidad_incluida || 1));
          const unitPrice = Number(prod.precio_unitario || 0);
          detalleItems.push({
            producto_id: prod.id,
            nombre: `${prod.nombre} (${plan.nombre})`,
            cantidad: qty,
            precio_unitario: unitPrice,
            origen: 'plan',
            asignacion_id: asig.id,
          });
        } else {
          detalleItems.push({
            producto_id: null,
            nombre: plan.nombre,
            cantidad: cantAsig,
            precio_unitario: Number(plan.precio || 0),
            origen: 'plan',
            asignacion_id: asig.id,
          });
        }
      } else if (asig.tipo === 'producto' && asig.producto) {
        const prod = asig.producto;
        detalleItems.push({
          producto_id: prod.id,
          nombre: prod.nombre,
          cantidad: cantAsig,
          precio_unitario: Number(prod.precio_unitario || 0),
          origen: 'producto',
          asignacion_id: asig.id,
        });
      }
    }

    montoTotal =
      Math.round(
        detalleItems.reduce((acc, it) => acc + Number(it.cantidad) * Number(it.precio_unitario), 0) * 100
      ) / 100;

    if (detalleItems.length === 0 && !notaParada) {
      notaParada = 'Sin planes ni productos activos para la fecha (pausados o vencidos)';
    }
  } else {
    const prod = parada.cliente?.plan?.producto;
    const precio = prod ? Number(prod.precio_unitario || 4500) : 4500;
    detalleItems = prod
      ? [{ producto_id: prod.id, nombre: prod.nombre, cantidad: 1, precio_unitario: precio }]
      : [];
    montoTotal = precio;
  }

  return { detalleItems, montoTotal, notaParada };
}

async function buildOperariosResumen({ operario_id, periodo = 'semanal', fecha_ref, mes } = {}) {
  const { periodo: normalizedPeriodo, desde, hasta, label } = computePeriodRange({
    periodo,
    fecha_ref,
    mes,
  });

  const userWhere = { rol: 'operario', habilitado: true };
  if (operario_id && operario_id !== 'todos') {
    userWhere.id = operario_id;
  }

  const operarios = await Usuario.findAll({
    where: userWhere,
    attributes: ['id', 'nombre_completo', 'email', 'telefono', 'vehiculo_info'],
    order: [['nombre_completo', 'ASC']],
  });

  const agendas = await AgendaReparto.findAll({
    where: {
      fecha: { [Op.between]: [desde, hasta] },
      estado: { [Op.ne]: 'cancelada' },
      ...(operario_id && operario_id !== 'todos'
        ? { operario_id }
        : { operario_id: { [Op.ne]: null } }),
    },
    include: [
      { model: Recorrido, as: 'recorrido', attributes: ['id', 'nombre', 'zona', 'color_hex'] },
      { model: PuntoDespacho, as: 'puntoDespacho', attributes: ['id', 'nombre'] },
      {
        model: Entrega,
        as: 'entregas',
        include: [{ model: Cliente, as: 'cliente', attributes: ['id', 'nombre_completo', 'direccion'] }],
      },
    ],
    order: [
      ['fecha', 'ASC'],
      ['hora_inicio', 'ASC'],
      [{ model: Entrega, as: 'entregas' }, 'orden', 'ASC'],
    ],
  });

  const agendasPorOperario = new Map();
  for (const ag of agendas) {
    if (!ag.operario_id) continue;
    if (!agendasPorOperario.has(ag.operario_id)) {
      agendasPorOperario.set(ag.operario_id, []);
    }
    agendasPorOperario.get(ag.operario_id).push(ag.toJSON());
  }

  const resumenes = operarios.map((op) => {
    const lista = agendasPorOperario.get(op.id) || [];
    const totalSalidas = lista.length;
    const totalParadas = lista.reduce((acc, a) => acc + (a.entregas?.length || 0), 0);
    const lineas = lista.map(
      (a) =>
        `• ${a.fecha} (${a.hora_inicio || '08:00'}-${a.hora_fin || '13:30'}): ${a.recorrido?.nombre || 'Recorrido'} [${a.entregas?.length || 0} paradas]`
    );
    const textoWhatsapp = [
      `Hola ${op.nombre_completo}, tu resumen ${normalizedPeriodo === 'mensual' ? 'mensual' : 'semanal'} de reparto (${desde} al ${hasta}):`,
      `Salidas: ${totalSalidas} · Paradas totales: ${totalParadas}`,
      ...lineas,
    ].join('\n');

    return {
      operario: op.toJSON(),
      total_salidas: totalSalidas,
      total_paradas: totalParadas,
      agendas: lista,
      texto_whatsapp: textoWhatsapp,
    };
  });

  return { periodo: normalizedPeriodo, desde, hasta, label, resumenes };
}

router.get('/agenda', async (req, res) => {
  const where = {};
  if (req.query.fecha) {
    where.fecha = req.query.fecha;
  } else if (req.query.desde || req.query.hasta) {
    where.fecha = {};
    if (req.query.desde) where.fecha[Op.gte] = req.query.desde;
    if (req.query.hasta) where.fecha[Op.lte] = req.query.hasta;
  }
  if (req.query.operario_id) {
    where.operario_id = req.query.operario_id;
  }
  if (req.query.recorrido_id) {
    where.recorrido_id = req.query.recorrido_id;
  }

  const useAscOrder = Boolean(req.query.desde || req.query.hasta);
  const agendas = await AgendaReparto.findAll({
    where,
    include: [
      { model: Recorrido, as: 'recorrido', attributes: ['id', 'nombre', 'zona', 'color_hex'] },
      { model: Usuario, as: 'operario', attributes: ['id', 'nombre_completo', 'email', 'vehiculo_info'] },
      { model: PuntoDespacho, as: 'puntoDespacho', attributes: ['id', 'nombre'] },
      {
        model: AgendaSerie,
        as: 'serie',
        attributes: ['id', 'periodicidad', 'intervalo', 'descripcion_regla', 'fin_tipo', 'fecha_fin', 'activa'],
      },
      {
        model: Entrega,
        as: 'entregas',
        include: [{ model: Cliente, as: 'cliente', attributes: ['id', 'codigo_cliente', 'nombre_completo', 'direccion', 'lat', 'lng'] }],
      },
    ],
    order: [
      ['fecha', useAscOrder ? 'ASC' : 'DESC'],
      [{ model: Entrega, as: 'entregas' }, 'orden', 'ASC'],
    ],
  });
  return res.json({ agendas });
});

router.get('/agenda/resumen-operario', async (req, res) => {
  try {
    const data = await buildOperariosResumen({
      operario_id: req.query.operario_id,
      periodo: req.query.periodo || 'semanal',
      fecha_ref: req.query.fecha_ref,
      mes: req.query.mes,
    });
    return res.json(data);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/agenda/resumen-operario/enviar', async (req, res) => {
  try {
    const {
      operario_id = 'todos',
      periodo = 'semanal',
      fecha_ref,
      mes,
      enviar_email = true,
      enviar_push = true,
    } = req.body;

    const data = await buildOperariosResumen({ operario_id, periodo, fecha_ref, mes });
    const targets =
      operario_id && operario_id !== 'todos'
        ? data.resumenes
        : data.resumenes.filter((r) => r.total_salidas > 0);

    if (targets.length === 0) {
      return res.json({
        ok: true,
        ...data,
        enviados: 0,
        resultados: [],
        message: `No hay salidas asignadas a operarios para el período ${data.label}.`,
      });
    }

    const resultados = [];
    for (const item of targets) {
      let emailResult = null;
      let pushResult = null;

      if (enviar_email && item.operario.email) {
        try {
          emailResult = await emailService.sendResumenOperario({
            operario: item.operario,
            periodo: data.periodo,
            desde: data.desde,
            hasta: data.hasta,
            labelPeriodo: data.label,
            agendas: item.agendas,
          });
        } catch (mailErr) {
          emailResult = { ok: false, error: mailErr.message };
        }
      }

      if (enviar_push) {
        pushResult = await pushService.sendPushToUser(item.operario.id, {
          title: `Resumen ${data.periodo === 'mensual' ? 'mensual' : 'semanal'} de reparto`,
          body: `${item.total_salidas} salidas y ${item.total_paradas} paradas (${data.desde} al ${data.hasta}).`,
          url: '/operario',
          tag: `resumen-${data.periodo}`,
        });
      }

      resultados.push({
        operario_id: item.operario.id,
        nombre_completo: item.operario.nombre_completo,
        total_salidas: item.total_salidas,
        total_paradas: item.total_paradas,
        email: emailResult,
        push: pushResult,
      });
    }

    await withAudit(
      {
        ...req,
        actionDesc: `Envío de resumen ${data.periodo} (${data.desde} a ${data.hasta}) a ${resultados.length} operario(s)`,
      },
      async () => {}
    );

    return res.json({
      ok: true,
      ...data,
      enviados: resultados.length,
      resultados,
      message: `Resumen ${data.periodo} enviado a ${resultados.length} operario(s) (${data.desde} al ${data.hasta}).`,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/agenda/generar', async (req, res) => {
  try {
    const {
      fecha,
      recorrido_id,
      operario_id,
      hora_inicio,
      hora_fin,
      observaciones,
      es_ciclica = false,
      periodicidad = 'semanal',
      intervalo = 1,
      dias_semana = [],
      modo_mensual = 'dia_mes',
      dia_mes,
      ordinal_semana,
      dia_semana_mensual,
      mes_anual,
      fin_tipo = 'nunca',
      fecha_fin,
      max_ocurrencias,
    } = req.body;

    if (!fecha || !recorrido_id) {
      return res.status(400).json({ error: 'Debe indicar fecha y recorrido.' });
    }

    const ruleConfig = {
      es_ciclica: Boolean(es_ciclica),
      fecha_inicio: fecha,
      periodicidad,
      intervalo: Math.max(1, parseInt(intervalo, 10) || 1),
      dias_semana: Array.isArray(dias_semana) ? dias_semana : [],
      modo_mensual,
      dia_mes: dia_mes ? Number(dia_mes) : null,
      ordinal_semana: ordinal_semana !== undefined && ordinal_semana !== '' ? Number(ordinal_semana) : null,
      dia_semana_mensual:
        dia_semana_mensual !== undefined && dia_semana_mensual !== '' ? Number(dia_semana_mensual) : null,
      mes_anual: mes_anual ? Number(mes_anual) : null,
      fin_tipo,
      fecha_fin: fecha_fin || null,
      max_ocurrencias: max_ocurrencias ? Number(max_ocurrencias) : null,
    };

    const fechas = generateRecurrenceDates(ruleConfig);
    if (fechas.length === 0) {
      return res.status(400).json({ error: 'No se generaron fechas válidas con la regla seleccionada.' });
    }

    const recorrido = await Recorrido.findByPk(recorrido_id, {
      include: [
        {
          model: RecorridoCliente,
          as: 'paradas',
          include: [
            {
              model: Cliente,
              as: 'cliente',
              include: [
                { model: PlanPromocion, as: 'plan', include: [{ model: Producto, as: 'producto' }] },
                ASIGNACIONES_INCLUDE,
              ],
            },
          ],
        },
      ],
    });
    if (!recorrido) return res.status(404).json({ error: 'Recorrido no encontrado.' });

    const paradasOrdenadas = [...(recorrido.paradas || [])].sort((a, b) => a.orden - b.orden);
    const descRegla = describeRecurrenceRule(ruleConfig);

    const outcome = await withAudit(
      {
        ...req,
        actionDesc: ruleConfig.es_ciclica
          ? `Programación cíclica (${descRegla}) para recorrido ${recorrido.nombre}`
          : `Generación de agenda ${fecha} para recorrido ${recorrido.nombre}`,
      },
      async (transaction) => {
        let serie = null;
        if (ruleConfig.es_ciclica) {
          serie = await AgendaSerie.create(
            {
              recorrido_id: recorrido.id,
              operario_id: operario_id || null,
              punto_despacho_id: recorrido.punto_despacho_id || null,
              fecha_inicio: fecha,
              hora_inicio: hora_inicio || '08:00',
              hora_fin: hora_fin || '13:30',
              periodicidad: ruleConfig.periodicidad,
              intervalo: ruleConfig.intervalo,
              dias_semana: ruleConfig.dias_semana,
              modo_mensual: ruleConfig.modo_mensual,
              dia_mes: ruleConfig.dia_mes,
              ordinal_semana: ruleConfig.ordinal_semana,
              dia_semana_mensual: ruleConfig.dia_semana_mensual,
              mes_anual: ruleConfig.mes_anual,
              fin_tipo: ruleConfig.fin_tipo,
              fecha_fin: ruleConfig.fecha_fin,
              max_ocurrencias: ruleConfig.max_ocurrencias,
              descripcion_regla: descRegla,
              observaciones: observaciones || null,
              activa: true,
              creado_por_id: req.user.id,
            },
            { transaction }
          );
        }

        const creadas = [];
        let omitidas = 0;

        for (const fechaItem of fechas) {
          if (ruleConfig.es_ciclica) {
            const existente = await AgendaReparto.findOne({
              where: {
                fecha: fechaItem,
                recorrido_id: recorrido.id,
                estado: { [Op.ne]: 'cancelada' },
              },
              transaction,
            });
            if (existente) {
              omitidas++;
              continue;
            }
          }

          const agenda = await AgendaReparto.create(
            {
              serie_id: serie ? serie.id : null,
              fecha: fechaItem,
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

          for (const p of paradasOrdenadas) {
            const { detalleItems, montoTotal, notaParada } = buildEntregaPayloadForParada(p, fechaItem);
            await Entrega.create(
              {
                agenda_id: agenda.id,
                cliente_id: p.cliente_id,
                operario_id: operario_id || null,
                orden: p.orden,
                estado: 'pendiente',
                detalle_items: detalleItems,
                monto_total: montoTotal,
                monto_cobrado: 0,
                anotaciones: notaParada,
              },
              { transaction }
            );
          }

          creadas.push(agenda);
        }

        return { serie, creadas, omitidas };
      }
    );

    const message = ruleConfig.es_ciclica
      ? `Agenda cíclica programada (${descRegla}): ${outcome.creadas.length} salida(s) creada(s)${
          outcome.omitidas > 0 ? `, ${outcome.omitidas} ya existente(s)` : ''
        }.`
      : `Salida única programada para el ${fecha}.`;

    return res.status(201).json({
      agenda: outcome.creadas[0] || null,
      agendas: outcome.creadas,
      serie: outcome.serie,
      total_creadas: outcome.creadas.length,
      total_omitidas: outcome.omitidas,
      message,
    });
  } catch (err) {
    return res.status(err.message?.includes('AAAA-MM-DD') || err.message?.includes('anterior') ? 400 : 500).json({
      error: err.message,
    });
  }
});

router.delete('/agenda/series/:id', async (req, res) => {
  try {
    const serie = await AgendaSerie.findByPk(req.params.id);
    if (!serie) return res.status(404).json({ error: 'Serie cíclica no encontrada.' });

    const todayStr = new Date().toISOString().slice(0, 10);
    const removed = await withAudit(
      { ...req, actionDesc: `Cancelación de serie cíclica ${serie.id}` },
      async (transaction) => {
        await serie.update({ activa: false }, { transaction });
        return AgendaReparto.destroy({
          where: {
            serie_id: serie.id,
            estado: 'programada',
            fecha: { [Op.gte]: todayStr },
          },
          transaction,
        });
      }
    );

    return res.json({
      message: `Serie cíclica cancelada (${removed} salida(s) futura(s) programada(s) eliminada(s)).`,
      removed,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/agenda/:id', async (req, res) => {
  try {
    const agenda = await AgendaReparto.findByPk(req.params.id);
    if (!agenda) return res.status(404).json({ error: 'Agenda no encontrada.' });

    await withAudit({ ...req, actionDesc: `Eliminación de agenda ${agenda.fecha}` }, async (transaction) => {
      await agenda.destroy({ transaction });
    });

    return res.json({ message: `Agenda del ${agenda.fecha} eliminada.` });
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
