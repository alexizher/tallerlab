import { expect, test } from '@playwright/test';
import {
  API,
  crearSegundoTaller,
  loginAdmin,
  NOMBRE_SEGUNDO_TALLER,
  SEGUNDO_TALLER,
  sufijo,
  urlDeTaller,
} from './apoyo.js';

test('dos talleres en subdominios distintos no se ven entre sí', async ({ page }) => {
  await crearSegundoTaller();
  const apiSegundo = `${urlDeTaller(SEGUNDO_TALLER)}/api`;
  const tokenPrimero = await loginAdmin(API);
  const tokenSegundo = await loginAdmin(apiSegundo);
  const nombre = `Solo del segundo ${sufijo()}`;

  const crear = await fetch(`${apiSegundo}/clientes`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenSegundo}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nombre,
      telefono: `3${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`,
      aceptaTratamientoDatos: true,
    }),
  });
  expect(crear.status).toBe(201);

  const buscar = async (api: string, token: string) =>
    (await (
      await fetch(`${api}/clientes?q=${encodeURIComponent(nombre)}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
    ).json()) as { nombre: string }[];
  expect((await buscar(apiSegundo, tokenSegundo)).map((c) => c.nombre)).toEqual([nombre]);
  expect(await buscar(API, tokenPrimero)).toEqual([]);

  // Un token de un taller no sirve en el subdominio del otro.
  const cruzado = await fetch(`${API}/clientes`, {
    headers: { Authorization: `Bearer ${tokenSegundo}` },
  });
  expect(cruzado.status).toBe(401);

  // La portada de cada subdominio trae el nombre de su taller.
  await page.goto(urlDeTaller(SEGUNDO_TALLER));
  await expect(page.getByText(NOMBRE_SEGUNDO_TALLER).first()).toBeVisible();
  await page.goto('/');
  await expect(page.getByText(NOMBRE_SEGUNDO_TALLER)).toHaveCount(0);
});

test('puede mostrar y ocultar la contraseña sin enviar el formulario', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/entrar');
  const password = page.getByLabel('Contraseña', { exact: true });
  await expect(password).toHaveAttribute('type', 'password');
  await expect(password).toHaveAttribute('autocomplete', 'current-password');
  await password.fill('clave-para-revisar');
  await page.getByRole('button', { name: 'Mostrar contraseña', exact: true }).focus();
  await page.keyboard.press('Space');
  await expect(password).toHaveAttribute('type', 'text');
  await expect(password).toHaveValue('clave-para-revisar');
  await page.getByRole('button', { name: 'Ocultar contraseña', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await expect(password).toHaveValue('clave-para-revisar');
  await expect(page).toHaveURL(/\/entrar$/);
});
