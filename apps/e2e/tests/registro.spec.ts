import { expect, test } from '@playwright/test';
import {
  EMAIL_REGISTRADO,
  PASSWORD_REGISTRADO,
  registrarTallerPorFormulario,
  TALLER_REGISTRADO,
  urlDeTaller,
  urlRaiz,
} from './apoyo.js';

test('un taller se registra solo, confirma el correo y entra a su subdominio', async ({ page }) => {
  await registrarTallerPorFormulario(page);

  const entrar = page.getByRole('link', { name: /Entrar a registrado\./ });
  await expect(entrar).toBeVisible();
  await expect(entrar).toHaveAttribute('href', /^https?:\/\/registrado\..+\/entrar$/);

  const api = `${urlDeTaller(TALLER_REGISTRADO)}/api`;
  const login = await fetch(`${api}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL_REGISTRADO, password: PASSWORD_REGISTRADO }),
  });
  expect(login.status).toBe(200);
  const { accessToken } = (await login.json()) as { accessToken: string };
  const bahia = await fetch(`${api}/bahias`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre: 'Bahía del registro' }),
  });
  expect(bahia.status).toBe(201);
});

test('con el plan Pro el subdominio queda como respaldo del dominio propio', async ({ page }) => {
  await page.goto(`${urlRaiz()}/registro?plan=PRO`);
  // Next deja el contenido un instante en una copia oculta y lo muestra después.
  await expect(page.locator('div[hidden][id^="S:"]')).toHaveCount(0);
  await expect(page.getByText('Tu propio dominio', { exact: true })).toBeVisible();
  await expect(page.getByText('Elegiste el plan Pro.')).toBeVisible();
  await expect(page.getByLabel('Dirección de respaldo en TallerLab')).toBeVisible();
  await expect(page.getByLabel('Dirección de tu taller')).toHaveCount(0);
});

test('con el plan Taller no se habla de dominio propio', async ({ page }) => {
  await page.goto(`${urlRaiz()}/registro?plan=TALLER`);
  await expect(page.getByLabel('Dirección de tu taller')).toBeVisible();
  await expect(page.getByText('Tu propio dominio', { exact: true })).toHaveCount(0);
});
