const express = require('express');
const { withAudit } = require('../config/sequelize');
const {
  Cliente,
  ClienteAsignacion,
  MovimientoCuentaCorriente,
  Usuario,
  ConfiguracionEmpresa,
  PlanPromocion,
} = require('../models');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { evaluateAssignment, todayIsoDate } = require('../services/asignacionService');
const emailService = require('../services/emailService');

const router = express.Router();
router.use(requireAuth, requireRole('sysadmin', 'administrador'));

router.get('/clientes', async (req, res) => {
  const clientes = await Cliente.findAll({
    attributes: [
      'id',
      'codigo_cliente',
      'nombre_completo',
      'telefono',
      'email',
      'direccion',
      'localidad',
      'saldo_cuenta_corriente',
      'envases_en_comodato',
      'activo',
    ],
    order: [['saldo_cuenta_corriente', 'DESC'], ['nombre_completo', 'ASC']],
  });
  return res.json({ clientes });
});

router.get('/clientes/:clienteId/movimientos', async (req, res) => {
  const cliente = await Cliente.findByPk(req.params.clienteId);
  if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado.' });

  const movimientos = await MovimientoCuentaCorriente.findAll({
    where: { cliente_id: cliente.id },
    include: [{ model: Usuario, as: 'registradoPor', attributes: ['id', 'nombre_completo', 'rol'] }],
    order: [['fecha_movimiento', 'DESC'], ['created_at', 'DESC']],
  });

  return res.json({ cliente, movimientos });
});

router.post('/clientes/:clienteId/movimientos', async (req, res) => {
  try {
    const { tipo, monto, forma_pago, comprobante_ref, anotaciones } = req.body;
    const numericMonto = Number(monto);
    if (!tipo || Number.isNaN(numericMonto) || numericMonto <= 0) {
      return res.status(400).json({ error: 'Debe indicar tipo y un monto mayor a cero.' });
    }

    const cliente = await Cliente.findByPk(req.params.clienteId);
    if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado.' });

    const delta = ['pago', 'ajuste_credito'].includes(tipo) ? -numericMonto : numericMonto;

    const result = await withAudit(
      { ...req, actionDesc: `Movimiento Cta Cte (${tipo} $${numericMonto}) para ${cliente.nombre_completo}` },
      async (transaction) => {
        const mov = await MovimientoCuentaCorriente.create(
          {
            cliente_id: cliente.id,
            tipo,
            monto: numericMonto,
            forma_pago: forma_pago || null,
            comprobante_ref: comprobante_ref || null,
            anotaciones: anotaciones || null,
            registrado_por_id: req.user.id,
            fecha_movimiento: new Date(),
          },
          { transaction }
        );

        const nuevoSaldo = Math.round((Number(cliente.saldo_cuenta_corriente || 0) + delta) * 100) / 100;
        await cliente.update({ saldo_cuenta_corriente: nuevoSaldo }, { transaction });
        return { mov, nuevoSaldo };
      }
    );

    return res.status(201).json({
      movimiento: result.mov,
      saldo_actualizado: result.nuevoSaldo,
    });
  } catch (err) {
    console.error('[POST CuentaCorriente Error]:', err);
    return res.status(500).json({ error: err.message });
  }
});

router.post('/clientes/:clienteId/enviar-resumen', async (req, res) => {
  try {
    const cliente = await Cliente.findByPk(req.params.clienteId);
    if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado.' });

    const movimientos = await MovimientoCuentaCorriente.findAll({
      where: { cliente_id: cliente.id },
      order: [['fecha_movimiento', 'DESC']],
      limit: 20,
    });
    const config = await ConfiguracionEmpresa.findOne();

    const result = await emailService.sendEstadoCuentaCliente({
      cliente,
      movimientos,
      simbolo: config?.simbolo_moneda || '$',
    });

    return res.json(result);
  } catch (err) {
    return res.status(400).json({ error: err.message || 'No se pudo enviar el estado de cuenta.' });
  }
});

/**
 * POST /api/cuenta-corriente/facturar-abonos
 * Genera el cargo mensual del plan asignado a cada cliente activo evitando duplicados por período.
 */
