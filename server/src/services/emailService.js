const nodemailer = require('nodemailer');
const { ConfiguracionEmpresa } = require('../models');

/**
 * Servicio de correo electrónico SMTP inspirado en GestionReclamosWeb.
 * Soporta dos canales ('internal' para informes/alertas y 'consumer' para clientes)
 * y modo de pruebas EMAIL_TEST_MODE para interceptar envíos sin afectar destinatarios reales.
 */
class EmailService {
  constructor() {
    this.consumerTransporter = this.buildTransporter({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 465),
      secure: process.env.SMTP_SECURE === 'true' || process.env.SMTP_PORT === '465',
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    });
    const consumerFromName = (process.env.SMTP_FROM_NAME || 'Gestión de Entregas').replace(/"/g, '');
    const consumerFromEmail = (
      process.env.SMTP_FROM_EMAIL ||
      process.env.SMTP_USER ||
      'noresponder@entregas.local'
    ).replace(/"/g, '');
    this.consumerFrom = `"${consumerFromName}" <${consumerFromEmail}>`;

    const alertaPort = Number(process.env.ALERTA_SMTP_PORT || 587);
    const alertaEncrypt = (process.env.ALERTA_SMTP_ENCRYPT || 'tls').toLowerCase();
    this.internalTransporter = this.buildTransporter({
      host: process.env.ALERTA_SMTP_HOST || process.env.SMTP_HOST,
      port: alertaPort,
      secure: alertaEncrypt === 'ssl' || alertaPort === 465,
      user: process.env.ALERTA_SMTP_USER || process.env.SMTP_USER,
      pass: process.env.ALERTA_SMTP_PASSWORD || process.env.SMTP_PASS,
    });
    const alertaFromName = (process.env.ALERTA_SMTP_NAME || 'Gestión de Entregas - Informes').replace(/"/g, '');
    const alertaFromEmail = (process.env.ALERTA_SMTP_USER || consumerFromEmail).replace(/"/g, '');
    this.internalFrom = `"${alertaFromName}" <${alertaFromEmail}>`;
  }

  buildTransporter({ host, port, secure, user, pass }) {
    if (!host || !user || !pass) {
      return null;
    }
    return nodemailer.createTransport({
      host: String(host).replace(/"/g, ''),
      port,
      secure,
      auth: {
        user: String(user).replace(/"/g, ''),
        pass: String(pass).replace(/"/g, ''),
      },
      tls: {
        rejectUnauthorized: false,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }

  async getHeaderHtml(titulo, subtitulo = '') {
    const config = await ConfiguracionEmpresa.findOne();
    const empresa = config?.nombre_empresa || process.env.DEFAULT_COMPANY_NAME || 'Gestión de Entregas';
    const logoUrl = (config?.logo_url || process.env.EMAIL_LOGO_URL || '').trim();
    const brandBlock = logoUrl
      ? `<img src="${logoUrl}" alt="${empresa}" style="max-height:46px; max-width:200px; object-fit:contain; margin-bottom:8px;" />`
      : `<div style="font-size:20px; font-weight:800; letter-spacing:0.5px; color:#ffffff;">${empresa}</div>`;

    return `
      <div style="background:#0f172a; color:#ffffff; padding:20px 24px; text-align:center; border-bottom:4px solid #0284c7; border-radius:10px 10px 0 0;">
        ${brandBlock}
        <h2 style="margin:8px 0 0 0; font-size:18px; font-weight:700; color:#ffffff;">${titulo}</h2>
        ${subtitulo ? `<p style="margin:4px 0 0 0; font-size:13px; color:#cbd5e1;">${subtitulo}</p>` : ''}
      </div>
    `;
  }

  async sendMail(mailOptions, channel = 'internal') {
    const testMode = process.env.EMAIL_TEST_MODE === 'true' || process.env.EMAIL_TEST_MODE === '1';
    const isConsumer = channel === 'consumer';
    const transporter = isConsumer && !testMode ? this.consumerTransporter : this.internalTransporter;
    const defaultFrom = isConsumer && !testMode ? this.consumerFrom : this.internalFrom;
    const testRecipient = (
      process.env.EMAIL_TEST_RECIPIENT ||
      process.env.ALERTA_SMTP_USER ||
      process.env.SMTP_USER ||
      ''
    ).trim();

    const finalOptions = {
      from: defaultFrom,
      ...mailOptions,
    };

    if (testMode && testRecipient) {
      const originalTo = Array.isArray(mailOptions.to) ? mailOptions.to.join(', ') : mailOptions.to || '';
      const banner = `
        <div style="background:#fef3c7; border:2px dashed #f59e0b; color:#92400e; padding:12px 14px; margin-bottom:16px; border-radius:8px; font-size:13px;">
          <strong>⚠️ MODO PRUEBAS SMTP (EMAIL_TEST_MODE=true)</strong><br/>
          Destinatario original: <code>${originalTo}</code><br/>
          Redirigido a: <code>${testRecipient}</code>
        </div>
      `;
      finalOptions.to = testRecipient;
      finalOptions.html = `${banner}${finalOptions.html || ''}`;
    }

    if (!transporter) {
      console.log(`[EmailService - Simulación SMTP sin credenciales] Para: ${finalOptions.to} | Asunto: ${finalOptions.subject}`);
      return {
        ok: true,
        simulated: true,
        to: finalOptions.to,
        subject: finalOptions.subject,
        message: 'Correo generado correctamente en modo simulación (configure SMTP_HOST/USER/PASS en server/.env para envío real).',
        previewHtml: finalOptions.html,
      };
    }

    const info = await transporter.sendMail(finalOptions);
    return {
      ok: true,
      simulated: false,
      messageId: info.messageId,
      to: finalOptions.to,
      subject: finalOptions.subject,
      message: `Correo enviado correctamente a ${finalOptions.to}.`,
    };
  }

  async sendInformeResumen({ to, resumen }) {
    const header = await this.getHeaderHtml('Informe Operativo de Reparto', `Fecha: ${resumen.fecha}`);
    const html = `
      <div style="font-family:Segoe UI, Arial, sans-serif; max-width:640px; margin:0 auto; border:1px solid #e2e8f0; border-radius:10px; overflow:hidden; background:#ffffff; color:#1e293b;">
        ${header}
        <div style="padding:20px 24px;">
          <p style="margin-top:0;">Resumen ejecutivo generado desde <strong>Gestión de Entregas (GE)</strong>:</p>
          <table style="width:100%; border-collapse:collapse; margin:16px 0;">
            <tr><td style="padding:8px; border-bottom:1px solid #e2e8f0;"><strong>Entregas completadas hoy</strong></td><td style="padding:8px; border-bottom:1px solid #e2e8f0; text-align:right;">${resumen.entregasCompletadas} / ${resumen.entregasTotales}</td></tr>
            <tr><td style="padding:8px; border-bottom:1px solid #e2e8f0;"><strong>Recaudación del día</strong></td><td style="padding:8px; border-bottom:1px solid #e2e8f0; text-align:right;">${resumen.simbolo}${resumen.recaudacionHoy}</td></tr>
            <tr><td style="padding:8px; border-bottom:1px solid #e2e8f0;"><strong>Operarios activos en ruta</strong></td><td style="padding:8px; border-bottom:1px solid #e2e8f0; text-align:right;">${resumen.operariosConectados}</td></tr>
            <tr><td style="padding:8px; border-bottom:1px solid #e2e8f0;"><strong>Solicitudes / Reclamos abiertos</strong></td><td style="padding:8px; border-bottom:1px solid #e2e8f0; text-align:right;">${resumen.solicitudesPendientes}</td></tr>
            <tr><td style="padding:8px;"><strong>Saldo total pendiente en Cta. Cte.</strong></td><td style="padding:8px; text-align:right;">${resumen.simbolo}${resumen.saldoTotalClientes}</td></tr>
          </table>
        </div>
      </div>
    `;

    return this.sendMail(
      {
        to,
        subject: `[GE] Informe Diario de Entregas - ${resumen.fecha}`,
        html,
      },
      'internal'
    );
  }

  async sendEstadoCuentaCliente({ cliente, movimientos, simbolo = '$' }) {
    if (!cliente.email) {
      throw new Error('El cliente no tiene un correo electrónico cargado.');
    }
    const header = await this.getHeaderHtml('Estado de Cuenta Corriente', `Cliente: ${cliente.nombre_completo} (${cliente.codigo_cliente})`);
    const rows = movimientos
      .slice(0, 15)
      .map(
        (m) => `
      <tr>
        <td style="padding:6px 8px; border-bottom:1px solid #e2e8f0;">${new Date(m.fecha_movimiento).toLocaleDateString('es-AR')}</td>
        <td style="padding:6px 8px; border-bottom:1px solid #e2e8f0;">${m.tipo.toUpperCase()}</td>
        <td style="padding:6px 8px; border-bottom:1px solid #e2e8f0;">${m.anotaciones || '-'}</td>
        <td style="padding:6px 8px; border-bottom:1px solid #e2e8f0; text-align:right;">${simbolo}${Number(m.monto).toFixed(2)}</td>
      </tr>
    `
      )
      .join('');

    const html = `
      <div style="font-family:Segoe UI, Arial, sans-serif; max-width:640px; margin:0 auto; border:1px solid #e2e8f0; border-radius:10px; overflow:hidden; background:#ffffff; color:#1e293b;">
        ${header}
        <div style="padding:20px 24px;">
          <p>Estimado/a <strong>${cliente.nombre_completo}</strong>,</p>
          <p>Su saldo actual registrado es: <strong style="font-size:18px; color:#0284c7;">${simbolo}${Number(cliente.saldo_cuenta_corriente).toFixed(2)}</strong></p>
          <p>Envases en comodato: <strong>${cliente.envases_en_comodato}</strong></p>
          <table style="width:100%; border-collapse:collapse; margin-top:12px; font-size:13px;">
            <thead>
              <tr style="background:#f1f5f9;">
                <th style="padding:8px; text-align:left;">Fecha</th>
                <th style="padding:8px; text-align:left;">Tipo</th>
                <th style="padding:8px; text-align:left;">Detalle</th>
                <th style="padding:8px; text-align:right;">Monto</th>
              </tr>
            </thead>
            <tbody>${rows || '<tr><td colspan="4" style="padding:10px;">Sin movimientos recientes.</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    `;

    return this.sendMail(
      {
        to: cliente.email,
        subject: `Estado de Cuenta - ${cliente.nombre_completo}`,
        html,
      },
      'consumer'
    );
  }

  async sendResumenOperario({ operario, periodo, desde, hasta, labelPeriodo, agendas }) {
    if (!operario?.email) {
      throw new Error(`El operario ${operario?.nombre_completo || ''} no tiene email configurado.`);
    }

    const tituloPeriodo = periodo === 'mensual' ? 'Resumen Mensual de Reparto' : 'Resumen Semanal de Reparto';
    const header = await this.getHeaderHtml(
      tituloPeriodo,
      `${operario.nombre_completo} · ${labelPeriodo}`
    );

    const totalSalidas = agendas.length;
    const totalParadas = agendas.reduce((acc, a) => acc + (a.entregas?.length || 0), 0);

    const filas = agendas
      .map((ag) => {
        const entregas = [...(ag.entregas || [])].sort((x, y) => Number(x.orden) - Number(y.orden));
        const paradasHtml =
          entregas.length > 0
            ? entregas
                .map(
                  (e) =>
                    `<div style="margin:2px 0;">#${e.orden} <strong>${e.cliente?.nombre_completo || 'Cliente'}</strong> — ${e.cliente?.direccion || ''}</div>`
                )
                .join('')
            : '<span style="color:#64748b;">Sin paradas asignadas</span>';

        return `
          <tr>
            <td style="padding:8px; border-bottom:1px solid #e2e8f0; vertical-align:top; white-space:nowrap;">
              <strong>${ag.fecha}</strong><br/>
              <span style="font-size:12px; color:#64748b;">${ag.hora_inicio || '08:00'} - ${ag.hora_fin || '13:30'}</span>
            </td>
            <td style="padding:8px; border-bottom:1px solid #e2e8f0; vertical-align:top;">
              <strong>${ag.recorrido?.nombre || 'Recorrido'}</strong><br/>
              <span style="font-size:12px; color:#64748b;">Base: ${ag.puntoDespacho?.nombre || '-'} · ${entregas.length} paradas</span>
            </td>
            <td style="padding:8px; border-bottom:1px solid #e2e8f0; vertical-align:top; font-size:12px;">
              ${paradasHtml}
            </td>
          </tr>
        `;
      })
      .join('');

    const html = `
      <div style="font-family:Segoe UI, Arial, sans-serif; max-width:720px; margin:0 auto; border:1px solid #e2e8f0; border-radius:10px; overflow:hidden; background:#ffffff; color:#1e293b;">
        ${header}
        <div style="padding:20px 24px;">
          <p style="margin-top:0;">Hola <strong>${operario.nombre_completo}</strong>, este es tu cronograma de reparto para el período <strong>${desde}</strong> al <strong>${hasta}</strong>:</p>
          <div style="display:flex; gap:12px; margin:14px 0;">
            <div style="flex:1; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 14px;">
              <div style="font-size:12px; color:#64748b;">Salidas Programadas</div>
              <div style="font-size:20px; font-weight:700; color:#0284c7;">${totalSalidas}</div>
            </div>
            <div style="flex:1; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 14px;">
              <div style="font-size:12px; color:#64748b;">Total de Paradas</div>
              <div style="font-size:20px; font-weight:700; color:#0f766e;">${totalParadas}</div>
            </div>
          </div>
          <table style="width:100%; border-collapse:collapse; margin-top:12px; font-size:13px;">
            <thead>
              <tr style="background:#f1f5f9;">
                <th style="padding:8px; text-align:left;">Fecha / Horario</th>
                <th style="padding:8px; text-align:left;">Recorrido</th>
                <th style="padding:8px; text-align:left;">Paradas de Clientes</th>
              </tr>
            </thead>
            <tbody>
              ${filas || '<tr><td colspan="3" style="padding:12px; text-align:center; color:#64748b;">No tenés entregas asignadas en este período.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;

    return this.sendMail(
      {
        to: operario.email,
        subject: `[GE] ${tituloPeriodo} (${desde} al ${hasta})`,
        html,
      },
      'internal'
    );
  }
}

module.exports = new EmailService();
