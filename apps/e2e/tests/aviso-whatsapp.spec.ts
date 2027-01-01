import { expect, type Page, test } from '@playwright/test';
import { ADMIN, API, consultar, prepararTaller } from './apoyo.js';

const TITULO = 'Tus clientes no tienen cómo escribirte';

/** Taller con el tablero a la vista (sin primeros pasos) y sin ningún dato de contacto. */
async function dejarSinContacto() {
  await consultar(
    `UPDATE configuracion_taller SET whatsapp = NULL, correo_contacto = NULL,
       pasos_omitidos = ARRAY['MOTO', 'ENLACE', 'HORARIO', 'SERVICIOS', 'PAGO', 'EQUIPO']
     WHERE taller_id = (SELECT id FROM taller WHERE slug = $1)`,
    ['taller-demo'],
  );
}

async function entrar(page: Page) {
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/taller$/);
}

test.beforeEach(async () => {
  await prepararTaller();
  await dejarSinContacto();
});

test('la administración escribe el WhatsApp en el tablero y sale en la página del taller', async ({
  page,
}) => {
  await entrar(page);
  const aviso = page.getByRole('region', { name: TITULO });
  await aviso.getByLabel('WhatsApp del taller').fill('604 123');
  await aviso.getByRole('button', { name: 'Guardar' }).click();
  await expect(aviso.getByRole('alert')).toContainText('celular de 10 dígitos');

  await aviso.getByLabel('WhatsApp del taller').fill('+57 300 123 4567');
  await aviso.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Tus clientes ya pueden escribirte por WhatsApp.')).toBeVisible();

  const vitrina = (await (await fetch(`${API}/configuracion/vitrina`)).json()) as {
    whatsapp: string | null;
  };
  expect(vitrina.whatsapp).toBe('3001234567');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Órdenes en el taller' })).toBeVisible();
  await expect(aviso).toHaveCount(0);
});

test('"Ahora no" lo quita y no vuelve a salir al recargar', async ({ page }) => {
  await entrar(page);
  const aviso = page.getByRole('region', { name: TITULO });
  await aviso.getByRole('button', { name: 'Ahora no' }).click();
  await expect(aviso).toHaveCount(0);

  const configuracion = page.waitForResponse((r) => r.url().endsWith('/api/configuracion'));
  await page.reload();
  await configuracion;
  await expect(page.getByRole('heading', { name: 'Órdenes en el taller' })).toBeVisible();
  await expect(aviso).toHaveCount(0);
});
