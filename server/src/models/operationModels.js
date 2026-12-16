const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/sequelize');

const Cliente = sequelize.define(
  'Cliente',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    codigo_cliente: {
      type: DataTypes.STRING(40),
      allowNull: false,
      unique: true,
    },
    qr_token: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
    },
    nombre_completo: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    razon_social: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    telefono: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    direccion: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    localidad: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    piso_depto: {
      type: DataTypes.STRING(60),
      allowNull: true,
    },
    referencias_entrega: {
      type: DataTypes.TEXT,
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
    dia_reparto_preferido: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    frecuencia_visita: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: 'semanal',
    },
    plan_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    punto_despacho_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    saldo_cuenta_corriente: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    envases_en_comodato: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    activo: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    notas: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'clientes',
    indexes: [
      { fields: ['plan_id'] },
      { fields: ['punto_despacho_id'] },
      { fields: ['activo'] },
      { fields: ['qr_token'] },
    ],
  }
);

const Recorrido = sequelize.define(
  'Recorrido',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    nombre: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    descripcion: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    zona: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    dia_semana: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'lunes',
    },
    punto_despacho_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    color_hex: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: '#0284c7',
    },
    activo: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: 'recorridos',
    indexes: [{ fields: ['punto_despacho_id'] }, { fields: ['activo'] }],
  }
);

const RecorridoOperario = sequelize.define(
  'RecorridoOperario',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    recorrido_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    operario_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    es_titular: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    tableName: 'recorrido_operarios',
    indexes: [
      { unique: true, fields: ['recorrido_id', 'operario_id'] },
      { fields: ['operario_id'] },
    ],
  }
);

const RecorridoCliente = sequelize.define(
  'RecorridoCliente',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    recorrido_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    cliente_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    orden: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    notas_parada: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    tableName: 'recorrido_clientes',
    indexes: [
      { unique: true, fields: ['recorrido_id', 'cliente_id'] },
      { fields: ['cliente_id'] },
      { fields: ['recorrido_id', 'orden'] },
    ],
  }
);

const AgendaSerie = sequelize.define(
  'AgendaSerie',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    recorrido_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    operario_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    punto_despacho_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    fecha_inicio: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    hora_inicio: {
      type: DataTypes.STRING(10),
      allowNull: false,
      defaultValue: '08:00',
    },
    hora_fin: {
      type: DataTypes.STRING(10),
      allowNull: false,
      defaultValue: '13:30',
    },
    periodicidad: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'semanal',
      validate: { isIn: [['diaria', 'semanal', 'quincenal', 'mensual', 'anual']] },
    },
    intervalo: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    dias_semana: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    },
    modo_mensual: {
      type: DataTypes.STRING(20),
      allowNull: true,
      validate: { isIn: [['dia_mes', 'ordinal_semana']] },
    },
    dia_mes: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    ordinal_semana: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    dia_semana_mensual: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    mes_anual: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    fin_tipo: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'nunca',
      validate: { isIn: [['nunca', 'fecha', 'ocurrencias']] },
    },
    fecha_fin: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    max_ocurrencias: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    descripcion_regla: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    observaciones: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    activa: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    creado_por_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    tableName: 'agenda_series',
    indexes: [
      { fields: ['recorrido_id'] },
      { fields: ['operario_id'] },
      { fields: ['activa'] },
      { fields: ['fecha_inicio'] },
    ],
  }
);

const AgendaReparto = sequelize.define(
  'AgendaReparto',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    serie_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    fecha: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    recorrido_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    operario_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    punto_despacho_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    estado: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'programada',
      validate: { isIn: [['programada', 'en_curso', 'completada', 'cancelada']] },
    },
    hora_inicio: {
      type: DataTypes.STRING(10),
      allowNull: true,
    },
    hora_fin: {
      type: DataTypes.STRING(10),
      allowNull: true,
    },
    observaciones: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'agenda_reparto',
    indexes: [
      { fields: ['serie_id'] },
      { fields: ['fecha'] },
      { fields: ['recorrido_id'] },
      { fields: ['operario_id'] },
      { fields: ['punto_despacho_id'] },
      { fields: ['estado'] },
    ],
  }
);

const ClienteAsignacion = sequelize.define(
  'ClienteAsignacion',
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
    tipo: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: { isIn: [['plan', 'producto']] },
    },
    plan_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    producto_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    cantidad: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    asignado_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    asignado_por_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    pausado_hasta: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    fecha_vencimiento: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    activo: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    notas: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'cliente_asignaciones',
    indexes: [
      { fields: ['cliente_id'] },
      { fields: ['tipo'] },
      { fields: ['plan_id'] },
      { fields: ['producto_id'] },
      { fields: ['activo'] },
    ],
  }
);

module.exports = {
  Cliente,
  ClienteAsignacion,
  Recorrido,
  RecorridoOperario,
  RecorridoCliente,
  AgendaSerie,
  AgendaReparto,
};
