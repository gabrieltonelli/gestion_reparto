const express = require('express');
const { Op } = require('sequelize');
const {
  AgendaReparto,
  Entrega,
  Cliente,
  Usuario,
  SolicitudReclamo,
  MovimientoCuentaCorriente,
  ConfiguracionEmpresa,
  Producto,
  PlanPromocion,
} = require('../models');
const { requireAuth, requireRole } = require('../middlewares/auth');
const emailService = require('../services/emailService');

const router = express.Router();

router.use(requireAuth, requireRole('sysadmin', 'administrador'));

function getDateStr(daysOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

/**
 * GET /api/dashboard/resumen
 * Devuelve KPIs ejecutivos y datos para gráficos del Dashboard de Gestión.
 */
router.get('/resumen', async (req, res) => {
  try {
    const todayStr = getDateStr(0);
    const sevenDaysAgoStr = getDateStr(-6);
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 29);
    thirtyDaysAgo.setHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const [
      config,
      agendasHoy,
      clientesActivos,
      operariosTotal,
      operariosConectados,
      solicitudesAbiertas,
      entregasRecientes,
      movimientosPagosRecientes,
      productosActivos,
    ] = await Promise.all([
      ConfiguracionEmpresa.findOne(),
      AgendaReparto.findAll({
        where: { fecha: todayStr },
        include: [{ model: Entrega, as: 'entregas' }],
      }),
      Cliente.findAll({
        where: { activo: true },
        attributes: ['id', 'nombre_completo', 'saldo_cuenta_corriente', 'envases_en_comodato'],
      }),
      Usuario.count({ where: { rol: 'operario', habilitado: true } }),
      Usuario.count({ where: { rol: 'operario', habilitado: true, conectado: true } }),
      SolicitudReclamo.count({ where: { estado: { [Op.in]: ['pendiente', 'en_revision', 'en_proceso'] } } }),
      Entrega.findAll({
        include: [
          {
            model: AgendaReparto,
            as: 'agenda',
            attributes: ['fecha'],
            where: { fecha: { [Op.between]: [sevenDaysAgoStr, todayStr] } },
            required: true,
          },
        ],
      }),
      MovimientoCuentaCorriente.findAll({
        where: {
          tipo: 'pago',
          fecha_movimiento: { [Op.gte]: thirtyDaysAgo },
        },
        order: [['fecha_movimiento', 'DESC']],
      }),
      Producto.findAll({
        where: { activo: true },
        attributes: ['id', 'sku', 'nombre', 'stock_disponible'],
        order: [['stock_disponible', 'ASC']],
        limit: 8,
      }),
    ]);

    let pagosParaGrafico = movimientosPagosRecientes;
    if (pagosParaGrafico.length === 0) {
      pagosParaGrafico = await MovimientoCuentaCorriente.findAll({
        where: { tipo: 'pago' },
        order: [['fecha_movimiento', 'DESC']],
        limit: 100,
      });
    }

    let entregasHoyTotal = 0;
    let entregasHoyCompletadas = 0;
    for (const ag of agendasHoy) {
      for (const ent of ag.entregas || []) {
        entregasHoyTotal++;
        if (ent.estado === 'entregado') {
          entregasHoyCompletadas++;
        }
      }
    }

    // Recaudación real de hoy sumando los eventos de pago (independientes o asociados a entrega)
    let recaudacionHoy = 0;
    for (const mov of movimientosPagosRecientes) {
      const fMov = mov.fecha_movimiento ? new Date(mov.fecha_movimiento).toISOString().slice(0, 10) : null;
      if (fMov === todayStr) {
        recaudacionHoy += Number(mov.monto || 0);
      }
    }

    const saldoTotalClientes = clientesActivos.reduce((acc, c) => acc + Number(c.saldo_cuenta_corriente || 0), 0);
    const envasesEnComodato = clientesActivos.reduce((acc, c) => acc + Number(c.envases_en_comodato || 0), 0);

    // Serie últimos 7 días
    const serieMap = {};
    for (let i = -6; i <= 0; i++) {
      const f = getDateStr(i);
      serieMap[f] = { fecha: f.slice(5), fechaCompleta: f, entregas: 0, completadas: 0, recaudacion: 0 };
    }

    const estadosConteo = { entregado: 0, pendiente: 0, en_camino: 0, ausente: 0, reprogramado: 0 };
    const formasPagoMap = {};

    for (const ent of entregasRecientes) {
      const f = ent.agenda?.fecha || ent.created_at.toISOString().slice(0, 10);
      if (serieMap[f]) {
        serieMap[f].entregas += 1;
        if (ent.estado === 'entregado') {
          serieMap[f].completadas += 1;
        }
      }
      if (estadosConteo[ent.estado] !== undefined) {
        estadosConteo[ent.estado] += 1;
      }
    }

    for (const mov of pagosParaGrafico) {
      const fMov = mov.fecha_movimiento ? new Date(mov.fecha_movimiento).toISOString().slice(0, 10) : null;
      if (fMov && serieMap[fMov]) {
        serieMap[fMov].recaudacion += Number(mov.monto || 0);
      }
      const fp = mov.forma_pago || 'otro';
      formasPagoMap[fp] = (formasPagoMap[fp] || 0) + Number(mov.monto || 0);
    }

    const formasPagoSerie = Object.entries(formasPagoMap).map(([name, value]) => ({
      name: name.replace('_', ' ').toUpperCase(),
      value: Math.round(value * 100) / 100,
    }));

    const ultimasSolicitudes = await SolicitudReclamo.findAll({
      include: [{ model: Cliente, as: 'cliente', attributes: ['id', 'nombre_completo', 'codigo_cliente'] }],
      order: [['created_at', 'DESC']],
      limit: 5,
    });

    // Alertas inteligentes de negocio parametrizadas por env vars
    const debtThreshold = Number(process.env.ALERT_DEBT_THRESHOLD || 15000);
    const lowStockThreshold = Number(process.env.ALERT_LOW_STOCK_THRESHOLD || 50);
    const expiryDays = Number(process.env.ALERT_PROMO_EXPIRY_DAYS || 15);
    const futureLimitStr = getDateStr(expiryDays);

    const [deudoresCriticos, stockBajo, planesPorVencer, entregasAusentes] = await Promise.all([
      Cliente.findAll({
        where: { activo: true, saldo_cuenta_corriente: { [Op.gte]: debtThreshold } },
        attributes: ['id', 'codigo_cliente', 'nombre_completo', 'saldo_cuenta_corriente'],
        order: [['saldo_cuenta_corriente', 'DESC']],
        limit: 5,
      }),
      Producto.findAll({
        where: { activo: true, stock_disponible: { [Op.lte]: lowStockThreshold } },
        attributes: ['id', 'sku', 'nombre', 'stock_disponible'],
        order: [['stock_disponible', 'ASC']],
        limit: 5,
      }),
      PlanPromocion.findAll({
        where: {
          activo: true,
          vigente_hasta: { [Op.between]: [todayStr, futureLimitStr] },
        },
        attributes: ['id', 'tipo', 'nombre', 'vigente_hasta'],
        order: [['vigente_hasta', 'ASC']],
        limit: 5,
      }),
      Entrega.findAll({
        where: {
          estado: { [Op.in]: ['ausente', 'reprogramado'] },
          created_at: { [Op.gte]: sevenDaysAgo },
        },
        include: [{ model: Cliente, as: 'cliente', attributes: ['id', 'nombre_completo'] }],
        order: [['updated_at', 'DESC']],
        limit: 5,
      }),
    ]);

    const envasesPorCliente = [...clientesActivos]
      .sort((a, b) => Number(b.envases_en_comodato || 0) - Number(a.envases_en_comodato || 0))
      .slice(0, 6)
      .map((c) => ({
        nombre: c.nombre_completo.length > 18 ? `${c.nombre_completo.slice(0, 16)}…` : c.nombre_completo,
        envases: Number(c.envases_en_comodato || 0),
        saldo: Math.round(Number(c.saldo_cuenta_corriente || 0)),
      }));

    const stockProductos = productosActivos.map((p) => ({
      nombre: p.nombre.length > 20 ? `${p.nombre.slice(0, 18)}…` : p.nombre,
      sku: p.sku,
      stock: Number(p.stock_disponible || 0),
      umbral: lowStockThreshold,
    }));

    return res.json({
      empresa: config,
      kpis: {
        fechaHoy: todayStr,
        entregasHoyTotal,
        entregasHoyCompletadas,
        recaudacionHoy: Math.round(recaudacionHoy * 100) / 100,
        clientesActivos: clientesActivos.length,
        saldoTotalClientes: Math.round(saldoTotalClientes * 100) / 100,
        envasesEnComodato,
        operariosTotal,
        operariosConectados,
        solicitudesAbiertas,
      },
      series: {
        ultimos7Dias: Object.values(serieMap),
        estadosEntrega: Object.entries(estadosConteo).map(([estado, cantidad]) => ({ estado, cantidad })),
        formasPago: formasPagoSerie.length > 0 ? formasPagoSerie : [{ name: 'SIN PAGOS', value: 0 }],
        envasesPorCliente,
        stockProductos,
      },
      alertas: {
        umbrales: { debtThreshold, lowStockThreshold, expiryDays },
        deudoresCriticos,
        stockBajo,
        planesPorVencer,
        entregasAusentes,
      },
      ultimasSolicitudes,
    });
  } catch (err) {
    console.error('[GET /api/dashboard/resumen Error]:', err);
    return res.status(500).json({ error: 'Error al calcular métricas del dashboard.' });
  }
});

