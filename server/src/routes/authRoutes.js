const express = require('express');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { withAudit } = require('../config/sequelize');
const { deriveUsernameFromEmail } = require('../utils/username');
const { supabasePublic, supabaseAdmin } = require('../config/supabase');
const { Usuario, ConfiguracionEmpresa } = require('../models');
const {
  setSessionCookie,
  clearSessionCookie,
  decodeSessionToken,
  serializeSafeUser,
  getSysadminEmailSet,
  requireAuth,
  isBypassAllowed,
} = require('../middlewares/auth');
const { syncSupabasePassword } = require('../services/passwordService');

const router = express.Router();

const DEV_BYPASS_PROFILES = [
  { key: 'sysadmin', label: 'SysAdmin (Acceso total)', rol: 'sysadmin', nombre: 'Gabriel SysAdmin' },
  { key: 'administrador', label: 'Administrador de Gestión', rol: 'administrador', nombre: 'Lucía Fernández (Admin)' },
  { key: 'operario1', label: 'Operario 1 (Carlos Méndez)', rol: 'operario', email: 'operario1@entregas.local', nombre: 'Carlos Méndez' },
  { key: 'operario2', label: 'Operario 2 (Martín Quiroga)', rol: 'operario', email: 'operario2@entregas.local', nombre: 'Martín Quiroga' },
];

/**
 * GET /api/auth/bypass-config
 * Indica al cliente si el modo de acceso rápido de pruebas está habilitado
 * (solo en desarrollo, jamás en producción y sin exponer contraseñas ni credenciales).
 */
router.get('/bypass-config', (req, res) => {
  if (!isBypassAllowed()) {
    return res.json({ enabled: false, profiles: [] });
  }
  return res.json({
    enabled: true,
    profiles: DEV_BYPASS_PROFILES.map(({ key, label, rol, nombre }) => ({
      key,
      label,
      rol,
      nombre,
    })),
  });
});

/**
 * POST /api/auth/dev-bypass
 * Inicia sesión con un perfil de prueba exclusivamente en desarrollo cuando AUTH_BYPASS_ENABLED=true.
 */
router.post('/dev-bypass', async (req, res) => {
  try {
    if (!isBypassAllowed()) {
      return res.status(403).json({ error: 'El bypass de pruebas está deshabilitado en este entorno.' });
    }

    const { profileKey, remember } = req.body;
    const rememberSession = Boolean(remember);
    const profile = DEV_BYPASS_PROFILES.find((p) => p.key === profileKey);
    if (!profile) {
      return res.status(400).json({ error: 'Perfil de prueba inválido.' });
    }

    let user = null;
    if (profile.email) {
      user = await Usuario.findOne({ where: { email: profile.email } });
    } else {
      user = await Usuario.findOne({ where: { rol: profile.rol, habilitado: true }, order: [['created_at', 'ASC']] });
    }

    if (!user) {
      return res.status(404).json({ error: 'No se encontró el usuario semilla para ese perfil.' });
    }

    await withAudit(
      {
        userId: user.id,
        email: user.email,
        rol: user.rol,
        ip: req.ip,
        actionDesc: `Inicio de sesión mediante bypass de desarrollo (${profile.key})`,
      },
      async (transaction) => {
        await user.update(
          {
            conectado: true,
            ultima_conexion_at: new Date(),
          },
          { transaction }
        );
      }
    );

    const safeUser = serializeSafeUser(user);
    setSessionCookie(res, safeUser.id, { remember: rememberSession });
    return res.json({ user: safeUser, message: `Sesión de prueba iniciada como ${safeUser.nombre_completo}.` });
  } catch (err) {
    console.error('[POST /api/auth/dev-bypass Error]:', err);
    return res.status(500).json({ error: 'Error al iniciar sesión de prueba.' });
  }
});

/**
 * POST /api/auth/login
 * Login con email o nombre de usuario y contraseña (compatible con hash local y Supabase Auth).
 */
