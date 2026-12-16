const { sequelize } = require('../config/sequelize');
const {
  ConfiguracionEmpresa,
  Usuario,
  PuntoDespacho,
  Producto,
  PlanPromocion,
} = require('./coreModels');
const {
  Cliente,
  ClienteAsignacion,
  Recorrido,
  RecorridoOperario,
  RecorridoCliente,
  AgendaSerie,
  AgendaReparto,
} = require('./operationModels');
const {
  Entrega,
  MovimientoCuentaCorriente,
  SolicitudReclamo,
  UbicacionOperario,
  PushSubscription,
  FeedbackApp,
  Auditoria,
  RendicionDiaria,
} = require('./trackingModels');

// Asociaciones
PlanPromocion.belongsTo(Producto, { foreignKey: 'producto_id', as: 'producto' });
Producto.hasMany(PlanPromocion, { foreignKey: 'producto_id', as: 'planes' });

Cliente.belongsTo(PlanPromocion, { foreignKey: 'plan_id', as: 'plan' });
PlanPromocion.hasMany(Cliente, { foreignKey: 'plan_id', as: 'clientes' });

Cliente.hasMany(ClienteAsignacion, { foreignKey: 'cliente_id', as: 'asignaciones', onDelete: 'CASCADE' });
ClienteAsignacion.belongsTo(Cliente, { foreignKey: 'cliente_id', as: 'cliente' });
ClienteAsignacion.belongsTo(PlanPromocion, { foreignKey: 'plan_id', as: 'plan' });
PlanPromocion.hasMany(ClienteAsignacion, { foreignKey: 'plan_id', as: 'asignaciones' });
ClienteAsignacion.belongsTo(Producto, { foreignKey: 'producto_id', as: 'producto' });
Producto.hasMany(ClienteAsignacion, { foreignKey: 'producto_id', as: 'asignaciones' });
ClienteAsignacion.belongsTo(Usuario, { foreignKey: 'asignado_por_id', as: 'asignadoPor' });

Cliente.belongsTo(PuntoDespacho, { foreignKey: 'punto_despacho_id', as: 'puntoDespacho' });
PuntoDespacho.hasMany(Cliente, { foreignKey: 'punto_despacho_id', as: 'clientes' });

Recorrido.belongsTo(PuntoDespacho, { foreignKey: 'punto_despacho_id', as: 'puntoDespacho' });
PuntoDespacho.hasMany(Recorrido, { foreignKey: 'punto_despacho_id', as: 'recorridos' });

// M:N Recorridos <-> Operarios
Recorrido.belongsToMany(Usuario, {
  through: RecorridoOperario,
  foreignKey: 'recorrido_id',
  otherKey: 'operario_id',
  as: 'operarios',
});
Usuario.belongsToMany(Recorrido, {
  through: RecorridoOperario,
  foreignKey: 'operario_id',
  otherKey: 'recorrido_id',
  as: 'recorridos',
});
RecorridoOperario.belongsTo(Recorrido, { foreignKey: 'recorrido_id', as: 'recorrido' });
RecorridoOperario.belongsTo(Usuario, { foreignKey: 'operario_id', as: 'operario' });

// M:N Recorridos <-> Clientes (con orden de parada)
Recorrido.belongsToMany(Cliente, {
  through: RecorridoCliente,
  foreignKey: 'recorrido_id',
  otherKey: 'cliente_id',
  as: 'clientes',
});
Cliente.belongsToMany(Recorrido, {
  through: RecorridoCliente,
  foreignKey: 'cliente_id',
  otherKey: 'recorrido_id',
  as: 'recorridos',
});
Recorrido.hasMany(RecorridoCliente, { foreignKey: 'recorrido_id', as: 'paradas' });
RecorridoCliente.belongsTo(Recorrido, { foreignKey: 'recorrido_id', as: 'recorrido' });
RecorridoCliente.belongsTo(Cliente, { foreignKey: 'cliente_id', as: 'cliente' });

