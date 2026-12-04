const jwt = require('jsonwebtoken');
const { Usuario } = require('../models');

const COOKIE_NAME = process.env.SESSION_COOKIE_NAME || 'ge_session';
const JWT_SECRET = process.env.SESSION_JWT_SECRET || 'ge_dev_secret_jwt_key_9f4b2e1c8d7a6053';
const MAX_AGE_MS = Number(process.env.SESSION_MAX_AGE_MS || 604800000);

function getSysadminEmailSet() {
  const raw = process.env.EMAILS_SYSADMINS || '';
  return new Set(
    raw
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

function getCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    maxAge: MAX_AGE_MS,
    path: '/',
  };
}

/**
 * Emite una cookie HttpOnly firmada que contiene únicamente el UUID del usuario.
 * El rol y permisos nunca se confían desde el DOM o almacenamiento del cliente;
 * se verifican contra la base de datos en cada petición HTTP.
 */
function setSessionCookie(res, userId) {
  const token = jwt.sign({ sub: userId }, JWT_SECRET, {
    expiresIn: Math.floor(MAX_AGE_MS / 1000),
  });
  res.cookie(COOKIE_NAME, token, getCookieOptions());
}

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    path: '/',
  });
}

function serializeSafeUser(userInstance) {
  if (!userInstance) return null;
  const plain = userInstance.toJSON ? userInstance.toJSON() : { ...userInstance };
  delete plain.password_hash;

  // Si el email está en la lista blanca de env var EMAILS_SYSADMINS, asegurar rol sysadmin
  const sysadminEmails = getSysadminEmailSet();
  if (plain.email && sysadminEmails.has(plain.email.toLowerCase())) {
    plain.rol = 'sysadmin';
  }
  return plain;
}

async function requireAuth(req, res, next) {
  try {
    const token = req.cookies ? req.cookies[COOKIE_NAME] : null;
    if (!token) {
      return res.status(401).json({ error: 'No autenticado. Inicie sesión para continuar.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      clearSessionCookie(res);
      return res.status(401).json({ error: 'Sesión expirada o inválida.' });
    }

    const dbUser = await Usuario.findByPk(decoded.sub);
    if (!dbUser) {
      clearSessionCookie(res);
      return res.status(401).json({ error: 'Usuario no encontrado.' });
    }

    if (!dbUser.habilitado) {
      clearSessionCookie(res);
      return res.status(403).json({
        error: 'Su cuenta se encuentra deshabilitada por un Administrador.',
        code: 'USER_DISABLED',
      });
    }

    req.user = serializeSafeUser(dbUser);
    next();
  } catch (err) {
    console.error('[Auth Middleware Error]:', err);
    res.status(500).json({ error: 'Error interno al verificar la sesión.' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'No autenticado.' });
    }
    if (req.user.rol === 'pendiente_aprobacion') {
      return res.status(403).json({
        error: 'Su cuenta se encuentra pendiente de aprobación por un Administrador.',
        code: 'PENDING_APPROVAL',
      });
    }
    if (!allowedRoles.includes(req.user.rol)) {
      return res.status(403).json({
        error: `Acceso denegado. Se requiere rol: ${allowedRoles.join(' o ')}.`,
      });
    }
    next();
  };
}

function isBypassAllowed() {
  return process.env.NODE_ENV !== 'production' && process.env.AUTH_BYPASS_ENABLED === 'true';
}

module.exports = {
  COOKIE_NAME,
  setSessionCookie,
  clearSessionCookie,
  serializeSafeUser,
  getSysadminEmailSet,
  requireAuth,
  requireRole,
  isBypassAllowed,
};
