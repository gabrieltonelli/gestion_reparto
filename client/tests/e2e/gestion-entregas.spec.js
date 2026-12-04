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
  test('1. Login Admin, verificación de seguridad en DOM y Dashboard Claro/Oscuro', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Gestión de Entregas/i })).toBeVisible();
    await shot(page, 'login.png');

    // Login real con credenciales de administrador
    await page.getByPlaceholder('usuario@empresa.com').fill('admin@entregas.local');
    await page.getByPlaceholder('••••••••').fill('Admin2026!');
    await page.getByRole('button', { name: /Ingresar con Email/i }).click();

    await page.waitForURL('**/gestion');
    await expect(page.getByText(/Dashboard Ejecutivo/i)).toBeVisible();

    // Verificar que no haya tokens ni roles expuestos en localStorage/sessionStorage
    const storageDump = await page.evaluate(() => ({
      lsKeys: Object.keys(localStorage).filter((k) => k !== 'ge_theme'),
      ssKeys: Object.keys(sessionStorage),
    }));
    expect(storageDump.lsKeys).toEqual([]);
    expect(storageDump.ssKeys).toEqual([]);

    await shot(page, 'dashboard-light.png');

    // Cambiar a modo oscuro
    await page.getByRole('button', { name: /Cambiar tema claro\/oscuro/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await shot(page, 'dashboard-dark.png');

    // Volver a modo claro para capturas consistentes
    await page.getByRole('button', { name: /Cambiar tema claro\/oscuro/i }).click();
  });

  test('2. Flujo App Gestión: Clientes QR, Recorridos M:N, Agenda, Cta Cte, Mapa en Vivo, Usuarios y Auditoría', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Administrador de Gestión/i }).click();
    await page.waitForURL('**/gestion');

    // Clientes y Modal QR
    await page.getByRole('link', { name: /Clientes y QR/i }).click();
    await expect(page.getByText('Estudio Contable Vidal & Asoc.')).toBeVisible();
    await page.getByRole('button', { name: /^QR$/i }).first().click();
    await expect(page.getByRole('dialog', { name: /Código QR del Cliente/i })).toBeVisible();
    await shot(page, 'clientes-qr.png');
    await page.getByRole('dialog').getByRole('button').first().click();

    // Recorridos M:N
    await page.getByRole('link', { name: /Recorridos/i }).click();
    await expect(page.getByText(/Ruta Centro/i)).toBeVisible();
    await shot(page, 'recorridos.png');

    // Agenda Reparto
    await page.getByRole('link', { name: /Agenda Reparto/i }).click();
    await expect(page.getByText(/Agenda de Reparto y Despacho/i)).toBeVisible();
    await shot(page, 'agenda.png');

    // Cuenta Corriente y registro de pago
    await page.getByRole('link', { name: /Cuenta Corriente/i }).click();
    await expect(page.getByText(/Saldos por Cliente/i)).toBeVisible();
    await page.getByRole('button', { name: /Registrar Pago \/ Ajuste/i }).click();
    await page.locator('input[type="number"]').fill('1000');
    await page.getByRole('button', { name: /Guardar Movimiento/i }).click();
    await expect(page.getByText(/Movimiento registrado correctamente/i)).toBeVisible();
    await shot(page, 'cuenta-corriente.png');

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

  test('3. App de Operario (Mobile 390x844): Ruta, Entrega + Pago y Reclamo', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login');
    await page.getByRole('button', { name: /Operario 1/i }).click();
    await page.waitForURL('**/operario');

    await expect(page.getByText(/Geolocalización en vivo/i)).toBeVisible();
    await expect(page.getByText(/Laura Gómez/i)).toBeVisible();
    await shot(page, 'operario-mobile-ruta.png');

    // Enviar ubicación simulada
    await page.getByRole('button', { name: /Enviar Ubicación Ahora/i }).click();
    await expect(page.getByText(/Ubicación enviada/i)).toBeVisible();

    // Abrir modal de entrega en una parada pendiente
    await page.getByRole('button', { name: /Registrar Entrega \/ Pago/i }).first().click();
    await expect(page.getByText(/Confirmar Entrega/i)).toBeVisible();
    await shot(page, 'operario-mobile-entrega.png');
    await page.getByRole('button', { name: /Confirmar Entrega/i }).click();

    // Ir a pestaña Reclamos y registrar uno
    await page.getByRole('link', { name: /Reclamos/i }).click();
    await page.getByPlaceholder(/Bidón dañado/i).fill('Envase con tapa floja');
    await page.locator('textarea').fill('Cliente solicitó reemplazo de bidón en la próxima visita.');
    await page.getByRole('button', { name: /Enviar a Gestión/i }).click();
    await expect(page.getByText(/Ticket .* enviado a Administración/i)).toBeVisible();
  });

  test('4. App del Cliente vía QR (Mobile 390x844) + Gestión de Solicitudes + Feedback', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/cliente/qr-cli-002-laura-gomez');
    await expect(page.getByText(/Laura Gómez/i)).toBeVisible();
    // Verificar que no se muestran saldos financieros sensibles en el portal QR
    await expect(page.locator('body')).not.toContainText('saldo_cuenta_corriente');

    await page.getByPlaceholder(/Sumar 2 bidones/i).fill('Pedido extra fin de semana');
    await page.locator('textarea').fill('Necesito 2 bidones de 20L adicionales el sábado.');
    await shot(page, 'cliente-qr-mobile.png');
    await page.getByRole('button', { name: /Enviar Solicitud/i }).click();
    await expect(page.getByText(/¡Solicitud Enviada!/i)).toBeVisible();

    // Volver a desktop para revisar bandeja de solicitudes y modal de Feedback
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');
    await page.getByRole('button', { name: /SysAdmin/i }).click();
    await page.waitForURL('**/gestion');

    await page.getByRole('link', { name: /Solicitudes \/ QR/i }).click();
    await expect(page.getByText('Pedido extra fin de semana')).toBeVisible();
    await shot(page, 'solicitudes.png');

    // Probar modal de Feedback
    await page.getByRole('button', { name: /Feedback/i }).click();
    await expect(page.getByRole('dialog', { name: /Feedback de la aplicación/i })).toBeVisible();
    await page.locator('dialog textarea, [role="dialog"] textarea').fill('Excelente flujo de seguimiento en ruta y QR.');
    await page.getByRole('button', { name: /Enviar Feedback/i }).click();
    await expect(page.getByText(/Gracias por tu comentario/i)).toBeVisible();
  });
});
