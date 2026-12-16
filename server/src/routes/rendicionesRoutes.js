const express = require('express');
const { Op } = require('sequelize');
const { withAudit } = require('../config/sequelize');
const {
  AgendaReparto,
  Entrega,
  Recorrido,
  Usuario,
  RendicionDiaria,
  MovimientoCuentaCorriente,
} = require('../models');
const { requireAuth, requireRole } = require('../middlewares/auth');

const router = express.Router();
router.use(requireAuth, requireRole('sysadmin', 'administrador'));

function summarizeAgendaTotales(agenda, pagosRelacionados = []) {
  const entregas = agenda.entregas || [];
  let efectivoEsperado = 0;
  let transferenciasTotal = 0;
  let mercadopagoTotal = 0;
  let cuentaCorrienteTotal = 0;
  let envasesEntregados = 0;
  let envasesDevueltos = 0;
  let entregasCompletadas = 0;

  const entregaIds = new Set(entregas.map((e) => e.id));

  for (const ent of entregas) {
    if (ent.estado === 'entregado') {
      entregasCompletadas++;
      const cobrado = Number(ent.monto_cobrado || 0);
      const total = Number(ent.monto_total || 0);
      cuentaCorrienteTotal += Math.max(0, total - cobrado);
      envasesEntregados += Number(ent.envases_entregados || 0);
      envasesDevueltos += Number(ent.envases_devueltos || 0);
    }
  }

  for (const pago of pagosRelacionados) {
    const pertenecePorEntrega = pago.entrega_id && entregaIds.has(pago.entrega_id);
    const pagoFecha = pago.fecha_movimiento ? new Date(pago.fecha_movimiento).toISOString().slice(0, 10) : null;
    const pertenecePorOperarioDia =
      !pago.entrega_id && agenda.operario_id && pago.registrado_por_id === agenda.operario_id && pagoFecha === agenda.fecha;

    if (!pertenecePorEntrega && !pertenecePorOperarioDia) continue;

    const monto = Number(pago.monto || 0);
    const fp = pago.forma_pago || 'efectivo';
    if (fp === 'efectivo') efectivoEsperado += monto;
    else if (fp === 'transferencia') transferenciasTotal += monto;
    else if (fp === 'mercadopago') mercadopagoTotal += monto;
  }

  return {
    efectivo_esperado: Math.round(efectivoEsperado * 100) / 100,
    transferencias_total: Math.round(transferenciasTotal * 100) / 100,
    mercadopago_total: Math.round(mercadopagoTotal * 100) / 100,
    cuenta_corriente_total: Math.round(cuentaCorrienteTotal * 100) / 100,
    envases_entregados: envasesEntregados,
    envases_devueltos: envasesDevueltos,
    entregas_completadas: entregasCompletadas,
    entregas_totales: entregas.length,
  };
}

/**
 * GET /api/rendiciones
 * Lista agendas recientes con el resumen calculado de caja/envases y estado de rendición.
 */
router.get('/', async (req, res) => {
  try {
    const agendas = await AgendaReparto.findAll({
      include: [
        { model: Recorrido, as: 'recorrido', attributes: ['id', 'nombre', 'zona'] },
        { model: Usuario, as: 'operario', attributes: ['id', 'nombre_completo', 'email'] },
        { model: Entrega, as: 'entregas' },
        {
          model: RendicionDiaria,
          as: 'rendicion',
          include: [{ model: Usuario, as: 'cerradoPor', attributes: ['id', 'nombre_completo'] }],
        },
      ],
      order: [['fecha', 'DESC'], ['created_at', 'DESC']],
      limit: 30,
    });

    const minDate = agendas.length > 0 ? agendas[agendas.length - 1].fecha : new Date().toISOString().slice(0, 10);
    const pagos = await MovimientoCuentaCorriente.findAll({
      where: {
        tipo: 'pago',
        fecha_movimiento: { [Op.gte]: new Date(`${minDate}T00:00:00.000Z`) },
      },
    });

    const items = agendas.map((ag) => {
      const resumen = summarizeAgendaTotales(ag, pagos);
      return {
        agenda_id: ag.id,
        fecha: ag.fecha,
        estado_agenda: ag.estado,
        recorrido: ag.recorrido,
        operario: ag.operario,
        resumen,
        rendicion: ag.rendicion || null,
      };
    });

    return res.json({ rendiciones: items });
  } catch (err) {
    console.error('[GET /api/rendiciones Error]:', err);
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/rendiciones/cerrar
 * Cierra y audita la rendición diaria de efectivo, cobros digitales y envases de una agenda.
 */
router.post('/cerrar', async (req, res) => {
  try {
    const { agenda_id, efectivo_rendido, observaciones } = req.body;
    const rendidoNum = Number(efectivo_rendido);
    if (!agenda_id || Number.isNaN(rendidoNum) || rendidoNum < 0) {
      return res.status(400).json({ error: 'Debe indicar agenda_id y un monto de efectivo rendido válido (>= 0).' });
    }

    const agenda = await AgendaReparto.findByPk(agenda_id, {
      include: [{ model: Entrega, as: 'entregas' }],
    });
    if (!agenda) {
      return res.status(404).json({ error: 'Agenda no encontrada.' });
    }

    const pagos = await MovimientoCuentaCorriente.findAll({
      where: {
        tipo: 'pago',
        fecha_movimiento: {
          [Op.between]: [new Date(`${agenda.fecha}T00:00:00.000Z`), new Date(`${agenda.fecha}T23:59:59.999Z`)],
        },
      },
    });

    const resumen = summarizeAgendaTotales(agenda, pagos);
    const diferencia = Math.round((rendidoNum - resumen.efectivo_esperado) * 100) / 100;
    const estadoRendicion = Math.abs(diferencia) < 0.01 ? 'rendida' : 'observada';

    const rendicion = await withAudit(
      {
        ...req,
        actionDesc: `Cierre de rendición ${agenda.fecha} (Esperado: $${resumen.efectivo_esperado}, Rendido: $${rendidoNum})`,
      },
      async (transaction) => {
        const existing = await RendicionDiaria.findOne({ where: { agenda_id: agenda.id }, transaction });
        const payload = {
          agenda_id: agenda.id,
          operario_id: agenda.operario_id || null,
          fecha: agenda.fecha,
          efectivo_esperado: resumen.efectivo_esperado,
          efectivo_rendido: rendidoNum,
          diferencia_efectivo: diferencia,
          transferencias_total: resumen.transferencias_total,
          mercadopago_total: resumen.mercadopago_total,
          cuenta_corriente_total: resumen.cuenta_corriente_total,
          envases_entregados: resumen.envases_entregados,
          envases_devueltos: resumen.envases_devueltos,
          estado: estadoRendicion,
          observaciones: observaciones || null,
          cerrado_por_id: req.user.id,
          cerrado_at: new Date(),
        };

        if (existing) {
          await existing.update(payload, { transaction });
          return existing;
        }
        return RendicionDiaria.create(payload, { transaction });
      }
    );

    return res.status(201).json({ rendicion });
  } catch (err) {
    console.error('[POST /api/rendiciones/cerrar Error]:', err);
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
