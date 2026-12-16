const fs = require('fs');
const path = require('path');
const { sequelize, dialect } = require('../config/sequelize');
const { Cliente, ClienteAsignacion } = require('../models');
const { seedDatabase } = require('./seed');

async function backfillClienteAsignaciones() {
  const clientesConPlan = await Cliente.findAll({
    where: { activo: true },
  });
  let createdCount = 0;
  for (const cli of clientesConPlan) {
    if (!cli.plan_id) continue;
    const existingCount = await ClienteAsignacion.count({ where: { cliente_id: cli.id } });
    if (existingCount === 0) {
      await ClienteAsignacion.create({
        cliente_id: cli.id,
        tipo: 'plan',
        plan_id: cli.plan_id,
        cantidad: 1,
        asignado_at: cli.created_at || new Date(),
        activo: true,
        notas: 'Migrado desde plan principal del cliente',
      });
      createdCount++;
    }
  }
  if (createdCount > 0) {
    console.log(`[Migrate] Backfill de ${createdCount} asignaciones iniciales de planes realizado.`);
  }
}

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
    await backfillClienteAsignaciones();
    console.log('[Migrate] Migración y seed finalizados con éxito.');
    process.exit(0);
  } catch (err) {
    console.error('[Migrate Error]:', err);
    process.exit(1);
  }
}

runMigrate();
