import { expect, test } from '@playwright/test';
import { ADMIN } from './apoyo.js';

test.use({
  permissions: ['geolocation'],
  geolocation: { latitude: 6.2442, longitude: -75.5812, accuracy: 20 },
});

test('administración publica y quita la ubicación del taller', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('taller-inicial.recorrido-menu', '1'));
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);

  await page.goto('/taller/configuracion/ubicacion');
  await page.getByRole('button', { name: /mi ubicación/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Ubicación guardada' })).toBeVisible();

  // Recargar vuelve a leer del servidor: el punto quedó guardado.
  await page.reload();
  await expect(page.getByRole('link', { name: 'Ver el punto en el mapa' })).toHaveAttribute(
    'href',
    /6\.2442,-75\.5812/,
  );
  await page.getByRole('button', { name: 'Dejar de aparecer' }).click();
  await expect(page.getByText('Tu taller no aparece en la búsqueda.')).toBeVisible();
});
