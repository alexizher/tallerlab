import { expect, test } from '@playwright/test';
import { ADMIN, crearSegundoTaller, SEGUNDO_TALLER, urlDeTaller } from './apoyo.js';

const ENLACE = 'https://t.me/tallerlab_prueba_bot?start=codigo';

test('sin bot no aparece Avisos; con bot, el taller lo activa y lo desactiva', async ({ page }) => {
  const estado = { disponible: false, vinculado: false };
  await page.route('**/api/notificaciones/telegram**', async (ruta) => {
    const metodo = ruta.request().method();
    if (metodo === 'POST') {
      estado.vinculado = true;
      await ruta.fulfill({ json: { url: ENLACE, venceEn: '2030-01-01T00:00:00.000Z' } });
    } else if (metodo === 'DELETE') {
      estado.vinculado = false;
      await ruta.fulfill({ status: 204 });
    } else {
      await ruta.fulfill({ json: estado });
    }
  });
  await page.route('https://t.me/**', (ruta) =>
    ruta.fulfill({ contentType: 'text/html', body: '<h1>Chat del bot</h1>' }),
  );
  await page.addInitScript(() => localStorage.setItem('taller-inicial.recorrido-menu', '1'));
  await crearSegundoTaller();
  await page.goto(`${urlDeTaller(SEGUNDO_TALLER)}/entrar`);
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);
  const menu = page.getByRole('link', { name: 'Avisos', exact: true });
  await expect(page.getByRole('link', { name: 'Clientes', exact: true })).toBeVisible();
  await expect(menu).toHaveCount(0);

  estado.disponible = true;
  await page.reload();
  await menu.click();
  await page.getByRole('button', { name: 'Activar avisos por Telegram' }).click();
  await expect(page.getByRole('heading', { name: 'Chat del bot' })).toBeVisible();
  expect(page.url()).toBe(ENLACE);

  await page.goBack();
  await expect(page.getByText('Tu cuenta está vinculada a Telegram.')).toBeVisible();
  await page.getByRole('button', { name: 'Desactivar avisos por Telegram' }).click();
  await expect(page.getByRole('button', { name: 'Activar avisos por Telegram' })).toBeVisible();
});
