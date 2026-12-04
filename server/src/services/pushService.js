const webPush = require('web-push');
const { Op } = require('sequelize');
const { PushSubscription, Usuario } = require('../models');

const vapidSubject = process.env.VAPID_SUBJECT || 'mailto:notificaciones@entregas.local';
const vapidPublicKey = process.env.VAPID_PUBLIC_KEY || '';
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || '';

let pushConfigured = false;
if (vapidPublicKey && vapidPrivateKey && !vapidPublicKey.startsWith('REEMPLAZAR')) {
  try {
    webPush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
    pushConfigured = true;
  } catch (err) {
    console.warn('[WebPush] No se pudo inicializar VAPID:', err.message);
  }
}

async function sendPushToUser(userId, payload) {
  if (!pushConfigured || !userId) return { sent: 0 };

  try {
    const subs = await PushSubscription.findAll({ where: { usuario_id: userId } });
    const notificationPayload = JSON.stringify({
      title: payload.title || 'Gestión de Entregas',
      body: payload.body || 'Tienes una nueva notificación.',
      url: payload.url || '/',
      tag: payload.tag || 'ge-notification',
      timestamp: Date.now(),
    });

    let sent = 0;
    for (const sub of subs) {
      try {
        await webPush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          notificationPayload
        );
        sent++;
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) {
          await sub.destroy();
        }
      }
    }
    return { sent };
  } catch (err) {
    console.error('[WebPush Error]:', err.message);
    return { sent: 0 };
  }
}

async function sendPushToRoles(roles, payload) {
  if (!pushConfigured || !Array.isArray(roles) || roles.length === 0) return { sent: 0 };

  try {
    const users = await Usuario.findAll({
      attributes: ['id'],
      where: {
        rol: { [Op.in]: roles },
        habilitado: true,
      },
    });

    let totalSent = 0;
    for (const u of users) {
      const res = await sendPushToUser(u.id, payload);
      totalSent += res.sent;
    }
    return { sent: totalSent };
  } catch (err) {
    console.error('[WebPush Roles Error]:', err.message);
    return { sent: 0 };
  }
}

module.exports = {
  vapidPublicKey,
  pushConfigured,
  sendPushToUser,
  sendPushToRoles,
};
