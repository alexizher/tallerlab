import { expect, test } from '@playwright/test';
import { ADMIN } from './apoyo.js';

test('suscripción: se abre dentro del panel del taller y la ruta vieja redirige', async ({
  page,
}) => {
  // Sin el recorrido del menú, que se abre solo en la primera visita.
  await page.addInitScript(() => localStorage.setItem('taller-inicial.recorrido-menu', '1'));

  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);

  const menu = page.getByRole('navigation', { name: 'Secciones del taller' });
  await menu.getByRole('link', { name: 'Suscripción' }).click();
  await expect(page).toHaveURL(/\/taller\/suscripcion$/);
  await expect(page.getByRole('heading', { name: 'Suscripción', level: 1 })).toBeVisible();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Suscripción' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('heading', { name: 'Historial de pagos' })).toBeVisible();

  await page.goto('/suscripcion?pagosim=ok#pago');
  await expect(page).toHaveURL(/\/taller\/suscripcion\?pagosim=ok#pago$/);
  await expect(menu).toBeVisible();
});