router.post('/login', async (req, res) => {
  try {
    const { identifier, email, password, remember } = req.body;
    const rememberSession = Boolean(remember);
    const rawLogin = String(identifier || email || '').trim().toLowerCase();
    if (!rawLogin || !password) {
      return res.status(400).json({ error: 'Debe ingresar usuario o correo electrónico y contraseña.' });
    }

    let dbUser = await Usuario.findOne({
      where: {
        [Op.or]: [{ email: rawLogin }, { username: rawLogin }],
      },
    });

    const emailForSupabase = dbUser
      ? dbUser.email.toLowerCase()
      : rawLogin.includes('@')
        ? rawLogin
        : null;

    let authenticatedViaSupabase = false;
    let supabaseUid = dbUser?.supabase_uid || null;

    if (supabasePublic && emailForSupabase) {
      try {
        const { data, error } = await supabasePublic.auth.signInWithPassword({
          email: emailForSupabase,
          password: String(password),
        });
        if (!error && data?.user) {
          authenticatedViaSupabase = true;
          supabaseUid = data.user.id;
        }
      } catch (e) {
        // Fallback a hash local
      }
    }

    if (!authenticatedViaSupabase) {
      if (!dbUser || !dbUser.password_hash) {
        return res.status(401).json({ error: 'Credenciales inválidas. Verifique su usuario/correo y contraseña.' });
      }
      const isValid = await bcrypt.compare(String(password), dbUser.password_hash);
      if (!isValid) {
        return res.status(401).json({ error: 'Credenciales inválidas. Verifique su usuario/correo y contraseña.' });
      }
    }

    const sysadminEmails = getSysadminEmailSet();
    const resolvedEmail = (dbUser?.email || emailForSupabase || rawLogin).toLowerCase();
    if (!dbUser && authenticatedViaSupabase && emailForSupabase) {
      const assignedRol = sysadminEmails.has(resolvedEmail) ? 'sysadmin' : 'pendiente_aprobacion';
      const baseUsername = deriveUsernameFromEmail(resolvedEmail);
      const usernameOccupied = baseUsername
        ? await Usuario.findOne({ where: { username: baseUsername } })
        : null;

      dbUser = await withAudit(
        {
          email: resolvedEmail,
          rol: assignedRol,
          ip: req.ip,
          actionDesc: 'Alta automática tras login en Supabase Auth',
        },
        async (transaction) => {
          return Usuario.create(
            {
              email: resolvedEmail,
              username: !usernameOccupied ? baseUsername : null,
              supabase_uid: supabaseUid,
              nombre_completo: resolvedEmail.split('@')[0],
              proveedor_auth: 'email',
              rol: assignedRol,
              habilitado: true,
              conectado: true,
              ultima_conexion_at: new Date(),
            },
            { transaction }
          );
        }
      );
    }

    if (!dbUser.habilitado) {
      return res.status(403).json({
        error: 'Su usuario se encuentra deshabilitado. Contacte al Administrador del sistema.',
      });
    }

    const loginMethodLabel = rawLogin.includes('@') ? 'Email' : 'Usuario';
    await withAudit(
      {
        userId: dbUser.id,
        email: dbUser.email,
        rol: dbUser.rol,
        ip: req.ip,
        actionDesc: `Inicio de sesión exitoso (${loginMethodLabel}/Contraseña${rememberSession ? ' · Dispositivo recordado' : ''})`,
      },
      async (transaction) => {
        await dbUser.update(
          {
            conectado: true,
            ultima_conexion_at: new Date(),
            supabase_uid: dbUser.supabase_uid || supabaseUid,
            rol: sysadminEmails.has(resolvedEmail) ? 'sysadmin' : dbUser.rol,
          },
          { transaction }
        );
      }
    );

    const safeUser = serializeSafeUser(dbUser);
    setSessionCookie(res, safeUser.id, { remember: rememberSession });
    return res.json({ user: safeUser, remember: rememberSession, message: 'Sesión iniciada correctamente.' });
  } catch (err) {
    console.error('[POST /api/auth/login Error]:', err);
    return res.status(500).json({ error: 'Error interno al procesar el inicio de sesión.' });
  }
});

/**
 * POST /api/auth/registro
 * Auto-registro de cuenta nueva (queda en estado pendiente_aprobacion salvo email sysadmin).
 */