// Agenda, Series Cíclicas y Entregas
AgendaSerie.belongsTo(Recorrido, { foreignKey: 'recorrido_id', as: 'recorrido' });
AgendaSerie.belongsTo(Usuario, { foreignKey: 'operario_id', as: 'operario' });
AgendaSerie.belongsTo(PuntoDespacho, { foreignKey: 'punto_despacho_id', as: 'puntoDespacho' });
AgendaSerie.hasMany(AgendaReparto, { foreignKey: 'serie_id', as: 'agendas' });
AgendaReparto.belongsTo(AgendaSerie, { foreignKey: 'serie_id', as: 'serie' });

AgendaReparto.belongsTo(Recorrido, { foreignKey: 'recorrido_id', as: 'recorrido' });
Recorrido.hasMany(AgendaReparto, { foreignKey: 'recorrido_id', as: 'agendas' });

AgendaReparto.belongsTo(Usuario, { foreignKey: 'operario_id', as: 'operario' });
Usuario.hasMany(AgendaReparto, { foreignKey: 'operario_id', as: 'agendas' });

AgendaReparto.belongsTo(PuntoDespacho, { foreignKey: 'punto_despacho_id', as: 'puntoDespacho' });

AgendaReparto.hasMany(Entrega, { foreignKey: 'agenda_id', as: 'entregas', onDelete: 'CASCADE' });
Entrega.belongsTo(AgendaReparto, { foreignKey: 'agenda_id', as: 'agenda' });

Entrega.belongsTo(Cliente, { foreignKey: 'cliente_id', as: 'cliente' });
Cliente.hasMany(Entrega, { foreignKey: 'cliente_id', as: 'entregas' });

Entrega.belongsTo(Usuario, { foreignKey: 'operario_id', as: 'operario' });

// Cuenta Corriente
MovimientoCuentaCorriente.belongsTo(Cliente, { foreignKey: 'cliente_id', as: 'cliente' });
Cliente.hasMany(MovimientoCuentaCorriente, { foreignKey: 'cliente_id', as: 'movimientos' });

MovimientoCuentaCorriente.belongsTo(Entrega, { foreignKey: 'entrega_id', as: 'entrega' });
MovimientoCuentaCorriente.belongsTo(Usuario, { foreignKey: 'registrado_por_id', as: 'registradoPor' });

// Solicitudes y Reclamos
SolicitudReclamo.belongsTo(Cliente, { foreignKey: 'cliente_id', as: 'cliente' });
Cliente.hasMany(SolicitudReclamo, { foreignKey: 'cliente_id', as: 'solicitudes' });
SolicitudReclamo.belongsTo(Usuario, { foreignKey: 'registrado_por_id', as: 'registradoPor' });

// Geolocalización y Push y Feedback
UbicacionOperario.belongsTo(Usuario, { foreignKey: 'operario_id', as: 'operario' });
UbicacionOperario.belongsTo(AgendaReparto, { foreignKey: 'agenda_id', as: 'agenda' });

PushSubscription.belongsTo(Usuario, { foreignKey: 'usuario_id', as: 'usuario' });
FeedbackApp.belongsTo(Usuario, { foreignKey: 'usuario_id', as: 'usuario' });

AgendaReparto.hasOne(RendicionDiaria, { foreignKey: 'agenda_id', as: 'rendicion' });
RendicionDiaria.belongsTo(AgendaReparto, { foreignKey: 'agenda_id', as: 'agenda' });
RendicionDiaria.belongsTo(Usuario, { foreignKey: 'operario_id', as: 'operario' });
RendicionDiaria.belongsTo(Usuario, { foreignKey: 'cerrado_por_id', as: 'cerradoPor' });

module.exports = {
  sequelize,
  ConfiguracionEmpresa,
  Usuario,
  PuntoDespacho,
  Producto,
  PlanPromocion,
  Cliente,
  ClienteAsignacion,
  Recorrido,
  RecorridoOperario,
  RecorridoCliente,
  AgendaSerie,
  AgendaReparto,
  Entrega,
  MovimientoCuentaCorriente,
  SolicitudReclamo,
  UbicacionOperario,
  PushSubscription,
  FeedbackApp,
  Auditoria,
  RendicionDiaria,
};
