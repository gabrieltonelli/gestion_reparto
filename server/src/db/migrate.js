const fs = require('fs');
const path = require('path');
const { sequelize, dialect } = require('../config/sequelize');
require('../models');
const { seedDatabase } = require('./seed');

async function runMigrate() {
  try {
    console.log(`[Migrate] Conectando con dialecto '${dialect}'...`);
    await sequelize.authenticate();
    console.log('[Migrate] Conexión verificada.');

    // Sincronizar modelos de forma agnóstica al motor
    await sequelize.sync({ alter: true });
    console.log('[Migrate] Tablas sincronizadas mediante Sequelize.');

    // Aplicar triggers de auditoría si el motor es PostgreSQL
    if (dialect === 'postgres') {
      const triggersPath = path.join(__dirname, 'auditTriggers.sql');
      const sql = fs.readFileSync(triggersPath, 'utf8');
      await sequelize.query(sql);
      console.log('[Migrate] Triggers de auditoría PL/pgSQL aplicados.');
    }

    await seedDatabase();
    console.log('[Migrate] Migración y seed finalizados con éxito.');
    process.exit(0);
  } catch (err) {
    console.error('[Migrate Error]:', err);
    process.exit(1);
  }
}

runMigrate();
