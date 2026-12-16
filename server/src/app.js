const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const { sequelize } = require('./models');
const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const gestionRoutes = require('./routes/gestionRoutes');
const cuentaCorrienteRoutes = require('./routes/cuentaCorrienteRoutes');
const operarioRoutes = require('./routes/operarioRoutes');
const solicitudesRoutes = require('./routes/solicitudesRoutes');
const publicClienteRoutes = require('./routes/publicClienteRoutes');
const pushRoutes = require('./routes/pushRoutes');
const feedbackRoutes = require('./routes/feedbackRoutes');
const rendicionesRoutes = require('./routes/rendicionesRoutes');
const emailService = require('./services/emailService');
const { requireAuth, requireRole } = require('./middlewares/auth');

const app = express();
app.set('trust proxy', 1);

const normalizeOrigin = (val) => (val ? String(val).trim().replace(/\/+$/, '') : '');

const allowedOrigins = new Set(
  [
    process.env.CLIENT_URL,
    process.env.PUBLIC_SITE_URL,
    process.env.URL,
    process.env.DEPLOY_PRIME_URL,
    process.env.DEPLOY_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
    process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]
    .map(normalizeOrigin)
    .filter(Boolean)
);

app.use(
  helmet({
    crossOriginResourcePolicy: false,
    contentSecurityPolicy: false,
  })
);

app.use(
  cors((req, callback) => {
    const origin = normalizeOrigin(req.headers?.origin);
    const reqHost = req.headers?.['x-forwarded-host'] || req.headers?.host;
    const sameOriginHttps = reqHost ? `https://${reqHost}` : '';
    const sameOriginHttp = reqHost ? `http://${reqHost}` : '';

    const isAllowed =
      !origin ||
      process.env.NODE_ENV !== 'production' ||
      allowedOrigins.has(origin) ||
      (reqHost && (origin === sameOriginHttps || origin === sameOriginHttp));

    if (isAllowed) {
      return callback(null, { origin: true, credentials: true });
    }
    const corsErr = new Error(`Origen no permitido por CORS: ${origin}`);
    corsErr.status = 403;
    return callback(corsErr);
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', async (req, res) => {
  try {
    await sequelize.authenticate();
    return res.json({
      status: 'ok',
      app: 'Gestión de Entregas (GE)',
      dialect: sequelize.getDialect(),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(500).json({ status: 'error', error: err.message });
  }
});

app.post('/api/gestion/test-email', requireAuth, requireRole('sysadmin', 'administrador'), async (req, res) => {
  try {
    const to = req.body.email || req.user.email;
    const header = await emailService.getHeaderHtml('Prueba de Configuración SMTP', 'Verificación de envío de correos');
    const result = await emailService.sendMail(
      {
        to,
        subject: '[GE] Correo de prueba SMTP',
        html: `<div style="font-family:Segoe UI, Arial, sans-serif; max-width:600px; margin:0 auto; border:1px solid #e2e8f0; border-radius:10px; overflow:hidden;">${header}<div style="padding:20px;"><p>El servicio de envío de correos de <strong>Gestión de Entregas</strong> está operativo.</p></div></div>`,
      },
      'internal'
    );
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/gestion', gestionRoutes);
app.use('/api/cuenta-corriente', cuentaCorrienteRoutes);
app.use('/api/operario', operarioRoutes);
app.use('/api/solicitudes', solicitudesRoutes);
app.use('/api/public', publicClienteRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/rendiciones', rendicionesRoutes);

app.use('/api', (req, res) => {
  res.status(404).json({
    error: `Endpoint no encontrado: ${req.method} ${req.originalUrl}`,
  });
});

app.use((err, req, res, next) => {
  console.error('[Express Unhandled Error]:', err);
  const status = err.status || 500;
  res.status(status).json({
    error: status === 403 ? err.message : 'Error interno en el servidor.',
  });
});

module.exports = app;