router.post('/registro', async (req, res) => {
  try {
    const { email, password, nombre_completo, telefono } = req.body;
    if (!email || !password || !nombre_completo) {
      return res.status(400).json({ error: 'Complete nombre, correo y contraseña.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const exists = await Usuario.findOne({ where: { email: normalizedEmail } });
    if (exists) {
      return res.status(409).json({ error: 'Ya existe una cuenta registrada con ese correo.' });
    }

    const hash = await bcrypt.hash(String(password), 10);
    const sysadminEmails = getSysadminEmailSet();
    const rolInicial = sysadminEmails.has(normalizedEmail) ? 'sysadmin' : 'pendiente_aprobacion';

    const created = await withAudit(
      {
        email: normalizedEmail,
        rol: rolInicial,
        ip: req.ip,
        actionDesc: 'Registro de nuevo usuario desde formulario público',
      },
      async (transaction) => {
        return Usuario.create(
          {
            email: normalizedEmail,
            password_hash: hash,
            nombre_completo: String(nombre_completo).trim(),
            telefono: telefono ? String(telefono).trim() : null,
            proveedor_auth: 'email',
            rol: rolInicial,
            habilitado: true,
            conectado: false,
          },
          { transaction }
        );
      }
    );

    return res.status(201).json({
      message:
        rolInicial === 'sysadmin'
          ? 'Cuenta SysAdmin creada correctamente. Ya puede iniciar sesión.'
          : 'Solicitud de registro enviada. Un Administrador deberá habilitar su rol para ingresar.',
      user: serializeSafeUser(created),
    });
  } catch (err) {
    console.error('[POST /api/auth/registro Error]:', err);
    return res.status(500).json({ error: 'Error al registrar usuario.' });
  }
});

/**
 * GET /api/auth/google
 * Inicia Google OAuth vía Supabase Auth desde el servidor.
 */
router.get('/google', async (req, res) => {
  try {
    if (!supabasePublic) {
      return res.status(503).json({
        error: 'Google OAuth requiere configurar SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY en server/.env.',
      });
    }


    const clientUrl = (
      process.env.CLIENT_URL ||
      process.env.PUBLIC_SITE_URL ||
      process.env.URL ||
      'http://localhost:5173'
    ).replace(/\/+$/, '');
    const { data, error } = await supabasePublic.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${clientUrl}/oauth-callback`,
        queryParams: { access_type: 'offline', prompt: 'consent' },
      },
    });

    if (error || !data?.url) {
      return res.status(400).json({ error: error?.message || 'No se pudo iniciar Google OAuth.' });
    }

    return res.json({ url: data.url });
  } catch (err) {
    console.error('[GET /api/auth/google Error]:', err);
    return res.status(500).json({ error: 'Error al iniciar autenticación con Google.' });
  }
});

/**
 * POST /api/auth/oauth-exchange
 * Verifica el access_token OAuth de Supabase y emite cookie HttpOnly.
 */
router.post('/oauth-exchange', async (req, res) => {
  try {
    const { access_token, remember } = req.body;
    const rememberSession = remember !== false;
    if (!access_token || !supabaseAdmin) {
      return res.status(400).json({ error: 'Token OAuth faltante o Supabase Admin no configurado.' });
    }

    const { data, error } = await supabaseAdmin.auth.getUser(access_token);
    if (error || !data?.user) {
      return res.status(401).json({ error: 'Token de Google OAuth inválido o expirado.' });
    }

    const supaUser = data.user;
    const email = String(supaUser.email).trim().toLowerCase();
    const nombre = supaUser.user_metadata?.full_name || supaUser.user_metadata?.name || email.split('@')[0];
    const avatarUrl = supaUser.user_metadata?.avatar_url || null;
    const sysadminEmails = getSysadminEmailSet();

    let dbUser = await Usuario.findOne({ where: { email } });
    if (!dbUser) {
      const rol = sysadminEmails.has(email) ? 'sysadmin' : 'pendiente_aprobacion';
      dbUser = await withAudit(
        {
          email,
          rol,
          ip: req.ip,
          actionDesc: `Alta inicial vía Google OAuth (${rol})`,
        },
        async (transaction) => {
          return Usuario.create(
            {
              email,
              supabase_uid: supaUser.id,
              nombre_completo: nombre,
              avatar_url: avatarUrl,
              proveedor_auth: 'google',
              rol,
              habilitado: true,
              conectado: true,
              ultima_conexion_at: new Date(),
            },
            { transaction }
          );
        }
      );
    } else {
      if (!dbUser.habilitado) {
        return res.status(403).json({ error: 'Su cuenta se encuentra deshabilitada por un Administrador.' });
      }
      await withAudit(
        {
          userId: dbUser.id,
          email: dbUser.email,
          rol: dbUser.rol,
          ip: req.ip,
          actionDesc: 'Inicio de sesión con Google OAuth',
        },
        async (transaction) => {
          await dbUser.update(
            {
              supabase_uid: dbUser.supabase_uid || supaUser.id,
              avatar_url: avatarUrl || dbUser.avatar_url,
              conectado: true,
              ultima_conexion_at: new Date(),
              rol: sysadminEmails.has(email) ? 'sysadmin' : dbUser.rol,
            },
            { transaction }
          );
        }
      );
    }

    const safeUser = serializeSafeUser(dbUser);
    setSessionCookie(res, safeUser.id, { remember: rememberSession });
    return res.json({ user: safeUser, remember: rememberSession });
  } catch (err) {
    console.error('[POST /api/auth/oauth-exchange Error]:', err);
    return res.status(500).json({ error: 'Error al validar sesión OAuth.' });
  }
});

/**
 * GET /api/auth/me
 */
router.get('/me', requireAuth, async (req, res) => {
  const empresa = await ConfiguracionEmpresa.findOne();
  return res.json({
    user: req.user,
    remember: Boolean(req.sessionRemember),
    empresa: empresa || null,
    config: {
      geofenceRadiusMeters: empresa?.radio_geocerca_metros || Number(process.env.GEOFENCE_RADIUS_METERS || 250),
      gpsIntervalSeconds: empresa?.intervalo_gps_segundos || Number(process.env.GPS_POLL_INTERVAL_SECONDS || 15),
    },
  });
});

/**
 * POST /api/auth/logout
 */
router.post('/logout', async (req, res) => {
  try {
    const decoded = decodeSessionToken(req);
    if (decoded?.sub) {
      const dbUser = await Usuario.findByPk(decoded.sub);
      if (dbUser) {
        await withAudit(
          {
            userId: dbUser.id,
            email: dbUser.email,
            rol: dbUser.rol,
            ip: req.ip,
            actionDesc: 'Cierre de sesión (Logout)',
          },
          async (transaction) => {
            await dbUser.update({ conectado: false, ultima_conexion_at: new Date() }, { transaction });
          }
        );
      }
    }
  } catch (e) {
    // Continuar limpieza de cookie aunque falle auditoría o token
  }
  clearSessionCookie(res);
  return res.json({ message: 'Sesión cerrada correctamente.' });
});

/**
 * POST /api/auth/cambiar-password
 * Permite al usuario autenticado actualizar su propia contraseña
 * (sin exigir contraseña actual si tiene marcada una clave temporal `debe_cambiar_password`).
 */
router.post('/cambiar-password', requireAuth, async (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    const nextPassword = String(new_password || '');
    if (nextPassword.length < 6) {
      return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 6 caracteres.' });
    }

    const dbUser = await Usuario.findByPk(req.user.id);
    if (!dbUser) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    if (!dbUser.debe_cambiar_password) {
      if (!current_password) {
        return res.status(400).json({ error: 'Debe ingresar su contraseña actual.' });
      }
      const validLocal = dbUser.password_hash
        ? await bcrypt.compare(String(current_password), dbUser.password_hash)
        : false;

      let validSupa = false;
      if (!validLocal && supabasePublic) {
        const { error } = await supabasePublic.auth.signInWithPassword({
          email: dbUser.email,
          password: String(current_password),
        });
        validSupa = !error;
      }

      if (!validLocal && !validSupa) {
        return res.status(401).json({ error: 'La contraseña actual ingresada no es correcta.' });
      }
    }

    const newHash = await bcrypt.hash(nextPassword, 10);
    const supabaseUid = await syncSupabasePassword(dbUser, nextPassword);

    await withAudit(
      {
        ...req,
        actionDesc: dbUser.debe_cambiar_password
          ? 'Definición de contraseña personal tras clave temporal'
          : 'Cambio de contraseña de usuario',
      },
      async (transaction) => {
        await dbUser.update(
          {
            password_hash: newHash,
            debe_cambiar_password: false,
            supabase_uid: dbUser.supabase_uid || supabaseUid,
          },
          { transaction }
        );
      }
    );

    return res.json({
      message: 'Contraseña actualizada correctamente.',
      user: serializeSafeUser(dbUser),
    });
  } catch (err) {
    console.error('[POST /api/auth/cambiar-password Error]:', err);
    return res.status(500).json({ error: 'Error interno al actualizar la contraseña.' });
  }
});

module.exports = router;
