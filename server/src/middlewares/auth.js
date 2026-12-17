const jwt = require('jsonwebtoken');
const { Usuario } = require('../models');

const COOKIE_NAME = process.env.SESSION_COOKIE_NAME || 'ge_session';
const JWT_SECRET = process.env.SESSION_JWT_SECRET || 'ge_dev_secret_jwt_key_9f4b2e1c8d7a6053';
const MAX_AGE_MS = Number(process.env.SESSION_MAX_AGE_MS || 604800000);
const REMEMBER_MAX_AGE_MS = Number(process.env.SESSION_REMEMBER_MAX_AGE_MS || 31536000000);
const REMEMBER_RENEW_INTERVAL_MS = Number(process.env.SESSION_REMEMBER_RENEW_INTERVAL_MS || 86400000);

function getSysadminEmailSet() {
  const raw = process.env.EMAILS_SYSADMINS || '';
  return new Set(
    raw
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

function getCookieOptions({ remember = false } = {}) {
  const isProd = process.env.NODE_ENV === 'production';
  const options = {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
  };
  if (remember) {
    options.maxAge = REMEMBER_MAX_AGE_MS;
  }
  return options;
}

/**
 * Emite una cookie HttpOnly firmada que contiene únicamente el UUID del usuario.
 * Si remember=true emite cookie persistente; si remember=false emite cookie de sesión de navegador.
 * El rol y permisos nunca se confían desde el DOM o almacenamiento del cliente;
 * se verifican contra la base de datos en cada petición HTTP.
 */
function setSessionCookie(res, userId, { remember = false } = {}) {
  const rememberFlag = Boolean(remember);
  const ttlMs = rememberFlag ? REMEMBER_MAX_AGE_MS : MAX_AGE_MS;
  const token = jwt.sign({ sub: userId, remember: rememberFlag }, JWT_SECRET, {
    expiresIn: Math.floor(ttlMs / 1000),
  });
  res.cookie(COOKIE_NAME, token, getCookieOptions({ remember: rememberFlag }));
}

function clearSessionCookie(res) {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
  });
}

function decodeSessionToken(req) {
  const token = req.cookies ? req.cookies[COOKIE_NAME] : null;
  if (!token) return null;
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return null;
  }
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
      return res.status(401).json({
        error: 'Su usuario ya no existe en el sistema.',
        code: 'USER_NOT_FOUND',
      });
    }

    if (!dbUser.habilitado) {
      clearSessionCookie(res);
      return res.status(403).json({
        error: 'Su cuenta se encuentra deshabilitada por un Administrador.',
        code: 'USER_DISABLED',
      });
    }

    const sessionRemember = Boolean(decoded.remember);
    if (
      sessionRemember &&
      typeof decoded.iat === 'number' &&
      Date.now() - decoded.iat * 1000 >= REMEMBER_RENEW_INTERVAL_MS
    ) {
      setSessionCookie(res, dbUser.id, { remember: true });
    }

    req.sessionRemember = sessionRemember;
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
  decodeSessionToken,
  serializeSafeUser,
  getSysadminEmailSet,
  requireAuth,
  requireRole,
  isBypassAllowed,
};
