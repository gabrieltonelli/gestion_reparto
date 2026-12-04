const express = require('express');
const { withAudit } = require('../config/sequelize');
const { Cliente, Producto, PlanPromocion, SolicitudReclamo, ConfiguracionEmpresa } = require('../models');
const { sendPushToRoles } = require('../services/pushService');

const router = express.Router();

/**
 * GET /api/public/cliente/:qrToken
 * Identifica unívocamente al cliente mediante su QR único.
 * SEGURIDAD: Nunca expone saldos de cuenta corriente, pagos ni datos internos sensibles.
 */
router.get('/cliente/:qrToken', async (req, res) => {
  try {
    const cliente = await Cliente.findOne({
      where: { qr_token: req.params.qrToken, activo: true },
      attributes: [
        'id',
        'codigo_cliente',
        'nombre_completo',
        'direccion',
        'localidad',
        'piso_depto',
        'dia_reparto_preferido',
        'frecuencia_visita',
      ],
    });

    if (!cliente) {
      return res.status(404).json({ error: 'Código QR inválido o cliente inactivo.' });
    }

    const [empresa, productos, promociones, misSolicitudes] = await Promise.all([
      ConfiguracionEmpresa.findOne({ attributes: ['nombre_empresa', 'tipo_servicio', 'simbolo_moneda'] }),
      Producto.findAll({
        where: { activo: true },
        attributes: ['id', 'nombre', 'descripcion', 'unidad_medida', 'precio_unitario'],
        order: [['nombre', 'ASC']],
      }),
      PlanPromocion.findAll({
        where: { activo: true, tipo: 'promocion' },
        attributes: ['id', 'nombre', 'descripcion', 'precio', 'descuento_porcentaje', 'vigente_hasta'],
      }),
      SolicitudReclamo.findAll({
        where: { cliente_id: cliente.id },
        attributes: ['id', 'numero_ticket', 'tipo', 'titulo', 'estado', 'respuesta_gestion', 'created_at'],
        order: [['created_at', 'DESC']],
        limit: 5,
      }),
    ]);

    return res.json({
      cliente,
      empresa,
      productos,
      promociones,
      misSolicitudes,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Error al consultar información del cliente.' });
  }
});

/**
 * POST /api/public/cliente/:qrToken/solicitudes
 * Recibe pedidos personalizados, reclamos o solicitudes de cambio de domicilio desde la App Cliente QR.
 */
router.post('/cliente/:qrToken/solicitudes', async (req, res) => {
  try {
    const cliente = await Cliente.findOne({ where: { qr_token: req.params.qrToken, activo: true } });
    if (!cliente) {
      return res.status(404).json({ error: 'Código QR inválido o cliente inactivo.' });
    }

    const { tipo, titulo, descripcion, datos_extra = {} } = req.body;
    const allowedTypes = ['pedido_especial', 'reclamo', 'cambio_domicilio', 'consulta'];
    if (!allowedTypes.includes(tipo)) {
      return res.status(400).json({ error: 'Tipo de solicitud no válido.' });
    }
    if (!titulo || !descripcion) {
      return res.status(400).json({ error: 'Complete el asunto y el detalle de su solicitud.' });
    }

    const numeroTicket = `QR-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
    const created = await withAudit(
      {
        email: cliente.email || `${cliente.codigo_cliente}@cliente.qr`,
        rol: 'cliente_qr',
        ip: req.ip,
        actionDesc: `Solicitud desde App Cliente QR (${tipo}) - ${cliente.codigo_cliente}`,
      },
      async (transaction) => {
        return SolicitudReclamo.create(
          {
            numero_ticket: numeroTicket,
            cliente_id: cliente.id,
            origen: 'cliente_qr',
            tipo,
            estado: 'pendiente',
            prioridad: tipo === 'reclamo' ? 'alta' : 'media',
            titulo: String(titulo).trim(),
            descripcion: String(descripcion).trim(),
            datos_extra,
          },
          { transaction }
        );
      }
    );

    sendPushToRoles(['sysadmin', 'administrador'], {
      title: `Nueva solicitud QR (${tipo.replace('_', ' ')})`,
      body: `${cliente.nombre_completo}: ${titulo}`,
      url: '/gestion/solicitudes',
      tag: `qr-${created.id}`,
    }).catch(() => {});

    return res.status(201).json({
      message: '¡Tu solicitud fue recibida correctamente!',
      ticket: created.numero_ticket,
      solicitud: {
        id: created.id,
        numero_ticket: created.numero_ticket,
        tipo: created.tipo,
        estado: created.estado,
        created_at: created.created_at,
      },
    });
  } catch (err) {
    console.error('[POST /api/public/cliente/:qrToken/solicitudes Error]:', err);
    return res.status(500).json({ error: 'Error al registrar su solicitud.' });
  }
});

module.exports = router;