router.post('/facturar-abonos', async (req, res) => {
  try {
    const periodo = String(req.body.periodo || new Date().toISOString().slice(0, 7)).trim();
    if (!/^\d{4}-\d{2}$/.test(periodo)) {
      return res.status(400).json({ error: 'Formato de período inválido. Use AAAA-MM (ej: 2026-12).' });
    }

    const today = todayIsoDate();
    const refDateStr = today.startsWith(periodo) ? today : `${periodo}-01`;
    const refCodigoFallback = `ABONO-${periodo}`;
    const clientes = await Cliente.findAll({
      where: { activo: true },
      include: [
        { model: PlanPromocion, as: 'plan' },
        {
          model: ClienteAsignacion,
          as: 'asignaciones',
          include: [{ model: PlanPromocion, as: 'plan' }],
        },
      ],
    });

    const summary = await withAudit(
      { ...req, actionDesc: `Facturación masiva de abonos período ${periodo}` },
      async (transaction) => {
        let facturados = 0;
        let omitidos = 0;
        let montoTotal = 0;

        for (const cli of clientes) {
          const asignaciones = cli.asignaciones || [];

          if (asignaciones.length > 0) {
            const planesActivos = asignaciones.filter(
              (a) =>
                a.tipo === 'plan' &&
                a.plan &&
                a.plan.tipo === 'plan' &&
                Number(a.plan.precio) > 0 &&
                evaluateAssignment(a, refDateStr).estado_efectivo === 'activo'
            );

            let saldoAcumulado = Number(cli.saldo_cuenta_corriente || 0);
            let huboFacturacionCliente = false;

            for (const asig of planesActivos) {
              const refAsig = `ABONO-${periodo}-${asig.id.slice(0, 8)}`;
              const yaFacturado = await MovimientoCuentaCorriente.findOne({
                where: { cliente_id: cli.id, comprobante_ref: refAsig },
                transaction,
              });
              if (yaFacturado) {
                omitidos++;
                continue;
              }

              const cant = Math.max(1, Number(asig.cantidad || 1));
              const precio = Math.round(Number(asig.plan.precio) * cant * 100) / 100;
              await MovimientoCuentaCorriente.create(
                {
                  cliente_id: cli.id,
                  tipo: 'cargo',
                  monto: precio,
                  comprobante_ref: refAsig,
                  anotaciones: `Abono mensual ${periodo} - ${asig.plan.nombre}${cant > 1 ? ` x${cant}` : ''}`,
                  registrado_por_id: req.user.id,
                  fecha_movimiento: new Date(),
                },
                { transaction }
              );

              saldoAcumulado = Math.round((saldoAcumulado + precio) * 100) / 100;
              huboFacturacionCliente = true;
              facturados++;
              montoTotal += precio;
            }

            if (huboFacturacionCliente) {
              await cli.update({ saldo_cuenta_corriente: saldoAcumulado }, { transaction });
            }
            continue;
          }

          if (!cli.plan || !cli.plan.activo || cli.plan.tipo !== 'plan' || Number(cli.plan.precio) <= 0) {
            continue;
          }

          const yaFacturado = await MovimientoCuentaCorriente.findOne({
            where: { cliente_id: cli.id, comprobante_ref: refCodigoFallback },
            transaction,
          });
          if (yaFacturado) {
            omitidos++;
            continue;
          }

          const precio = Number(cli.plan.precio);
          await MovimientoCuentaCorriente.create(
            {
              cliente_id: cli.id,
              tipo: 'cargo',
              monto: precio,
              comprobante_ref: refCodigoFallback,
              anotaciones: `Abono mensual ${periodo} - ${cli.plan.nombre}`,
              registrado_por_id: req.user.id,
              fecha_movimiento: new Date(),
            },
            { transaction }
          );

          const nuevoSaldo = Math.round((Number(cli.saldo_cuenta_corriente || 0) + precio) * 100) / 100;
          await cli.update({ saldo_cuenta_corriente: nuevoSaldo }, { transaction });
          facturados++;
          montoTotal += precio;
        }

        return { periodo, facturados, omitidos, montoTotal: Math.round(montoTotal * 100) / 100 };
      }
    );

    return res.json({
      message: `Facturación ${periodo} completada: ${summary.facturados} clientes facturados (${summary.omitidos} ya tenían el período facturado).`,
      ...summary,
    });
  } catch (err) {
    console.error('[POST /api/cuenta-corriente/facturar-abonos Error]:', err);
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
