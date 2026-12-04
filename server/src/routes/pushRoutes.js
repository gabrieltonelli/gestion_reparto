const express = require('express');
const { PushSubscription } = require('../models');
const { requireAuth } = require('../middlewares/auth');
const { vapidPublicKey, pushConfigured, sendPushToUser } = require('../services/pushService');

const router = express.Router();

router.get('/public-key', (req, res) => {
  return res.json({
    configured: pushConfigured,
    publicKey: vapidPublicKey || null,
  });
});

router.post('/subscribe', requireAuth, async (req, res) => {
  try {
    const { endpoint, keys } = req.body;
    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      return res.status(400).json({ error: 'Datos de suscripción Push incompletos.' });
    }

    const existing = await PushSubscription.findOne({ where: { endpoint } });
    if (existing) {
      await existing.update({
        usuario_id: req.user.id,
        p256dh: keys.p256dh,
        auth: keys.auth,
        user_agent: req.headers['user-agent'] || null,
      });
    } else {
      await PushSubscription.create({
        usuario_id: req.user.id,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        user_agent: req.headers['user-agent'] || null,
      });
    }

    return res.json({ ok: true, message: 'Suscripción a notificaciones Push activada.' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/test', requireAuth, async (req, res) => {
  const result = await sendPushToUser(req.user.id, {
    title: 'Gestión de Entregas (GE)',
    body: `Notificación de prueba recibida correctamente por ${req.user.nombre_completo}.`,
    url: req.user.rol === 'operario' ? '/operario' : '/gestion',
  });
  return res.json({
    ok: true,
    pushConfigured,
    sent: result.sent,
    message:
      result.sent > 0
        ? `Se enviaron ${result.sent} notificaciones Push.`
        : 'No hay dispositivos suscritos aún para este usuario (active las notificaciones en el navegador).',
  });
});

module.exports = router;
