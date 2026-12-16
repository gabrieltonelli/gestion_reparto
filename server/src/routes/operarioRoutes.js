const express = require('express');
const { Op } = require('sequelize');
const { withAudit } = require('../config/sequelize');
const {
  AgendaReparto,
  Entrega,
  Cliente,
  Recorrido,
  RecorridoOperario,
  PuntoDespacho,
  Producto,
  MovimientoCuentaCorriente,
  SolicitudReclamo,
  UbicacionOperario,
  Usuario,
  ConfiguracionEmpresa,
} = require('../models');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { haversineMeters } = require('../utils/geo');
const { sendPushToRoles } = require('../services/pushService');

const router = express.Router();

/**
 * GET /api/operario/live
 * Visor en tiempo real para Gestión (SysAdmin y Administradores).
 */
router.get('/live', requireAuth, requireRole('sysadmin', 'administrador'), async (req, res) => {
  try {
    const todayStr = new Date().toISOString().slice(0, 10);
    const [operarios, puntosDespacho, agendasHoy] = await Promise.all([
      Usuario.findAll({
        where: { rol: 'operario' },
        attributes: [
          'id',
          'nombre_completo',
          'email',
          'telefono',
          'vehiculo_info',
          'habilitado',
          'geolocalizacion_habilitada',
          'conectado',
          'ultima_lat',
          'ultima_lng',
          'ultima_precision_m',
          'ultima_conexion_at',
        ],
        order: [['conectado', 'DESC'], ['nombre_completo', 'ASC']],
      }),
      PuntoDespacho.findAll({ where: { activo: true } }),
      AgendaReparto.findAll({
        where: { fecha: todayStr },
        include: [
          { model: Recorrido, as: 'recorrido', attributes: ['id', 'nombre', 'color_hex'] },
          {
            model: Entrega,
            as: 'entregas',
            include: [{ model: Cliente, as: 'cliente', attributes: ['id', 'nombre_completo', 'direccion', 'lat', 'lng'] }],
          },
        ],
      }),
    ]);

    return res.json({
      operarios,
      puntosDespacho,
      agendasHoy,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Rutas exclusivas del Operario (y SysAdmin para pruebas)
router.use(requireAuth, requireRole('operario', 'sysadmin', 'administrador'));

/**
 * GET /api/operario/mi-jornada
 * Devuelve recorridos asignados (M:N), agenda del día y entregas del operario autenticado.
 */
router.get('/mi-jornada', async (req, res) => {
  try {
    const fecha = req.query.fecha || new Date().toISOString().slice(0, 10);
    const operarioId = req.query.operarioId && req.user.rol !== 'operario' ? req.query.operarioId : req.user.id;

    // Recorridos asignados vía tabla intermedia M:N
    const asignaciones = await RecorridoOperario.findAll({
      where: { operario_id: operarioId },
      include: [{ model: Recorrido, as: 'recorrido', include: [{ model: PuntoDespacho, as: 'puntoDespacho' }] }],
    });

    const recorridoIds = asignaciones.map((a) => a.recorrido_id);

    const agendas = await AgendaReparto.findAll({
      where: {
        fecha,
        [Op.or]: [
          { operario_id: operarioId },
          ...(recorridoIds.length > 0 ? [{ recorrido_id: { [Op.in]: recorridoIds } }] : []),
        ],
      },
      include: [
        { model: Recorrido, as: 'recorrido', attributes: ['id', 'nombre', 'zona', 'color_hex'] },
        { model: PuntoDespacho, as: 'puntoDespacho' },
        {
          model: Entrega,
          as: 'entregas',
          include: [{ model: Cliente, as: 'cliente' }],
        },
      ],
      order: [
        ['hora_inicio', 'ASC'],
        [{ model: Entrega, as: 'entregas' }, 'orden', 'ASC'],
      ],
    });

    const startOfDay = new Date(`${fecha}T00:00:00.000Z`);
    const endOfDay = new Date(`${fecha}T23:59:59.999Z`);

    const [productos, clientes, config, pagosDelDia] = await Promise.all([
      Producto.findAll({ where: { activo: true }, order: [['nombre', 'ASC']] }),
      Cliente.findAll({ where: { activo: true }, order: [['nombre_completo', 'ASC']] }),
      ConfiguracionEmpresa.findOne(),
      MovimientoCuentaCorriente.findAll({
        where: {
          tipo: 'pago',
          registrado_por_id: operarioId,
          fecha_movimiento: { [Op.between]: [startOfDay, endOfDay] },
        },
      }),
    ]);

    // Hoja de Carga del vehículo y Resumen de Caja del operario en la jornada
    // (El cobro es un evento aparte: la caja real se calcula desde los movimientos de pago del día)
    const cargaMap = {};
    const resumenCaja = {
      efectivo: 0,
      transferencia: 0,
      mercadopago: 0,
      otros: 0,
      cuenta_corriente: 0,
      cantidad_cobros: 0,
      envases_entregados: 0,
      envases_devueltos: 0,
      entregas_completadas: 0,
      entregas_totales: 0,
    };

    for (const ag of agendas) {
      for (const ent of ag.entregas || []) {
        resumenCaja.entregas_totales++;
        const items = Array.isArray(ent.detalle_items) ? ent.detalle_items : [];
        for (const item of items) {
          const key = item.producto_id || item.nombre;
          if (!key) continue;
          if (!cargaMap[key]) {
            cargaMap[key] = { nombre: item.nombre || 'Producto', cantidad_total: 0, cantidad_pendiente: 0 };
          }
          const qty = Number(item.cantidad || 0);
          cargaMap[key].cantidad_total += qty;
          if (ent.estado !== 'entregado') {
            cargaMap[key].cantidad_pendiente += qty;
          }
        }

        if (ent.estado === 'entregado') {
          resumenCaja.entregas_completadas++;
          const pendienteEntrega = Math.max(0, Number(ent.monto_total || 0) - Number(ent.monto_cobrado || 0));
          resumenCaja.cuenta_corriente += pendienteEntrega;
          resumenCaja.envases_entregados += Number(ent.envases_entregados || 0);
          resumenCaja.envases_devueltos += Number(ent.envases_devueltos || 0);
        }
      }
    }

    for (const pago of pagosDelDia) {
      const monto = Number(pago.monto || 0);
      if (monto <= 0) continue;
      resumenCaja.cantidad_cobros++;
      const fp = pago.forma_pago || 'efectivo';
      if (fp === 'efectivo') resumenCaja.efectivo += monto;
      else if (fp === 'transferencia') resumenCaja.transferencia += monto;
      else if (fp === 'mercadopago') resumenCaja.mercadopago += monto;
      else resumenCaja.otros += monto;
    }

    return res.json({
      fecha,
      geolocalizacion_habilitada: req.user.geolocalizacion_habilitada,
      recorridosAsignados: asignaciones.map((a) => ({
        ...a.recorrido?.toJSON(),
        es_titular: a.es_titular,
      })),
      agendas,
      productos,
      clientes,
      config,
      resumenCarga: Object.values(cargaMap),
      resumenCaja,
    });
  } catch (err) {
    console.error('[GET /api/operario/mi-jornada Error]:', err);
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/operario/ubicacion
 * Recibe coordenadas GPS en tiempo real del operario.
 * Respeta el flag `geolocalizacion_habilitada` configurado desde Gestión.
 */
router.post('/ubicacion', async (req, res) => {
  try {
    if (!req.user.geolocalizacion_habilitada) {
      return res.status(403).json({
        error: 'El envío de geolocalización está deshabilitado para su usuario por Administración.',
        code: 'GEOLOCATION_DISABLED',
      });
    }

    const { lat, lng, precision_m, velocidad_kmh, agenda_id } = req.body;
    if (lat === undefined || lng === undefined) {
      return res.status(400).json({ error: 'Latitud y longitud requeridas.' });
    }

    await UbicacionOperario.create({
      operario_id: req.user.id,
      agenda_id: agenda_id || null,
      lat: Number(lat),
      lng: Number(lng),
      precision_m: precision_m ? Number(precision_m) : null,
      velocidad_kmh: velocidad_kmh ? Number(velocidad_kmh) : null,
      registrado_at: new Date(),
    });

    await Usuario.update(
      {
        conectado: true,
        ultima_lat: Number(lat),
        ultima_lng: Number(lng),
        ultima_precision_m: precision_m ? Number(precision_m) : null,
        ultima_conexion_at: new Date(),
      },
      { where: { id: req.user.id } }
    );

    return res.json({ ok: true, timestamp: new Date().toISOString() });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/operario/entregas/:id/registrar
 * Registra el estado de la entrega (entregado/ausente/reprogramado), cobro, envases y cuenta corriente.
 */
router.post('/entregas/:id/registrar', async (req, res) => {
  try {
    const entrega = await Entrega.findByPk(req.params.id, {
      include: [{ model: Cliente, as: 'cliente' }],
    });
    if (!entrega) return res.status(404).json({ error: 'Entrega no encontrada.' });

    const {
      estado = 'entregado',
      monto_total,
      registrar_cobro,
      monto_cobrado = 0,
      forma_pago,
      comprobante_ref,
      anotaciones_cobro,
      envases_entregados = 0,
      envases_devueltos = 0,
      lat_entrega,
      lng_entrega,
      anotaciones,
      detalle_items,
      firma_cliente_dataurl,
    } = req.body;

    const cliente = entrega.cliente;
    let distanciaM = null;
    if (lat_entrega && lng_entrega && cliente?.lat && cliente?.lng) {
      distanciaM = haversineMeters(lat_entrega, lng_entrega, cliente.lat, cliente.lng);
    }

    const totalNum = monto_total !== undefined ? Number(monto_total) : Number(entrega.monto_total || 0);
    // El cobro durante la entrega es estrictamente opcional: si no se habilita `registrar_cobro`, no se registra pago
    const shouldRegisterPayment =
      registrar_cobro !== undefined
        ? Boolean(registrar_cobro) && Number(monto_cobrado) > 0
        : Number(monto_cobrado) > 0 && forma_pago !== 'cuenta_corriente';
    const cobradoNum = shouldRegisterPayment ? Number(monto_cobrado) : 0;
    const formaPagoFinal = shouldRegisterPayment ? forma_pago || 'efectivo' : null;
    const wasAlreadyDelivered = entrega.estado === 'entregado';
    const numeroRecibo =
      entrega.numero_recibo ||
      (estado === 'entregado' ? `REC-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}` : null);

    const updated = await withAudit(
      { ...req, actionDesc: `Registro de entrega (${estado}) para ${cliente?.nombre_completo}` },
      async (transaction) => {
        const itemsFinal = Array.isArray(detalle_items) ? detalle_items : entrega.detalle_items;

        await entrega.update(
          {
            estado,
            operario_id: req.user.id,
            monto_total: totalNum,
            monto_cobrado: wasAlreadyDelivered ? Number(entrega.monto_cobrado || 0) + cobradoNum : cobradoNum,
            forma_pago: formaPagoFinal || entrega.forma_pago || null,
            envases_entregados: Number(envases_entregados || 0),
            envases_devueltos: Number(envases_devueltos || 0),
            lat_entrega: lat_entrega ? Number(lat_entrega) : null,
            lng_entrega: lng_entrega ? Number(lng_entrega) : null,
            distancia_destino_m: distanciaM,
            anotaciones: anotaciones || entrega.anotaciones,
            detalle_items: itemsFinal,
            numero_recibo: numeroRecibo,
            firma_cliente_dataurl: firma_cliente_dataurl || entrega.firma_cliente_dataurl,
            entregado_at: estado === 'entregado' ? new Date() : null,
          },
          { transaction }
        );

        if (estado === 'entregado' && !wasAlreadyDelivered) {
          // Descontar stock de productos incluidos en la entrega
          for (const item of Array.isArray(itemsFinal) ? itemsFinal : []) {
            if (item.producto_id && Number(item.cantidad) > 0) {
              const prod = await Producto.findByPk(item.producto_id, { transaction });
              if (prod) {
                await prod.update(
                  { stock_disponible: Math.max(0, Number(prod.stock_disponible || 0) - Number(item.cantidad)) },
                  { transaction }
                );
              }
            }
          }
        }

        if (estado === 'entregado' && cliente) {
          let deltaSaldo = 0;
          if (!wasAlreadyDelivered && totalNum > 0) {
            await MovimientoCuentaCorriente.create(
              {
                cliente_id: cliente.id,
                entrega_id: entrega.id,
                tipo: 'cargo',
                monto: totalNum,
                anotaciones: anotaciones || 'Cargo por entrega en reparto',
                registrado_por_id: req.user.id,
                fecha_movimiento: new Date(),
              },
              { transaction }
            );
            deltaSaldo += totalNum;
          }

          if (cobradoNum > 0) {
            await MovimientoCuentaCorriente.create(
              {
                cliente_id: cliente.id,
                entrega_id: entrega.id,
                tipo: 'pago',
                monto: cobradoNum,
                forma_pago: formaPagoFinal,
                comprobante_ref: comprobante_ref || null,
                anotaciones: anotaciones_cobro || anotaciones || 'Cobro opcional registrado durante la entrega',
                registrado_por_id: req.user.id,
                fecha_movimiento: new Date(),
              },
              { transaction }
            );
            deltaSaldo -= cobradoNum;
          }

          const deltaEnvases = wasAlreadyDelivered
            ? 0
            : Number(envases_entregados || 0) - Number(envases_devueltos || 0);
          await cliente.update(
            {
              saldo_cuenta_corriente: Math.round((Number(cliente.saldo_cuenta_corriente || 0) + deltaSaldo) * 100) / 100,
              envases_en_comodato: Math.max(0, Number(cliente.envases_en_comodato || 0) + deltaEnvases),
            },
            { transaction }
          );
        }

        // Actualizar estado de la agenda si todas las paradas finalizaron
        const restantes = await Entrega.count({
          where: { agenda_id: entrega.agenda_id, estado: { [Op.in]: ['pendiente', 'en_camino'] } },
          transaction,
        });
        await AgendaReparto.update(
          { estado: restantes === 0 ? 'completada' : 'en_curso' },
          { where: { id: entrega.agenda_id }, transaction }
        );

        return entrega;
      }
    );

    return res.json({
      entrega: updated,
      distancia_destino_m: distanciaM,
      cobro_registrado: cobradoNum > 0,
      monto_cobrado: cobradoNum,
    });
  } catch (err) {
    console.error('[POST /api/operario/entregas/:id/registrar Error]:', err);
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/operario/pagos
 * Registro directo de un pago de cliente con anotaciones desde la App de Operario.
 */
router.post('/pagos', async (req, res) => {
  try {
    const { cliente_id, monto, forma_pago = 'efectivo', comprobante_ref, anotaciones } = req.body;
    const montoNum = Number(monto);
    if (!cliente_id || Number.isNaN(montoNum) || montoNum <= 0) {
      return res.status(400).json({ error: 'Seleccione cliente y un monto válido.' });
    }

    const cliente = await Cliente.findByPk(cliente_id);
    if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado.' });

    const resPago = await withAudit(
      { ...req, actionDesc: `Cobro en calle de $${montoNum} a ${cliente.nombre_completo}` },
      async (transaction) => {
        const mov = await MovimientoCuentaCorriente.create(
          {
            cliente_id: cliente.id,
            tipo: 'pago',
            monto: montoNum,
            forma_pago,
            comprobante_ref: comprobante_ref || null,
            anotaciones: anotaciones || 'Pago registrado desde App Operario',
            registrado_por_id: req.user.id,
            fecha_movimiento: new Date(),
          },
          { transaction }
        );

        const nuevoSaldo = Math.round((Number(cliente.saldo_cuenta_corriente || 0) - montoNum) * 100) / 100;
        await cliente.update({ saldo_cuenta_corriente: nuevoSaldo }, { transaction });
        return { mov, nuevoSaldo };
      }
    );

    return res.status(201).json(resPago);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/operario/solicitudes
 * Permite al operario registrar un reclamo o pedido especial en nombre de un cliente.
 */
router.post('/solicitudes', async (req, res) => {
  try {
    const { cliente_id, tipo = 'reclamo', prioridad = 'media', titulo, descripcion } = req.body;
    if (!cliente_id || !titulo || !descripcion) {
      return res.status(400).json({ error: 'Cliente, título y descripción son obligatorios.' });
    }

    const cliente = await Cliente.findByPk(cliente_id);
    if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado.' });

    const ticket = `SOL-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
    const created = await withAudit(
      { ...req, actionDesc: `Alta solicitud (${tipo}) desde App Operario` },
      async (transaction) => {
        return SolicitudReclamo.create(
          {
            numero_ticket: ticket,
            cliente_id: cliente.id,
            origen: 'operario',
            tipo,
            prioridad,
            estado: 'pendiente',
            titulo,
            descripcion,
            registrado_por_id: req.user.id,
          },
          { transaction }
        );
      }
    );

    sendPushToRoles(['sysadmin', 'administrador'], {
      title: `Nuevo ${tipo} registrado por operario`,
      body: `${cliente.nombre_completo}: ${titulo}`,
      url: '/gestion/solicitudes',
    }).catch(() => {});

    return res.status(201).json({ solicitud: created });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
