import { expect, test } from '@playwright/test';
import { API, enlaceDeAcceso, sufijo } from './apoyo.js';

test('el enlace del correo abre la sesión, retira el secreto y no se reutiliza', async ({
  page,
}) => {
  const email = `enlace-${sufijo()}@example.com`;
  const registro = await page.request.post(`${API}/auth/registro`, {
    data: { email, nombre: 'Cliente Enlace', aceptaTratamientoDatos: true },
  });
  expect(registro.status()).toBe(201);
  await page.request.post(`${API}/auth/otp/solicitar`, { data: { email } });
  const enlace = await enlaceDeAcceso(email);
  await page.goto(enlace);
  await expect(page).toHaveURL(/\/mi-moto$/);
  await expect(page.getByRole('heading', { name: 'Tus vehículos' })).toBeVisible();
  expect((await page.context().cookies()).some((c) => c.name === 'am_sesion' && c.httpOnly)).toBe(
    true,
  );
  await page.getByRole('button', { name: 'Salir', exact: true }).click();
  await page.goto(enlace);
  await expect(page.getByRole('main').getByRole('alert')).toContainText('venció o ya se usó');
  expect(new URL(page.url()).hash).toBe('');
});
