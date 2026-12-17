const USERNAME_REGEX = /^[a-z0-9._-]{2,80}$/;

function normalizeUsername(raw) {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  const trimmed = String(raw).trim().toLowerCase();
  if (!trimmed) return null;
  if (!USERNAME_REGEX.test(trimmed)) {
    throw new Error(
      'El nombre de usuario debe tener entre 2 y 80 caracteres (letras, números, punto, guion o guion bajo, sin espacios ni @).'
    );
  }
  return trimmed;
}

function deriveUsernameFromEmail(email) {
  if (!email) return null;
  const prefix = String(email).split('@')[0].trim().toLowerCase();
  if (!prefix) return null;
  let cleaned = prefix.replace(/[^a-z0-9._-]/g, '_').slice(0, 80);
  if (cleaned.length < 2) {
    cleaned = `${cleaned}u`.slice(0, 80);
  }
  return cleaned;
}

module.exports = {
  USERNAME_REGEX,
  normalizeUsername,
  deriveUsernameFromEmail,
};
