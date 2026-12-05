import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const SCREENSHOTS_DIR = path.resolve(process.cwd(), '../docs/screenshots');

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
});

async function shot(page, filename) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, filename), fullPage: true });
}

test.describe('Gestión de Entregas (GE) - Suite E2E Funcional y Capturas', () => {
  test('1. Login Admin, seguridad DOM, Alertas Inteligentes y Dashboard Claro/Oscuro', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Gestión de (Entregas|Reparto)/i })).toBeVisible();
    await shot(page, 'login.png');

    await page.getByPlaceholder('usuario@empresa.com').fill('admin@entregas.local');
    await page.getByPlaceholder('••••••••').fill('Admin2026!');
    await page.getByRole('button', { name: /Ingresar con Email/i }).click();

    await page.waitForURL('**/gestion');
    await expect(page.getByText(/Dashboard Ejecutivo/i)).toBeVisible();
    await expect(page.getByText(/Alertas Inteligentes de Negocio/i)).toBeVisible();

    // Verificar que no haya tokens ni roles expuestos en localStorage/sessionStorage
    const storageDump = await page.evaluate(() => ({
      lsKeys: Object.keys(localStorage).filter(
        (k) => k !== 'ge_theme' && k !== 'ge_offline_ops' && k !== 'ge_sidebar_collapsed'
      ),
      ssKeys: Object.keys(sessionStorage),
    }));
    expect(storageDump.lsKeys).toEqual([]);
    expect(storageDump.ssKeys).toEqual([]);

    // Probar colapsar/expandir el sidebar (mini-drawer)
    const aside = page.locator('aside.ge-sidebar');
    await page.getByRole('button', { name: /Contraer menú lateral/i }).click();
    await expect(aside).toHaveClass(/collapsed/);
    await page.waitForTimeout(280);
    const collapsedBox = await aside.boundingBox();
    expect(collapsedBox.width).toBeLessThanOrEqual(85);

    await page.getByRole('button', { name: /Expandir menú lateral/i }).click();
    await expect(aside).not.toHaveClass(/collapsed/);
    await page.waitForTimeout(280);
    const expandedBox = await aside.boundingBox();
    expect(expandedBox.width).toBeGreaterThanOrEqual(240);

    await shot(page, 'dashboard-light.png');

    await page.getByRole('button', { name: /Cambiar tema claro\/oscuro/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await shot(page, 'dashboard-dark.png');

    await page.getByRole('button', { name: /Cambiar tema claro\/oscuro/i }).click();
  });

  test('2. App Gestión: Clientes QR/Etiquetas, Recorridos Optimizador, Agenda, Cta Cte/Abonos, Rendiciones, Mapa, Usuarios y Auditoría', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Administrador de Gestión/i }).click();
    await page.waitForURL('**/gestion');

    // Clientes: Modal QR individual + Etiquetas QR masivas
    await page.getByRole('link', { name: /Clientes y QR/i }).click();
    await expect(page.getByText('Estudio Contable Vidal & Asoc.')).toBeVisible();
    await page.getByRole('button', { name: /^QR$/i }).first().click();
    await expect(page.getByRole('dialog', { name: /Código QR del Cliente/i })).toBeVisible();
    await shot(page, 'clientes-qr.png');
    await page.getByRole('dialog').getByRole('button').first().click();

    await page.getByRole('button', { name: /Imprimir Etiquetas QR/i }).click();
    await expect(page.getByRole('dialog', { name: /Etiquetas QR para imprimir/i })).toBeVisible();
    await shot(page, 'etiquetas-qr.png');
    await page.getByRole('dialog').getByRole('button').last().click();

    // Recorridos M:N y Optimización Geográfica
    await page.getByRole('link', { name: /Recorridos/i }).click();
    await expect(page.getByText(/Ruta Centro/i)).toBeVisible();
    await page.getByRole('button', { name: /Optimizar Orden/i }).first().click();
    await expect(page.getByText(/Recorrido optimizado/i)).toBeVisible();
    await shot(page, 'recorridos.png');

    // Agenda Reparto (programar salida para hoy si aún no existe, asegurando paradas frescas)
    await page.getByRole('link', { name: /Agenda Reparto/i }).click();
    await expect(page.getByText(/Agenda de Reparto y Despacho/i)).toBeVisible();
    const todayIso = new Date().toISOString().slice(0, 10);
    const hasTodayAgenda = (await page.getByText(todayIso).count()) > 0;
    if (!hasTodayAgenda) {
      await page.getByRole('button', { name: /Programar Salida/i }).click();
      await page.getByRole('button', { name: /Generar Agenda/i }).click();
      await expect(page.getByText(todayIso).first()).toBeVisible();
    }
    await shot(page, 'agenda.png');

    // Cuenta Corriente: Pago + Facturar Abonos del Mes
    await page.getByRole('link', { name: /Cuenta Corriente/i }).click();
    await expect(page.getByText(/Saldos por Cliente/i)).toBeVisible();
    await page.getByRole('button', { name: /Registrar Pago \/ Ajuste/i }).click();
    await page.locator('input[type="number"]').fill('1000');
    await page.getByRole('button', { name: /Guardar Movimiento/i }).click();
    await expect(page.getByText(/Movimiento registrado correctamente/i)).toBeVisible();
    await page.getByRole('button', { name: /Facturar Abonos del Mes/i }).click();
    await expect(page.getByText(/Facturación .* completada/i)).toBeVisible();
    await shot(page, 'cuenta-corriente.png');

    // Rendiciones de Caja y Envases
    await page.getByRole('link', { name: /Rendiciones Caja/i }).click();
    await expect(page.getByText(/Rendición de Caja y Envases por Jornada/i)).toBeVisible();
    await page.getByRole('button', { name: /Cerrar Rendición|Recalcular/i }).first().click();
    await expect(page.getByRole('dialog', { name: /Cerrar rendición de caja/i })).toBeVisible();
    await page.getByRole('button', { name: /Confirmar Cierre/i }).click();
    await expect(page.getByText(/Rendición diaria cerrada y auditada/i)).toBeVisible();
    await shot(page, 'rendiciones.png');

    // Mapa en Vivo
    await page.getByRole('link', { name: /Mapa en Vivo/i }).click();
    await expect(page.getByText(/Visor de Geolocalización en Tiempo Real/i)).toBeVisible();
    await shot(page, 'mapa-en-vivo.png');

    // Usuarios y control GPS
    await page.getByRole('link', { name: /Usuarios y GPS/i }).click();
    await expect(page.getByText(/Carlos Méndez/i)).toBeVisible();
    await shot(page, 'usuarios.png');

    // Auditoría (Triggers PostgreSQL)
    await page.getByRole('link', { name: /Auditoría/i }).click();
    await expect(page.getByText(/Triggers PostgreSQL/i)).toBeVisible();
    await expect(page.locator('table tbody tr').first()).toBeVisible();
    await shot(page, 'auditoria.png');
  });

  test('3. App de Operario (Mobile 390x844): Hoja de Carga/Caja, Ruta, Firma Digital, Entrega y Reclamo', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login');
    await page.getByRole('button', { name: /Operario 1/i }).click();
    await page.waitForURL('**/operario');

    await expect(page.getByText(/Hoja de Carga y Mi Caja del Día/i)).toBeVisible();
    await expect(page.getByText(/Geolocalización en vivo/i)).toBeVisible();
    await expect(page.getByText(/Laura Gómez/i).first()).toBeVisible();
    await shot(page, 'operario-mobile-ruta.png');

    await page.getByRole('button', { name: /Enviar Ubicación Ahora/i }).click();
    await expect(page.getByText(/Ubicación enviada/i)).toBeVisible();

    // Abrir modal de entrega y dibujar firma digital en el canvas
    await page.getByRole('button', { name: /Registrar Entrega \/ Pago/i }).first().click();
    await expect(page.getByText(/Confirmar Entrega/i)).toBeVisible();
    const canvas = page.locator('canvas');
    const box = await canvas.boundingBox();
    if (box) {
      await page.mouse.move(box.x + 30, box.y + 40);
      await page.mouse.down();
      await page.mouse.move(box.x + 140, box.y + 60);
      await page.mouse.up();
    }
    await shot(page, 'operario-mobile-entrega.png');
    await page.getByRole('button', { name: /Confirmar Entrega/i }).click();
    await expect(page.getByText(/Comprobante generado/i)).toBeVisible();

    // Ir a pestaña Reclamos y registrar uno
    await page.getByRole('link', { name: /Reclamos/i }).click();
    await page.getByPlaceholder(/Bidón dañado/i).fill('Envase con tapa floja');
    await page.locator('textarea').fill('Cliente solicitó reemplazo de bidón en la próxima visita.');
    await page.getByRole('button', { name: /Enviar a Gestión/i }).click();
    await expect(page.getByText(/Ticket .* enviado a Administración/i)).toBeVisible();
  });

  test('4. App del Cliente vía QR (Mobile 390x844): Solicitud + Historial de Tickets + Gestión + Feedback', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/cliente/qr-cli-002-laura-gomez');
    await expect(page.getByText(/Laura Gómez/i)).toBeVisible();
    await expect(page.locator('body')).not.toContainText('saldo_cuenta_corriente');

    await page.getByPlaceholder(/Sumar 2 bidones/i).fill('Pedido extra fin de semana');
    await page.locator('textarea').fill('Necesito 2 bidones de 20L adicionales el sábado.');
    await shot(page, 'cliente-qr-mobile.png');
    await page.getByRole('button', { name: /Enviar Solicitud/i }).click();
    await expect(page.getByText(/¡Solicitud Enviada!/i)).toBeVisible();
    await page.getByRole('button', { name: /Enviar otra solicitud/i }).click();
    await expect(page.getByText(/Mis Últimas Solicitudes/i)).toBeVisible();
    await expect(page.getByText('Pedido extra fin de semana').first()).toBeVisible();

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');
    await page.getByRole('button', { name: /SysAdmin/i }).click();
    await page.waitForURL('**/gestion');

    await page.getByRole('link', { name: /Solicitudes \/ QR/i }).click();
    await expect(page.getByText('Pedido extra fin de semana').first()).toBeVisible();
    await shot(page, 'solicitudes.png');

    await page.getByRole('button', { name: /Feedback/i }).click();
    await expect(page.getByRole('dialog', { name: /Feedback de la aplicación/i })).toBeVisible();
    await page.locator('[role="dialog"] textarea').fill('Excelente flujo de seguimiento, rendiciones y optimización.');
    await page.getByRole('button', { name: /Enviar Feedback/i }).click();
    await expect(page.getByText(/Gracias por tu comentario/i)).toBeVisible();
  });

  test('5. Gestión de contraseña temporal para operario y cambio obligatorio en próximo ingreso', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');
    await page.getByRole('button', { name: /Administrador de Gestión/i }).click();
    await page.waitForURL('**/gestion');

    await page.getByRole('link', { name: /Usuarios y GPS/i }).click();
    const rowOperario2 = page.locator('table tbody tr', { hasText: 'operario2@entregas.local' });
    await expect(rowOperario2).toBeVisible();

    // Editar datos del operario (teléfono y vehículo)
    await rowOperario2.getByRole('button', { name: /Editar/i }).click();
    const editDialog = page.getByRole('dialog', { name: /Editar usuario/i });
    await expect(editDialog).toBeVisible();
    await editDialog.getByPlaceholder(/\+54 11/i).fill('+54 11 5501-9999');
    await editDialog.locator('input').nth(3).fill('Kangoo Azul · AC-456-EF (Actualizado)');
    await editDialog.getByRole('button', { name: /Guardar Cambios/i }).click();
    await expect(rowOperario2.getByText('Kangoo Azul · AC-456-EF (Actualizado)')).toBeVisible();

    await rowOperario2.getByRole('button', { name: /Contraseña/i }).click();
    const dialog = page.getByRole('dialog', { name: /Gestionar contraseña de usuario/i });
    await expect(dialog).toBeVisible();
    await dialog.getByPlaceholder(/Escribí una clave/i).fill('TempPass2026!');
    await shot(page, 'usuarios-password.png');
    await dialog.getByRole('button', { name: /Guardar Contraseña/i }).click();
    await expect(dialog.getByText(/Contraseña temporal actualizada/i)).toBeVisible();
    await dialog.getByRole('button', { name: /Listo/i }).click();

    await expect(rowOperario2.getByText('Clave temporal')).toBeVisible();

    // Cerrar sesión e ingresar como operario2 con la clave temporal
    await page.getByRole('button', { name: /Salir/i }).click();
    await page.waitForURL('**/login');

    await page.getByPlaceholder('usuario@empresa.com').fill('operario2@entregas.local');
    await page.getByPlaceholder('••••••••').fill('TempPass2026!');
    await page.getByRole('button', { name: /Ingresar con Email/i }).click();

    await page.waitForURL('**/cambiar-password');
    await expect(page.getByText(/Tenés una contraseña temporal asignada/i)).toBeVisible();

    const pwdInputs = page.locator('input[type="password"]');
    await pwdInputs.nth(0).fill('Operario2026!');
    await pwdInputs.nth(1).fill('Operario2026!');
    await page.getByRole('button', { name: /Guardar Nueva Contraseña/i }).click();

    await page.waitForURL('**/operario');
    await expect(page.getByText(/Martín Quiroga/i)).toBeVisible();
  });
});
