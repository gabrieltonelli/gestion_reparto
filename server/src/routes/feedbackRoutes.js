const express = require('express');
const jwt = require('jsonwebtoken');
const { FeedbackApp, Usuario } = require('../models');
const { COOKIE_NAME, requireAuth, requireRole } = require('../middlewares/auth');

const router = express.Router();
const JWT_SECRET = process.env.SESSION_JWT_SECRET || 'ge_dev_secret_jwt_key_9f4b2e1c8d7a6053';

/**
 * POST /api/feedback
 * Recibe feedback o sugerencias desde cualquier vista (Gestión, Operario o Cliente QR).
 */
router.post('/', async (req, res) => {
  try {
    const { categoria = 'sugerencia', calificacion = 5, mensaje, email_contacto, ruta_vista } = req.body;
    if (!mensaje || String(mensaje).trim().length < 3) {
      return res.status(400).json({ error: 'Escriba un mensaje de sugerencia o comentario.' });
    }

    let user = null;
    try {
      const token = req.cookies ? req.cookies[COOKIE_NAME] : null;
      if (token) {
        const decoded = jwt.verify(token, JWT_SECRET);
        user = await Usuario.findByPk(decoded.sub);
      }
    } catch (e) {
      // Anónimo permitido
    }

    const fb = await FeedbackApp.create({
      usuario_id: user?.id || null,
      rol_autor: user?.rol || 'publico',
      email_contacto: email_contacto || user?.email || null,
      categoria,
      calificacion: Math.min(5, Math.max(1, Number(calificacion || 5))),
      mensaje: String(mensaje).trim(),
      ruta_vista: ruta_vista || '/',
      estado: 'nuevo',
    });

    return res.status(201).json({
      feedback: fb,
      message: '¡Gracias por tu comentario! Fue registrado para el equipo de producto.',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/', requireAuth, requireRole('sysadmin', 'administrador'), async (req, res) => {
  const feedbacks = await FeedbackApp.findAll({
    include: [{ model: Usuario, as: 'usuario', attributes: ['id', 'nombre_completo', 'email', 'rol'] }],
    order: [['created_at', 'DESC']],
    limit: 100,
  });
  return res.json({ feedbacks });
});

router.patch('/:id', requireAuth, requireRole('sysadmin', 'administrador'), async (req, res) => {
  const fb = await FeedbackApp.findByPk(req.params.id);
  if (!fb) return res.status(404).json({ error: 'Feedback no encontrado.' });
  await fb.update({ estado: req.body.estado || 'resuelto' });
  return res.json({ feedback: fb });
});

module.exports = router;