/**
 * POST /api/dashboard/enviar-informe
 * Envía el informe ejecutivo diario por email usando la configuración SMTP.
 */
router.post('/enviar-informe', async (req, res) => {
  try {
    const config = await ConfiguracionEmpresa.findOne();
    const destinatario = req.body.email || config?.email_informes || req.user.email;

    const todayStr = getDateStr(0);
    const [agendasHoy, clientesActivos, operariosConectados, solicitudesPendientes, pagosHoy] = await Promise.all([
      AgendaReparto.findAll({ where: { fecha: todayStr }, include: [{ model: Entrega, as: 'entregas' }] }),
      Cliente.findAll({ where: { activo: true }, attributes: ['saldo_cuenta_corriente'] }),
      Usuario.count({ where: { rol: 'operario', habilitado: true, conectado: true } }),
      SolicitudReclamo.count({ where: { estado: { [Op.in]: ['pendiente', 'en_revision'] } } }),
      MovimientoCuentaCorriente.findAll({
        where: {
          tipo: 'pago',
          fecha_movimiento: {
            [Op.between]: [new Date(`${todayStr}T00:00:00.000Z`), new Date(`${todayStr}T23:59:59.999Z`)],
          },
        },
      }),
    ]);

    let entregasTotales = 0;
    let entregasCompletadas = 0;
    for (const ag of agendasHoy) {
      for (const ent of ag.entregas || []) {
        entregasTotales++;
        if (ent.estado === 'entregado') {
          entregasCompletadas++;
        }
      }
    }
    const recaudacionHoy = pagosHoy.reduce((acc, p) => acc + Number(p.monto || 0), 0);

    const saldoTotalClientes = clientesActivos.reduce((acc, c) => acc + Number(c.saldo_cuenta_corriente || 0), 0);

    const result = await emailService.sendInformeResumen({
      to: destinatario,
      resumen: {
        fecha: todayStr,
        entregasCompletadas,
        entregasTotales,
        recaudacionHoy: recaudacionHoy.toFixed(2),
        operariosConectados,
        solicitudesPendientes,
        saldoTotalClientes: saldoTotalClientes.toFixed(2),
        simbolo: config?.simbolo_moneda || '$',
      },
    });

    return res.json(result);
  } catch (err) {
    console.error('[POST /api/dashboard/enviar-informe Error]:', err);
    return res.status(500).json({ error: err.message || 'Error al enviar el informe por correo.' });
  }
});

module.exports = router;
