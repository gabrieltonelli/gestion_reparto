const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { sequelize, withAudit } = require('../config/sequelize');
const {
  Usuario,
  Recorrido,
  RecorridoCliente,
  AgendaReparto,
  Entrega,
  Cliente,
  Producto,
  MovimientoCuentaCorriente,
} = require('../models');

function getIsoDateOffset(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function getDateAtOffset(daysOffset, hour = 11) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hour, 15, 0, 0);
  return d;
}

async function seedDemoData() {
  try {
    await sequelize.authenticate();
    console.log('[SeedDemo] Conectado a la base de datos.');

    const [operarios, adminUser, recorridos, clientes, productos] = await Promise.all([
      Usuario.findAll({ where: { rol: 'operario', habilitado: true }, order: [['email', 'ASC']] }),
      Usuario.findOne({ where: { rol: 'administrador', habilitado: true } }),
      Recorrido.findAll({
        where: { activo: true },
        include: [{ model: RecorridoCliente, as: 'paradas' }],
        order: [['nombre', 'ASC']],
      }),
      Cliente.findAll({ where: { activo: true }, order: [['codigo_cliente', 'ASC']] }),
      Producto.findAll({ where: { activo: true }, order: [['precio_unitario', 'ASC']] }),
    ]);

    if (recorridos.length === 0 || clientes.length === 0 || productos.length === 0) {
      throw new Error('La base debe tener al menos recorridos, clientes y productos (ejecutá npm run migrate primero).');
    }

    const formasPagoCycle = ['efectivo', 'transferencia', 'mercadopago', 'tarjeta', 'efectivo', 'transferencia'];
    const registeredBy = adminUser?.id || operarios[0]?.id;

    let agendasCreadas = 0;
    let entregasCreadas = 0;
    let pagosCreados = 0;

    await withAudit(
      {
        userId: registeredBy,
        email: adminUser?.email || 'sistema@entregas.local',
        rol: adminUser?.rol || 'sistema',
        ip: '127.0.0.1',
        actionDesc: 'Poblamiento de datos demo para gráficas y tablero de últimos 7 días',
      },
      async (transaction) => {
        for (let offset = -6; offset <= 0; offset++) {
          const fechaStr = getIsoDateOffset(offset);
          const existingDayCount = await AgendaReparto.count({ where: { fecha: fechaStr }, transaction });

          if (existingDayCount === 0) {
            // Seleccionamos 1 o 2 recorridos según el día
            const dayRecorridos = offset % 2 === 0 ? recorridos.slice(0, 2) : [recorridos[0]];

            for (let rIdx = 0; rIdx < dayRecorridos.length; rIdx++) {
              const rec = dayRecorridos[rIdx];
              const op = operarios[(Math.abs(offset) + rIdx) % operarios.length];
              const paradas = [...(rec.paradas || [])].sort((a, b) => a.orden - b.orden);
              const targetParadas = paradas.length > 0 ? paradas : clientes.slice(0, 4).map((c, idx) => ({ cliente_id: c.id, orden: idx + 1 }));

              const esHoy = offset === 0;
              const agenda = await AgendaReparto.create(
                {
                  fecha: fechaStr,
                  recorrido_id: rec.id,
                  operario_id: op?.id || null,
                  punto_despacho_id: rec.punto_despacho_id || null,
                  estado: esHoy ? 'en_curso' : 'completada',
                  hora_inicio: '08:00',
                  hora_fin: '13:30',
                  observaciones: `Jornada de reparto ${fechaStr} (${rec.nombre})`,
                },
                { transaction }
              );
              agendasCreadas++;

              for (let pIdx = 0; pIdx < targetParadas.length; pIdx++) {
                const parada = targetParadas[pIdx];
                const prod = productos[(Math.abs(offset) + pIdx + rIdx) % productos.length];
                const cantidad = ((pIdx + Math.abs(offset)) % 3) + 1;
                const precioUnit = Number(prod.precio_unitario || 4500);
                const montoTotal = Math.round(cantidad * precioUnit * 100) / 100;

                let estadoEntrega = 'entregado';
                if (esHoy && pIdx >= 2) {
                  estadoEntrega = 'pendiente';
                } else if (!esHoy && offset === -1 && pIdx === targetParadas.length - 1) {
                  estadoEntrega = 'ausente';
                }

                const formaPago = formasPagoCycle[(Math.abs(offset) + pIdx + rIdx) % formasPagoCycle.length];
                const fueCobrada = estadoEntrega === 'entregado' && (pIdx % 3 !== 2);
                const montoCobrado = fueCobrada ? montoTotal : 0;

                const entrega = await Entrega.create(
                  {
                    agenda_id: agenda.id,
                    cliente_id: parada.cliente_id,
                    operario_id: op?.id || null,
                    orden: parada.orden || pIdx + 1,
                    estado: estadoEntrega,
                    detalle_items: [
                      {
                        producto_id: prod.id,
                        nombre: prod.nombre,
                        cantidad,
                        precio_unitario: precioUnit,
                      },
                    ],
                    envases_entregados: estadoEntrega === 'entregado' && prod.es_retornable ? cantidad : 0,
                    envases_devueltos: estadoEntrega === 'entregado' && prod.es_retornable ? Math.max(0, cantidad - 1) : 0,
                    monto_total: montoTotal,
                    monto_cobrado: montoCobrado,
                    forma_pago: estadoEntrega === 'entregado' ? (fueCobrada ? formaPago : 'cuenta_corriente') : null,
                    numero_recibo: estadoEntrega === 'entregado' ? `REC-${fechaStr.replace(/-/g, '')}-${rIdx + 1}${pIdx + 1}` : null,
                    entregado_at: estadoEntrega === 'entregado' ? getDateAtOffset(offset, 9 + pIdx) : null,
                    anotaciones:
                      estadoEntrega === 'ausente'
                        ? 'Cliente ausente al momento de la visita demo'
                        : estadoEntrega === 'entregado'
                        ? 'Entrega demo verificada'
                        : 'Parada pendiente para demostración en calle',
                  },
                  { transaction }
                );
                entregasCreadas++;

                if (fueCobrada && montoCobrado > 0) {
                  const refCode = `DEMO-PAGO-${fechaStr}-${rIdx + 1}-${pIdx + 1}`;
                  const existsPay = await MovimientoCuentaCorriente.findOne({
                    where: { comprobante_ref: refCode },
                    transaction,
                  });
                  if (!existsPay) {
                    await MovimientoCuentaCorriente.create(
                      {
                        cliente_id: parada.cliente_id,
                        entrega_id: entrega.id,
                        tipo: 'pago',
                        monto: montoCobrado,
                        forma_pago: formaPago,
                        comprobante_ref: refCode,
                        anotaciones: `Cobro reparto ${fechaStr} (${formaPago})`,
                        registrado_por_id: op?.id || registeredBy,
                        fecha_movimiento: getDateAtOffset(offset, 10 + pIdx),
                      },
                      { transaction }
                    );
                    pagosCreados++;
                  }
                }
              }
            }
          } else {
            // Aseguramos al menos un par de pagos recientes con formas de pago variadas si ese día no tiene DEMO-PAGO
            const refCheck = `DEMO-PAGO-${fechaStr}-EXTRA`;
            const existsExtra = await MovimientoCuentaCorriente.findOne({
              where: { comprobante_ref: refCheck },
              transaction,
            });
            if (!existsExtra && clientes.length > 0) {
              const cli = clientes[Math.abs(offset) % clientes.length];
              const fp = formasPagoCycle[Math.abs(offset) % formasPagoCycle.length];
              const montoDemo = 9000 + Math.abs(offset) * 1800;
              await MovimientoCuentaCorriente.create(
                {
                  cliente_id: cli.id,
                  tipo: 'pago',
                  monto: montoDemo,
                  forma_pago: fp,
                  comprobante_ref: refCheck,
                  anotaciones: `Cobro consolidado ${fechaStr} (${fp})`,
                  registrado_por_id: operarios[0]?.id || registeredBy,
                  fecha_movimiento: getDateAtOffset(offset, 12),
                },
                { transaction }
              );
              pagosCreados++;
            }
          }
        }
      }
    );

    console.log(
      `[SeedDemo] Finalizado: ${agendasCreadas} agendas, ${entregasCreadas} entregas y ${pagosCreados} pagos demo creados.`
    );
    process.exit(0);
  } catch (err) {
    console.error('[SeedDemo Error]:', err);
    process.exit(1);
  }
}

seedDemoData();
