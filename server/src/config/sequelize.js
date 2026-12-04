const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { Sequelize } = require('sequelize');

const dialect = (process.env.DB_DIALECT || 'postgres').toLowerCase();
const databaseUrl = process.env.DATABASE_URL;
const isSupabaseUrl = /supabase\.(co|com)/i.test(databaseUrl || '');
const useSsl = process.env.DATABASE_SSL === 'true' || isSupabaseUrl;

const sequelizeOptions = {
  dialect,
  logging: false,
  pool: {
    max: process.env.NODE_ENV === 'production' ? 3 : 10,
    min: 0,
    acquire: 15000,
    idle: 10000,
  },
  define: {
    underscored: true,
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  },
};

// Requerido para esbuild en Netlify Functions sin problemas de resolución dinámica
if (dialect === 'postgres') {
  sequelizeOptions.dialectModule = require('pg');
  if (useSsl) {
    sequelizeOptions.dialectOptions = {
      ssl: {
        require: true,
        rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true',
      },
    };
  }
}

const sequelize = databaseUrl
  ? new Sequelize(databaseUrl, sequelizeOptions)
  : new Sequelize(
      process.env.DB_NAME || 'gestion_entregas',
      process.env.DB_USER || 'ge_admin',
      process.env.DB_PASS || 'ge_dev_pass_2026',
      {
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT || 5433),
        ...sequelizeOptions,
      }
    );

/**
 * Ejecuta operaciones dentro de una transacción e inyecta contexto de auditoría
 * en variables locales de sesión PostgreSQL (`app.current_*`) para que los triggers
 * registren automáticamente usuario, rol, IP y acción en `public.auditoria`.
 */
async function withAudit(context, callback) {
  return sequelize.transaction(async (transaction) => {
    let userId = '';
    let email = 'sistema@entregas.local';
    let rol = 'sistema';
    let ip = '127.0.0.1';
    let actionDesc = '';

    if (context) {
      if (context.user) {
        userId = context.user.id || '';
        email = context.user.email || 'usuario@entregas.local';
        rol = context.user.rol || 'autenticado';
      } else if (context.userId || context.email) {
        userId = context.userId || '';
        email = context.email || 'sistema@entregas.local';
        rol = context.rol || 'sistema';
      }

      if (context.headers) {
        const forwarded = context.headers['x-forwarded-for'];
        ip = (forwarded ? String(forwarded).split(',')[0].trim() : context.ip) || '127.0.0.1';
      } else if (context.ip) {
        ip = context.ip;
      }

      if (context.actionDesc) {
        actionDesc = context.actionDesc;
      } else if (context.method && context.originalUrl) {
        actionDesc = `${context.method} ${context.originalUrl}`;
      }
    }

    if (dialect === 'postgres') {
      await sequelize.query(
        `SELECT
          set_config('app.current_user_id', :uid, true),
          set_config('app.current_user_email', :email, true),
          set_config('app.current_user_rol', :rol, true),
          set_config('app.current_user_ip', :ip, true),
          set_config('app.current_action_desc', :desc, true)`,
        {
          replacements: {
            uid: String(userId),
            email: String(email),
            rol: String(rol),
            ip: String(ip),
            desc: String(actionDesc),
          },
          transaction,
        }
      );
    }

    return callback(transaction);
  });
}

module.exports = {
  sequelize,
  Sequelize,
  withAudit,
  dialect,
};
