import { randomInt, randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import { ADMIN, consultar, registrarVehiculoDePrueba, URL_BASE } from './apoyo.js';

const DIA_MS = 86_400_000;

async function entrar(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('taller-inicial.recorrido-menu', '1'));
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);
}

test('administración abre la caja, registra un egreso, la cierra y la reabre', async ({ page }) => {
  // Un día pasado al azar: solo cabe una caja por fecha y ese día no tiene pagos.
  const fecha = new Date(Date.now() - randomInt(400, 4_000) * DIA_MS).toISOString().slice(0, 10);
  await entrar(page);
  await page.goto('/taller/caja');

  await page.getByLabel('Fecha de apertura').fill(fecha);
  await page.getByLabel('Base en efectivo (COP)').fill('100000');
  await page.getByRole('button', { name: 'Abrir caja' }).click();
  await expect(page.getByRole('heading', { name: /Abierta$/ })).toBeVisible();

  await page.getByLabel('Valor del egreso (COP)').fill('20000');
  await page.getByLabel('Motivo del egreso').fill('Almuerzo del equipo');
  await page.getByRole('button', { name: 'Registrar egreso' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Almuerzo del equipo' })).toBeVisible();

  await page.getByLabel('Contado en Efectivo').fill('80000');
  for (const medio of ['Transferencia bancaria', 'Tarjeta', 'Transferencia (Bre-B)', 'Otro medio'])
    await page.getByLabel(`Contado en ${medio}`).fill('0');
  await page.getByRole('button', { name: 'Cerrar caja' }).click();
  await expect(page.getByRole('heading', { name: /Cerrada$/ })).toBeVisible();

  // Consultar vuelve a leer del servidor: la caja quedó guardada.
  await page.getByRole('button', { name: 'Consultar' }).click();
  await expect(page.getByRole('heading', { name: /Cerrada$/ })).toBeVisible();

  await page.getByLabel('Motivo de reapertura').fill('Faltó un egreso');
  await page.getByRole('button', { name: 'Reabrir caja' }).click();
  await expect(page.getByRole('heading', { name: /Abierta$/ })).toBeVisible();
});

test('al cancelar una orden con anticipo, recepción registra la devolución', async ({ page }) => {
  const ordenId = randomUUID();
  const modelo = `Cancelada ${ordenId.slice(0, 8)}`;
  await registrarVehiculoDePrueba(new URL(URL_BASE).hostname.split('.')[0]!, modelo);
  await consultar(
    `WITH nueva AS (
       INSERT INTO orden (id, taller_id, numero, moto_id, estado, km_ingreso, gasolina_ingreso, firma_ingreso_key, total, actualizada_en)
       SELECT $1::uuid, m.taller_id, $3::int, m.id, 'CANCELADA', 1, 50, 'firma', 80000, now()
       FROM moto m WHERE m.modelo = $2
       RETURNING id, taller_id
     )
     INSERT INTO pago (id, taller_id, orden_id, valor, metodo, tipo, registrado_por)
     SELECT gen_random_uuid(), n.taller_id, n.id, 50000, 'EFECTIVO', 'ABONO_RECEPCION', u.id
     FROM nueva n, usuario u WHERE u.email = $4`,
    [ordenId, modelo, String(randomInt(1_000_000, 2_000_000)), ADMIN.email],
  );
  await entrar(page);
  await page.goto(`/taller/ordenes/${ordenId}`);

  await expect(page.getByRole('heading', { name: 'Anticipo de la orden cancelada' })).toBeVisible();
  await page.getByRole('button', { name: 'Registrar devolución' }).click();
  await expect(page.getByLabel('Valor devuelto')).toHaveValue('50000');
  await page.getByRole('button', { name: 'Confirmar devolución' }).click();

  await expect(page.getByText('Devolución al cliente')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Registrar devolución' })).toHaveCount(0);
});
