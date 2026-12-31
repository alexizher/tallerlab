import { expect, test } from '@playwright/test';
import {
  ADMIN,
  crearHistorialDePrueba,
  crearOperadorPlataforma,
  OPERADOR,
  registrarTallerDePrueba,
  urlRaiz,
} from './apoyo.js';

const SLUG = 'historial-largo';
const NOMBRE = 'Taller con historia';

test('el historial de un taller se ve por páginas y junta los canales de un aviso', async ({
  page,
}) => {
  await crearOperadorPlataforma();
  await registrarTallerDePrueba(SLUG, NOMBRE);
  await crearHistorialDePrueba(SLUG, 23);
  await page.goto(`${urlRaiz()}/plataforma/admin`);
  await page.getByLabel('Correo').fill(OPERADOR);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByLabel('Nombre o subdominio').fill(SLUG);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.getByRole('button', { name: NOMBRE }).click();
  await page.getByRole('button', { name: 'Historial', exact: true }).click();

  const historial = page.getByRole('region', { name: 'Historial del taller' });
  await expect(historial.getByRole('listitem')).toHaveCount(10);
  await expect(historial.getByText('Página 1 de 3 · 23 en total')).toBeVisible();
  await historial.getByRole('button', { name: 'Siguiente' }).click();
  await historial.getByRole('button', { name: 'Siguiente' }).click();
  await expect(historial.getByRole('listitem')).toHaveCount(3);
  await expect(historial.getByRole('button', { name: 'Siguiente' })).toBeDisabled();

  await historial.getByRole('button', { name: 'Avisos enviados' }).click();
  await expect(historial.getByText('Página 1 de 3 · 23 en total')).toBeVisible();
  await expect(historial.getByRole('listitem').first()).toContainText(
    'Por correo al taller y Telegram',
  );
});
