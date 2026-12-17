const fs = require('fs');
const path = require('path');
const { sequelize, dialect, withAudit } = require('../config/sequelize');
const { Usuario, Cliente, ClienteAsignacion } = require('../models');
const { deriveUsernameFromEmail } = require('../utils/username');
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

async function backfillUsernames() {
  const usuarios = await Usuario.findAll({ order: [['created_at', 'ASC']] });
  const used = new Set(
    usuarios
      .map((u) => (u.username ? String(u.username).trim().toLowerCase() : null))
      .filter(Boolean)
  );

  let updatedCount = 0;
  for (const u of usuarios) {
    if (u.username || !u.email) continue;
    const base = deriveUsernameFromEmail(u.email);
    if (!base) continue;

    let candidate = base;
    let suffix = 2;
    while (used.has(candidate)) {
      const tag = `_${suffix}`;
      candidate = `${base.slice(0, 80 - tag.length)}${tag}`;
      suffix += 1;
    }

    await withAudit(
      {
        email: 'sistema@entregas.local',
        rol: 'sistema',
        ip: '127.0.0.1',
        actionDesc: `Backfill de nombre de usuario (${candidate}) desde prefijo de email`,
      },
      async (transaction) => {
        await u.update({ username: candidate }, { transaction });
      }
    );
    used.add(candidate);
    updatedCount += 1;
  }

  if (updatedCount > 0) {
    console.log(`[Migrate] Backfill de ${updatedCount} nombre(s) de usuario realizado.`);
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
    await backfillUsernames();
    await backfillClienteAsignaciones();
    console.log('[Migrate] Migración y seed finalizados con éxito.');
    process.exit(0);
  } catch (err) {
    console.error('[Migrate Error]:', err);
    process.exit(1);
  }
}

runMigrate();
