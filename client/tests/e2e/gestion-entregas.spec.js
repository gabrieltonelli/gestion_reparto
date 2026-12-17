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

async function navigateDrawer(page, linkRegex) {
  await page.getByRole('button', { name: /Abrir menú/i }).click();
  const aside = page.locator('aside.ge-sidebar');
  await expect(aside).toHaveClass(/open/);
  await aside.getByRole('link', { name: linkRegex }).click();
  await expect(aside).not.toHaveClass(/open/);
}

async function openUserMenu(page) {
  await page.getByRole('button', { name: /Menú de usuario/i }).click();
  const menu = page.getByRole('menu', { name: /Opciones de usuario/i });
  await expect(menu).toBeVisible();
  return menu;
}

test.describe('Gestión de Entregas (GE) - Suite E2E Funcional y Capturas', () => {
  test('1. Login Admin, Drawer Sándwich, Avatar Dropdown, Seguridad DOM y Dashboard Claro/Oscuro', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Gestión de (Entregas|Reparto)/i })).toBeVisible();
    await shot(page, 'login.png');

    await page.getByPlaceholder('usuario@empresa.com').fill('admin@entregas.local');
    await page.getByPlaceholder('••••••••').fill('Admin2026!');
    await page.getByRole('button', { name: /Ingresar con Email/i }).click();

    await page.waitForURL('**/gestion');
    await expect(page.getByText(/Entregas Hoy/i)).toBeVisible();
    await expect(page.getByText(/Alertas Inteligentes de Negocio/i)).toBeVisible();

    // Verificar que no haya tokens ni roles expuestos en localStorage/sessionStorage
    const storageDump = await page.evaluate(() => ({
      lsKeys: Object.keys(localStorage).filter((k) => k !== 'ge_theme' && k !== 'ge_offline_ops'),
      ssKeys: Object.keys(sessionStorage),
    }));
    expect(storageDump.lsKeys).toEqual([]);
    expect(storageDump.ssKeys).toEqual([]);

    // Verificar que el drawer inicia oculto y se abre con el icono sándwich
    const aside = page.locator('aside.ge-sidebar');
    await expect(aside).not.toHaveClass(/open/);
    await page.getByRole('button', { name: /Abrir menú/i }).click();
    await expect(aside).toHaveClass(/open/);

    // El botón para colapsar/cerrar el menú está dentro del propio drawer
    const closeDrawerBtn = aside.getByRole('button', { name: /Cerrar menú lateral/i });
    await expect(closeDrawerBtn).toBeVisible();
    await shot(page, 'drawer-open.png');
    await closeDrawerBtn.click();
    await expect(aside).not.toHaveClass(/open/);

    // Verificar menú desplegable bajo el avatar circular del usuario
    const userMenu = await openUserMenu(page);
    await expect(userMenu.getByRole('menuitem', { name: /Cambiar contraseña/i })).toBeVisible();
    await expect(userMenu.getByRole('menuitem', { name: /Sugerencias y Feedback/i })).toBeVisible();
    await expect(userMenu.getByRole('menuitem', { name: /Cerrar sesión/i })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(userMenu).toHaveCount(0);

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
    await navigateDrawer(page, /Clientes y QR/i);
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
    await navigateDrawer(page, /Recorridos/i);
    await expect(page.getByText(/Ruta Centro/i)).toBeVisible();
    await page.getByRole('button', { name: /Optimizar Orden/i }).first().click();
    await expect(page.getByText(/Recorrido optimizado/i)).toBeVisible();
    await shot(page, 'recorridos.png');

    // Agenda Reparto (programar salida para hoy si aún no existe, asegurando paradas frescas)
    await navigateDrawer(page, /Agenda Reparto/i);
    await expect(page.getByText(/Agenda de Reparto y Despacho/i)).toBeVisible();
    const todayIso = new Date().toISOString().slice(0, 10);
    const hasTodayAgenda = (await page.getByText(todayIso).count()) > 0;
    if (!hasTodayAgenda) {
      await page.getByRole('button', { name: /Programar Salida/i }).click();
      await page.getByLabel('Fecha de inicio').fill(todayIso);
      await page.getByRole('button', { name: /Generar Agenda/i }).click();
      await expect(page.getByText(todayIso).first()).toBeVisible();
    }
    await shot(page, 'agenda.png');

    // Cuenta Corriente: Pago en modal de detalle + Facturar Abonos del Mes
    await navigateDrawer(page, /Cuenta Corriente/i);
    await expect(page.getByText(/Saldos por Cliente/i)).toBeVisible();
    await page.locator('.ge-cc-client-row').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: /Registrar Pago \/ Ajuste/i }).click();
    await page.locator('input[type="number"]').fill('1000');
    await page.getByRole('button', { name: /Guardar Movimiento/i }).click();
    await expect(page.getByText(/Movimiento registrado correctamente/i).first()).toBeVisible();
    await page.getByRole('button', { name: /Cerrar detalle/i }).click();
    await page.getByRole('button', { name: /Facturar Abonos del Mes/i }).click();
    await expect(page.getByText(/Facturación .* completada/i)).toBeVisible();
    await shot(page, 'cuenta-corriente.png');

    // Rendiciones de Caja y Envases
    await navigateDrawer(page, /Rendiciones Caja/i);
    await expect(page.getByText(/Rendición de Caja y Envases por Jornada/i)).toBeVisible();
    await page.getByRole('button', { name: /Cerrar Rendición|Recalcular/i }).first().click();
    await expect(page.getByRole('dialog', { name: /Cerrar rendición de caja/i })).toBeVisible();
    await page.getByRole('button', { name: /Confirmar Cierre/i }).click();
    await expect(page.getByText(/Rendición diaria cerrada y auditada/i)).toBeVisible();
    await shot(page, 'rendiciones.png');

    // Mapa en Vivo
    await navigateDrawer(page, /Mapa en Vivo/i);
    await expect(page.getByText(/Visor de Geolocalización en Tiempo Real/i)).toBeVisible();
    await shot(page, 'mapa-en-vivo.png');

    // Usuarios y control GPS
    await navigateDrawer(page, /Usuarios y GPS/i);
    await expect(page.getByText(/Carlos Méndez/i)).toBeVisible();
    await shot(page, 'usuarios.png');

    // Auditoría (Triggers PostgreSQL)
    await navigateDrawer(page, /Auditoría/i);
    await expect(page.getByText(/Triggers PostgreSQL/i)).toBeVisible();
    await expect(page.locator('table tbody tr').first()).toBeVisible();
    await shot(page, 'auditoria.png');
  });

  test('3. App de Operario (Mobile 390x844): Hoja de Carga/Caja, Ruta, Firma Digital, Entrega y Reclamo', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login');
    await page.getByRole('button', { name: /Operario 1/i }).click();
    await page.waitForURL('**/operario');

    await page.getByRole('button', { name: /Carga del camión/i }).click();
    const cargaDialog = page.getByRole('dialog', { name: /Carga del camión/i });
    await expect(cargaDialog).toBeVisible();
    await expect(cargaDialog.getByText(/Ítems a cargar en el camión/i)).toBeVisible();
    await cargaDialog.getByRole('button', { name: /Cerrar carga del camión/i }).click();

    await page.getByRole('button', { name: /Abrir menú/i }).click();
    await expect(page.getByText(/Geolocalización en vivo/i)).toBeVisible();
    await page.getByRole('button', { name: /Enviar Ubicación Ahora/i }).click();
    await expect(page.getByText(/Ubicación enviada/i)).toBeVisible();
    await page.getByRole('button', { name: /Cerrar menú lateral/i }).click();

    await expect(page.getByText(/Laura Gómez/i).first()).toBeVisible();
    await shot(page, 'operario-mobile-ruta.png');

    // Abrir modal de entrega (cobro desactivado por defecto) y dibujar firma digital en el canvas
    await page.getByRole('button', { name: /Registrar Entrega/i }).first().click();
    const deliveryDialog = page.getByRole('dialog', { name: /Registrar entrega/i });
    await expect(deliveryDialog).toBeVisible();
    const optionalPayCheck = deliveryDialog.getByLabel(/Registrar también un cobro en esta visita/i);
    await expect(optionalPayCheck).not.toBeChecked();
    await expect(deliveryDialog.getByText(/Monto cobrado/i)).toHaveCount(0);

    const canvas = deliveryDialog.locator('canvas');
    const box = await canvas.boundingBox();
    if (box) {
      await page.mouse.move(box.x + 30, box.y + 40);
      await page.mouse.down();
      await page.mouse.move(box.x + 140, box.y + 60);
      await page.mouse.up();
    }
    await shot(page, 'operario-mobile-entrega.png');
    await deliveryDialog.getByRole('button', { name: /Confirmar Entrega/i }).click();
    await expect(page.getByText(/Comprobante generado/i)).toBeVisible();
    await expect(page.getByText(/Entrega registrada sin cobro/i)).toBeVisible();

    // Registrar un cobro como evento independiente con el botón Cobrar de una parada
    await page.getByRole('button', { name: /^Cobrar$/i }).first().click();
    const payDialog = page.getByRole('dialog', { name: /Registrar cobro independiente/i });
    await expect(payDialog).toBeVisible();
    await payDialog.locator('input[type="number"]').fill('2500');
    await payDialog.locator('textarea').fill('Cobro independiente posterior a la entrega');
    await payDialog.getByRole('button', { name: /Guardar Cobro/i }).click();
    await expect(page.getByText(/Cobro registrado correctamente/i)).toBeVisible();
    await expect(page.getByText(/Cobro registrado: \$2\.500/i)).toBeVisible();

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

    await navigateDrawer(page, /Solicitudes \/ QR/i);
    await expect(page.getByText('Pedido extra fin de semana').first()).toBeVisible();
    await shot(page, 'solicitudes.png');

    const userMenu = await openUserMenu(page);
    await userMenu.getByRole('menuitem', { name: /Sugerencias y Feedback/i }).click();
    await expect(page.getByRole('dialog', { name: /Feedback de la aplicación/i })).toBeVisible();
    await page.locator('[role="dialog"] textarea').fill('Excelente flujo de seguimiento, rendiciones y optimización.');
    await page.getByRole('button', { name: /Enviar Feedback/i }).click();
    await expect(page.getByText(/Gracias por tu comentario/i)).toBeVisible();
  });

  test('5. Edición de operario, contraseña temporal y cambio obligatorio en próximo ingreso', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');
    await page.getByRole('button', { name: /Administrador de Gestión/i }).click();
    await page.waitForURL('**/gestion');

    await navigateDrawer(page, /Usuarios y GPS/i);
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

    // Cerrar sesión desde el menú desplegable del avatar e ingresar como operario2 con la clave temporal
    const userMenu = await openUserMenu(page);
    await userMenu.getByRole('menuitem', { name: /Cerrar sesión/i }).click();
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
    await page.getByRole('button', { name: /Abrir menú/i }).click();
    await expect(page.getByText(/Martín Quiroga/i)).toBeVisible();
  });

  test('6. Clientes: múltiples planes repetibles, productos con cantidad, pausas y regla de vencimiento más próximo', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');
    await page.getByRole('button', { name: /Administrador de Gestión/i }).click();
    await page.waitForURL('**/gestion');

    await navigateDrawer(page, /Clientes y QR/i);
    const rowLaura = page.locator('table tbody tr', { hasText: 'Laura Gómez' });
    await expect(rowLaura).toBeVisible();

    await rowLaura.getByRole('button', { name: /Planes \/ Prod\./i }).click();
    const dialog = page.getByRole('dialog', { name: /Planes y productos del cliente/i });
    await expect(dialog).toBeVisible();

    // Limpiar posibles remanentes de corridas previas abortadas
    const leftoverE2E = dialog.getByTestId('asignacion-item').filter({ hasText: 'E2E ' });
    while ((await leftoverE2E.count()) > 0) {
      await leftoverE2E.first().getByRole('button', { name: /Eliminar asignación/i }).click();
      await page.waitForTimeout(200);
    }

    // Debe existir al menos la asignación inicial backfilleada con su timestamp
    const firstItem = dialog.getByTestId('asignacion-item').first();
    await expect(firstItem).toBeVisible();
    await expect(firstItem).toContainText(/Asignado:/i);

    // Buscar un plan con vigencia definida para probar repetición y "lo que se cumpla primero"
    const itemSelect = dialog.getByLabel('Plan o Producto');
    const optionTexts = await itemSelect.locator('option').allInnerTexts();
    const optionWithVigenciaIdx = optionTexts.findIndex((t) => /Plan Hogar.*Vigencia plan:/i.test(t));
    expect(optionWithVigenciaIdx).toBeGreaterThan(0);

    const optText = optionTexts[optionWithVigenciaIdx];
    const match = optText.match(/Vigencia plan:\s*(\d{4}-\d{2}-\d{2})/);
    expect(match).not.toBeNull();
    const planVigencia = match[1];
    const planValue = await itemSelect.locator('option').nth(optionWithVigenciaIdx).getAttribute('value');

    const baseDate = new Date(`${planVigencia}T00:00:00Z`);
    const laterObj = new Date(baseDate);
    laterObj.setUTCDate(laterObj.getUTCDate() + 15);
    const laterDate = laterObj.toISOString().slice(0, 10);

    const earlierObj = new Date(baseDate);
    earlierObj.setUTCDate(earlierObj.getUTCDate() - 15);
    const earlierDate = earlierObj.toISOString().slice(0, 10);

    // 1) Asignar el mismo plan con vencimiento propio POSTERIOR al del plan -> debe regir planVigencia
    await dialog.getByLabel('Tipo de asignación').selectOption('plan');
    await itemSelect.selectOption(planValue);
    await dialog.getByLabel('Cantidad').fill('1');
    await dialog.getByLabel('Vencimiento propio').fill(laterDate);
    await dialog.getByLabel('Notas de asignación').fill('E2E Plan Repetido A');
    await dialog.getByRole('button', { name: /^Asignar$/i }).click();

    const itemA = dialog.getByTestId('asignacion-item').filter({ hasText: 'E2E Plan Repetido A' });
    await expect(itemA).toBeVisible();
    await expect(itemA).toContainText(`Vence: ${planVigencia}`);
    await expect(itemA).toContainText(/vigencia del plan — se cumple primero/i);

    // 2) Repetir el MISMO plan con vencimiento propio ANTERIOR al del plan -> debe regir earlierDate
    await itemSelect.selectOption(planValue);
    await dialog.getByLabel('Cantidad').fill('2');
    await dialog.getByLabel('Vencimiento propio').fill(earlierDate);
    await dialog.getByLabel('Notas de asignación').fill('E2E Plan Repetido B');
    await dialog.getByRole('button', { name: /^Asignar$/i }).click();

    const itemB = dialog.getByTestId('asignacion-item').filter({ hasText: 'E2E Plan Repetido B' });
    await expect(itemB).toBeVisible();
    await expect(itemB).toContainText('x2');
    await expect(itemB).toContainText(`Vence: ${earlierDate}`);
    await expect(itemB).toContainText(/vencimiento propio — se cumple primero/i);

    // 3) Asignar un producto con cantidad 3
    await dialog.getByLabel('Tipo de asignación').selectOption('producto');
    await dialog.getByLabel('Cantidad').fill('3');
    await dialog.getByLabel('Vencimiento propio').fill(earlierDate);
    await dialog.getByLabel('Notas de asignación').fill('E2E Producto Extra');
    await dialog.getByRole('button', { name: /^Asignar$/i }).click();

    const itemProd = dialog.getByTestId('asignacion-item').filter({ hasText: 'E2E Producto Extra' });
    await expect(itemProd).toBeVisible();
    await expect(itemProd).toContainText('Producto');
    await expect(itemProd).toContainText('x3');

    // 4) Pausar la asignación del producto hasta 2030-12-31 y capturar pantalla
    await itemProd.getByRole('button', { name: /Pausar \/ Editar/i }).click();
    await itemProd.getByLabel('Editar pausado hasta').fill('2030-12-31');
    await itemProd.getByRole('button', { name: /Guardar cambios/i }).click();

    await expect(itemProd).toContainText('pausado');
    await expect(itemProd).toContainText('Pausado hasta: 2030-12-31');
    await shot(page, 'clientes-asignaciones.png');

    // 5) Reanudar la asignación pausada
    await itemProd.getByRole('button', { name: /Reanudar/i }).click();
    await expect(itemProd).toContainText('activo');

    // Limpiar asignaciones temporales de prueba para dejar DB limpia
    for (const marker of ['E2E Producto Extra', 'E2E Plan Repetido B', 'E2E Plan Repetido A']) {
      const targetItem = dialog.getByTestId('asignacion-item').filter({ hasText: marker });
      await targetItem.getByRole('button', { name: /Eliminar asignación/i }).click();
      await expect(targetItem).toHaveCount(0);
    }
  });

  test('7. Agenda cíclica estilo Google Calendar, vista Calendario Mensual y envío de Resumen a Operarios', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');
    await page.getByRole('button', { name: /Administrador de Gestión/i }).click();
    await page.waitForURL('**/gestion');

    await navigateDrawer(page, /Agenda Reparto/i);
    await expect(page.getByText(/Agenda de Reparto y Despacho/i)).toBeVisible();

    // Limpieza previa de cualquier agenda E2E remanente de corridas anteriores
    await page.evaluate(async () => {
      const res = await fetch('/api/gestion/agenda', { credentials: 'include' });
      const data = await res.json();
      const seriesCleaned = new Set();
      for (const ag of data.agendas || []) {
        if ((ag.observaciones || '').startsWith('E2E ')) {
          if (ag.serie?.id && !seriesCleaned.has(ag.serie.id)) {
            seriesCleaned.add(ag.serie.id);
            await fetch(`/api/gestion/agenda/series/${ag.serie.id}`, { method: 'DELETE', credentials: 'include' });
          }
          await fetch(`/api/gestion/agenda/${ag.id}`, { method: 'DELETE', credentials: 'include' });
        }
      }
    });

    // 1) Programación cíclica por defecto (Semanal) -> cambiar a Mensual ordinal (1er Lunes)
    await page.getByRole('button', { name: /Programar Salida/i }).click();
    const progDialog = page.getByRole('dialog', { name: /Programar agenda de reparto/i });
    await expect(progDialog).toBeVisible();

    // Verificar bloqueo de scroll del fondo y que click fuera del modal no lo cierra
    const lockStateOpen = await page.evaluate(() => ({
      hasClass: document.documentElement.classList.contains('ge-modal-open'),
      bodyOverflow: getComputedStyle(document.body).overflow,
    }));
    expect(lockStateOpen.hasClass).toBe(true);
    expect(lockStateOpen.bodyOverflow).toBe('hidden');
    await progDialog.click({ position: { x: 8, y: 8 } });
    await expect(progDialog).toBeVisible();

    await expect(progDialog.getByRole('button', { name: /Cíclica \(recurrente\)/i })).toHaveAttribute('aria-pressed', 'true');
    await expect(progDialog.getByLabel('Periodicidad')).toHaveValue('semanal');

    await progDialog.getByLabel('Periodicidad').selectOption('mensual');
    await progDialog.getByLabel('Variación mensual').selectOption('ordinal_semana');
    await progDialog.getByLabel('Ordinal de semana').selectOption('1');
    await progDialog.getByLabel('Día de semana mensual').selectOption('1');
    await progDialog.getByLabel('Tipo de finalización').selectOption('ocurrencias');
    await progDialog.getByLabel('Cantidad de salidas').fill('2');
    await progDialog.getByLabel('Observaciones de agenda').fill('E2E Serie Mensual');
    await progDialog.getByRole('button', { name: /Generar Agenda/i }).click();

    await expect(page.getByText(/Agenda cíclica programada/i)).toBeVisible();
    await expect(page.getByText(/El 1er lunes del mes/i).first()).toBeVisible();

    // 2) Programación por única vez en fecha futura dentro del mes actual
    await page.getByRole('button', { name: /Programar Salida/i }).click();
    await progDialog.getByRole('button', { name: /Por única vez/i }).click();
    await expect(progDialog.getByRole('button', { name: /Por única vez/i })).toHaveAttribute('aria-pressed', 'true');
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = String(now.getMonth() + 1).padStart(2, '0');
    const singleDate = `${currentYear}-${currentMonth}-28`;
    await progDialog.getByLabel('Fecha de inicio').fill(singleDate);
    await progDialog.getByLabel('Observaciones de agenda').fill('E2E Salida Unica');
    await progDialog.getByRole('button', { name: /Generar Agenda/i }).click();

    await expect(page.getByText(new RegExp(`Salida única programada para el ${singleDate}`, 'i'))).toBeVisible();

    // 3) Cambiar a Calendario mensual y verificar navegación entre meses + botón Hoy
    await page.getByRole('tab', { name: /Calendario mensual/i }).click();
    const calGrid = page.getByRole('grid', { name: /Calendario mensual de reparto/i });
    await expect(calGrid).toBeVisible();
    await expect(calGrid.getByText('Lun', { exact: true })).toBeVisible();
    await expect(calGrid.getByText('Dom', { exact: true })).toBeVisible();

    const monthTitleLocator = page.getByTestId('calendar-month-title');
    const initialMonthTitle = (await monthTitleLocator.innerText()).trim();
    await shot(page, 'agenda-calendario.png');

    await page.getByRole('button', { name: /Mes siguiente/i }).click();
    await expect(monthTitleLocator).not.toHaveText(initialMonthTitle);
    await page.getByRole('button', { name: /^Hoy$/i }).click();
    await expect(monthTitleLocator).toHaveText(initialMonthTitle);

    // 4) Resumen Semanal y Mensual a Operarios
    await page.getByRole('button', { name: /Resumen a Operarios/i }).click();
    const resDialog = page.getByRole('dialog', { name: /Resumen de reparto para operarios/i });
    await expect(resDialog).toBeVisible();
    await expect(resDialog.getByText(/Período: Semana del/i)).toBeVisible();

    await resDialog.getByRole('button', { name: /^Mensual$/i }).click();
    await expect(resDialog.getByText(/Carlos Méndez/i)).toBeVisible();
    await expect(resDialog.getByRole('link', { name: /WhatsApp/i }).first()).toBeVisible();
    await shot(page, 'agenda-resumen-operario.png');

    await resDialog.getByRole('button', { name: /Enviar Resumen/i }).click();
    await expect(resDialog.getByText(/Resumen mensual enviado a \d+ operario/i)).toBeVisible();
    await resDialog.getByRole('button', { name: /Cerrar resumen operarios/i }).click();
    await expect(resDialog).toHaveCount(0);

    const lockStateClosed = await page.evaluate(() => document.documentElement.classList.contains('ge-modal-open'));
    expect(lockStateClosed).toBe(false);

    // Limpieza final de datos E2E creados en este test
    await page.evaluate(async () => {
      const res = await fetch('/api/gestion/agenda', { credentials: 'include' });
      const data = await res.json();
      const seriesCleaned = new Set();
      for (const ag of data.agendas || []) {
        if ((ag.observaciones || '').startsWith('E2E ')) {
          if (ag.serie?.id && !seriesCleaned.has(ag.serie.id)) {
            seriesCleaned.add(ag.serie.id);
            await fetch(`/api/gestion/agenda/series/${ag.serie.id}`, { method: 'DELETE', credentials: 'include' });
          }
          await fetch(`/api/gestion/agenda/${ag.id}`, { method: 'DELETE', credentials: 'include' });
        }
      }
    });
  });
});
