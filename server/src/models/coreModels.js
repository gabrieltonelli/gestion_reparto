const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/sequelize');

const ConfiguracionEmpresa = sequelize.define(
  'ConfiguracionEmpresa',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    nombre_empresa: {
      type: DataTypes.STRING(150),
      allowNull: false,
      defaultValue: 'Aguas del Valle - Gestión de Entregas',
    },
    tipo_servicio: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'reparto_agua',
    },
    moneda: {
      type: DataTypes.STRING(10),
      allowNull: false,
      defaultValue: 'ARS',
    },
    simbolo_moneda: {
      type: DataTypes.STRING(10),
      allowNull: false,
      defaultValue: '$',
    },
    radio_geocerca_metros: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 250,
    },
    intervalo_gps_segundos: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 15,
    },
    email_informes: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    logo_url: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    config_extra: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
    },
  },
  {
    tableName: 'configuracion_empresa',
  }
);

const Usuario = sequelize.define(
  'Usuario',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
    },
    username: {
      type: DataTypes.STRING(80),
      allowNull: true,
      unique: true,
    },
    nombre_completo: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    telefono: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    supabase_uid: {
      type: DataTypes.STRING(128),
      allowNull: true,
    },
    avatar_url: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    proveedor_auth: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'email',
    },
    rol: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: 'pendiente_aprobacion',
      validate: {
        isIn: [['sysadmin', 'administrador', 'operario', 'pendiente_aprobacion']],
      },
    },
    habilitado: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    debe_cambiar_password: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    geolocalizacion_habilitada: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    vehiculo_info: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    conectado: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    ultima_lat: {
      type: DataTypes.DECIMAL(10, 7),
      allowNull: true,
    },
    ultima_lng: {
      type: DataTypes.DECIMAL(10, 7),
      allowNull: true,
    },
    ultima_precision_m: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: true,
    },
    ultima_conexion_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'usuarios',
    indexes: [{ fields: ['rol'] }, { fields: ['habilitado'] }],
  }
);

const PuntoDespacho = sequelize.define(
  'PuntoDespacho',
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
    direccion: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    localidad: {
      type: DataTypes.STRING(120),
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
    telefono: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    horario_atencion: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    es_principal: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    activo: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: 'puntos_despacho',
    indexes: [{ fields: ['activo'] }],
  }
);

const Producto = sequelize.define(
  'Producto',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    sku: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
    },
    nombre: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    descripcion: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    categoria: {
      type: DataTypes.STRING(80),
      allowNull: false,
      defaultValue: 'agua',
    },
    unidad_medida: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: 'unidad',
    },
    precio_unitario: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    es_retornable: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    stock_disponible: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    activo: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: 'productos',
    indexes: [{ fields: ['categoria'] }, { fields: ['activo'] }],
  }
);

const PlanPromocion = sequelize.define(
  'PlanPromocion',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    tipo: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'plan',
      validate: { isIn: [['plan', 'promocion']] },
    },
    nombre: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    descripcion: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    precio: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    descuento_porcentaje: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0,
    },
    frecuencia_dias: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 7,
    },
    cantidad_incluida: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    producto_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    vigente_desde: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    vigente_hasta: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    activo: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: 'planes_promociones',
    indexes: [{ fields: ['producto_id'] }, { fields: ['tipo'] }, { fields: ['activo'] }],
  }
);

module.exports = {
  ConfiguracionEmpresa,
  Usuario,
  PuntoDespacho,
  Producto,
  PlanPromocion,
};
