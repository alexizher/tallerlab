import { expect, type Page, test } from '@playwright/test';

const vitrina = {
  nombre: 'Taller El Pistón',
  vehiculos: 'MOTOS',
  razonSocial: null,
  nit: null,
  correoContacto: null,
  direccion: null,
  whatsapp: null,
  horario: null,
  logoUrl: null,
  colorPrimario: null,
  colorSecundario: null,
  ingresoTitulo: null,
  ingresoTexto: null,
};
const LOGO = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>';

async function abrir(page: Page, cambios: object = {}) {
  await page.route('**/api/**', (ruta) =>
    new URL(ruta.request().url()).pathname.endsWith('/configuracion/vitrina')
      ? ruta.fulfill({ json: { ...vitrina, ...cambios } })
      : ruta.fulfill({ status: 401, json: { message: 'Sin sesión' } }),
  );
  await page.goto('/entrar');
}

test('el ingreso usa el nombre, el logo, el color y los textos del taller', async ({ page }) => {
  await abrir(page, {
    logoUrl: LOGO,
    colorPrimario: '#7a1f3d',
    ingresoTitulo: 'Hola, equipo',
    ingresoTexto: 'Órdenes y agenda del taller',
  });
  const marca = page.locator('main header');
  await expect(marca).toContainText('Taller El Pistón');
  await expect(page.getByRole('heading', { level: 1, name: 'Hola, equipo' })).toBeVisible();
  await expect(page.getByText('Órdenes y agenda del taller')).toBeVisible();
  await expect(marca.locator('img')).toHaveAttribute('src', LOGO);
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toHaveCSS(
    'background-color',
    'rgb(122, 31, 61)',
  );
});

test('sin marca propia el ingreso muestra los textos de siempre y cabe en el celular', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Entrar al taller' })).toBeVisible();
  await expect(page.getByRole('button', { name: '¿Olvidaste tu contraseña?' })).toBeVisible();
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBe(0);
});
