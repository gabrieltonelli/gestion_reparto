const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/sequelize');

const Entrega = sequelize.define(
  'Entrega',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    agenda_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    cliente_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    operario_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    orden: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    estado: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'pendiente',
      validate: {
        isIn: [['pendiente', 'en_camino', 'entregado', 'ausente', 'reprogramado', 'cancelado']],
      },
    },
    detalle_items: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    },
    monto_total: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    monto_cobrado: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    forma_pago: {
      type: DataTypes.STRING(40),
      allowNull: true,
    },
    envases_entregados: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    envases_devueltos: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    lat_entrega: {
      type: DataTypes.DECIMAL(10, 7),
      allowNull: true,
    },
    lng_entrega: {
      type: DataTypes.DECIMAL(10, 7),
      allowNull: true,
    },
    distancia_destino_m: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
    },
    anotaciones: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    numero_recibo: {
      type: DataTypes.STRING(40),
      allowNull: true,
    },
    firma_cliente_dataurl: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    entregado_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'entregas',
    indexes: [
      { fields: ['agenda_id'] },
      { fields: ['cliente_id'] },
      { fields: ['operario_id'] },
      { fields: ['estado'] },
    ],
  }
);

const MovimientoCuentaCorriente = sequelize.define(
  'MovimientoCuentaCorriente',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    cliente_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    entrega_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    tipo: {
      type: DataTypes.STRING(30),
      allowNull: false,
      validate: { isIn: [['cargo', 'pago', 'ajuste_debito', 'ajuste_credito']] },
    },
    monto: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    forma_pago: {
      type: DataTypes.STRING(40),
      allowNull: true,
    },
    comprobante_ref: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    anotaciones: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    registrado_por_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    fecha_movimiento: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: 'movimientos_cuenta_corriente',
    indexes: [
      { fields: ['cliente_id'] },
      { fields: ['entrega_id'] },
      { fields: ['registrado_por_id'] },
      { fields: ['fecha_movimiento'] },
    ],
  }
);

const SolicitudReclamo = sequelize.define(
  'SolicitudReclamo',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    numero_ticket: {
      type: DataTypes.STRING(40),
      allowNull: false,
      unique: true,
    },
    cliente_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    origen: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'cliente_qr',
      validate: { isIn: [['cliente_qr', 'operario', 'gestion']] },
    },
    tipo: {
      type: DataTypes.STRING(40),
      allowNull: false,
      validate: { isIn: [['pedido_especial', 'reclamo', 'cambio_domicilio', 'consulta']] },
    },
    estado: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'pendiente',
      validate: { isIn: [['pendiente', 'en_revision', 'en_proceso', 'resuelto', 'rechazado']] },
    },
    prioridad: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'media',
      validate: { isIn: [['baja', 'media', 'alta', 'urgente']] },
    },
    titulo: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    descripcion: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    datos_extra: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
    },
    registrado_por_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    respuesta_gestion: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    resuelto_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'solicitudes_reclamos',
    indexes: [
      { fields: ['cliente_id'] },
      { fields: ['estado'] },
      { fields: ['tipo'] },
      { fields: ['registrado_por_id'] },
    ],
  }
);

const UbicacionOperario = sequelize.define(
  'UbicacionOperario',
  {
    id: {
      type: DataTypes.BIGINT,
      autoIncrement: true,
      primaryKey: true,
    },
    operario_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    agenda_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    lat: {
      type: DataTypes.DECIMAL(10, 7),
      allowNull: false,
    },
    lng: {
      type: DataTypes.DECIMAL(10, 7),
      allowNull: false,
    },
    precision_m: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: true,
    },
    velocidad_kmh: {
      type: DataTypes.DECIMAL(6, 2),
      allowNull: true,
    },
    registrado_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: 'ubicaciones_operarios',
    updatedAt: false,
    indexes: [{ fields: ['operario_id', 'registrado_at'] }, { fields: ['agenda_id'] }],
  }
);

const PushSubscription = sequelize.define(
  'PushSubscription',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    usuario_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    endpoint: {
      type: DataTypes.TEXT,
      allowNull: false,
      unique: true,
    },
    p256dh: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    auth: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    user_agent: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'push_subscriptions',
    indexes: [{ fields: ['usuario_id'] }],
  }
);

const FeedbackApp = sequelize.define(
  'FeedbackApp',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    usuario_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    rol_autor: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    email_contacto: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    categoria: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'sugerencia',
      validate: { isIn: [['sugerencia', 'error', 'mejora_ux', 'otro']] },
    },
    calificacion: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 5,
    },
    mensaje: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    ruta_vista: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    estado: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'nuevo',
      validate: { isIn: [['nuevo', 'leido', 'resuelto']] },
    },
  },
  {
    tableName: 'feedback_app',
    indexes: [{ fields: ['usuario_id'] }, { fields: ['estado'] }],
  }
);

const Auditoria = sequelize.define(
  'Auditoria',
  {
    id: {
      type: DataTypes.BIGINT,
      autoIncrement: true,
      primaryKey: true,
    },
    tabla_afectada: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    operacion: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    registro_id: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    usuario_id: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    usuario_email: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    usuario_rol: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    ip_origen: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
    accion_descripcion: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    datos_anteriores: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    datos_nuevos: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
  },
  {
    tableName: 'auditoria',
    updatedAt: false,
    indexes: [
      { fields: ['tabla_afectada'] },
      { fields: ['operacion'] },
      { fields: ['created_at'] },
    ],
  }
);

const RendicionDiaria = sequelize.define(
  'RendicionDiaria',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    agenda_id: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,
    },
    operario_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    fecha: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    efectivo_esperado: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    efectivo_rendido: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    diferencia_efectivo: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    transferencias_total: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    mercadopago_total: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    cuenta_corriente_total: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    envases_entregados: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    envases_devueltos: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    estado: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'abierta',
      validate: { isIn: [['abierta', 'rendida', 'observada']] },
    },
    observaciones: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    cerrado_por_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    cerrado_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'rendiciones_diarias',
    indexes: [
      { fields: ['agenda_id'] },
      { fields: ['operario_id'] },
      { fields: ['fecha'] },
      { fields: ['estado'] },
    ],
  }
);

module.exports = {
  Entrega,
  MovimientoCuentaCorriente,
  SolicitudReclamo,
  UbicacionOperario,
  PushSubscription,
  FeedbackApp,
  Auditoria,
  RendicionDiaria,
};
