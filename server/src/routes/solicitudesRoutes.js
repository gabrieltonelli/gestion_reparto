const express = require('express');
const { withAudit } = require('../config/sequelize');
const { SolicitudReclamo, Cliente, Usuario } = require('../models');
const { requireAuth, requireRole } = require('../middlewares/auth');

const router = express.Router();
router.use(requireAuth, requireRole('sysadmin', 'administrador'));

router.get('/', async (req, res) => {
  const { estado, tipo, origen } = req.query;
  const where = {};
  if (estado) where.estado = estado;
  if (tipo) where.tipo = tipo;
  if (origen) where.origen = origen;

  const solicitudes = await SolicitudReclamo.findAll({
    where,
    include: [
      { model: Cliente, as: 'cliente', attributes: ['id', 'codigo_cliente', 'nombre_completo', 'direccion', 'localidad', 'telefono'] },
      { model: Usuario, as: 'registradoPor', attributes: ['id', 'nombre_completo', 'rol'] },
    ],
    order: [['created_at', 'DESC']],
  });

  return res.json({ solicitudes });
});

router.patch('/:id', async (req, res) => {
  try {
    const sol = await SolicitudReclamo.findByPk(req.params.id, {
      include: [{ model: Cliente, as: 'cliente' }],
    });
    if (!sol) return res.status(404).json({ error: 'Solicitud no encontrada.' });

    const { estado, respuesta_gestion, aplicar_cambio_domicilio } = req.body;

    await withAudit(
      { ...req, actionDesc: `Gestión de ticket ${sol.numero_ticket} -> ${estado || sol.estado}` },
      async (transaction) => {
        const updateData = {};
        if (estado) {
          updateData.estado = estado;
          if (estado === 'resuelto') updateData.resuelto_at = new Date();
        }
        if (respuesta_gestion !== undefined) {
          updateData.respuesta_gestion = respuesta_gestion;
        }
        await sol.update(updateData, { transaction });

        // Si es cambio de domicilio y se aprueba aplicarlo automáticamente al cliente
        if (aplicar_cambio_domicilio && sol.tipo === 'cambio_domicilio' && sol.cliente) {
          const extra = sol.datos_extra || {};
          await sol.cliente.update(
            {
              direccion: extra.nueva_direccion || sol.cliente.direccion,
              localidad: extra.nueva_localidad || sol.cliente.localidad,
              piso_depto: extra.nuevo_piso_depto || sol.cliente.piso_depto,
              lat: extra.nueva_lat ? Number(extra.nueva_lat) : sol.cliente.lat,
              lng: extra.nueva_lng ? Number(extra.nueva_lng) : sol.cliente.lng,
            },
            { transaction }
          );
        }
      }
    );

    return res.json({ solicitud: sol });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
