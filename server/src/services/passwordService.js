const crypto = require('crypto');
const { supabaseAdmin } = require('../config/supabase');

const TEMP_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/**
 * Genera una contraseña temporal legible de 10 caracteres (prefijo GE- + 8 aleatorios).
 */
function generateTempPassword() {
  const bytes = crypto.randomBytes(8);
  let suffix = '';
  for (let i = 0; i < 8; i++) {
    suffix += TEMP_CHARS[bytes[i] % TEMP_CHARS.length];
  }
  return `GE-${suffix}`;
}

/**
 * Sincroniza la contraseña en Supabase Auth si supabaseAdmin está configurado.
 * Si falla o no está configurado, registra advertencia sin bloquear la operación en PostgreSQL.
 */
async function syncSupabasePassword(user, plainPassword) {
  if (!supabaseAdmin || !user?.email || !plainPassword) {
    return user?.supabase_uid || null;
  }

  try {
    let uid = user.supabase_uid || null;

    if (uid) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(uid, {
        password: String(plainPassword),
        email_confirm: true,
      });
      if (!error) return uid;
    }

    const { data: listData } = await supabaseAdmin.auth.admin.listUsers({ perPage: 200 });
    const found = (listData?.users || []).find(
      (u) => (u.email || '').toLowerCase() === user.email.toLowerCase()
    );

    if (found) {
      await supabaseAdmin.auth.admin.updateUserById(found.id, {
        password: String(plainPassword),
        email_confirm: true,
      });
      return found.id;
    }

    const { data: created } = await supabaseAdmin.auth.admin.createUser({
      email: user.email,
      password: String(plainPassword),
      email_confirm: true,
      user_metadata: {
        nombre_completo: user.nombre_completo,
        rol: user.rol,
      },
      app_metadata: {
        rol: user.rol,
      },
    });
    return created?.user?.id || uid;
  } catch (err) {
    console.warn('[PasswordService] No se pudo sincronizar contraseña en Supabase Auth:', err.message);
    return user?.supabase_uid || null;
  }
}

module.exports = {
  generateTempPassword,
  syncSupabasePassword,
};
