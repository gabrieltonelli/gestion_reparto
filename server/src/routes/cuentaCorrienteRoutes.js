const express = require('express');
const { withAudit } = require('../config/sequelize');
const {
  Cliente,
  MovimientoCuentaCorriente,
  Usuario,
  ConfiguracionEmpresa,
} = require('../models');
const { requireAuth, requireRole } = require('../middlewares/auth');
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

module.exports = router;
