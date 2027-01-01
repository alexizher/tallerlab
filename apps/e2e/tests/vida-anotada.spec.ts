import { expect, test } from '@playwright/test';
import { consultar, llamar, placaUnica, tokenAdmin } from './apoyo.js';
import { clienteConMoto, entrarComoAdmin, ordenEnDiagnostico } from './mostrador.js';

const ELITE = { marca: 'Nativa', modelo: 'Alteza 125', cilindraje: 125 };

/** Deja puesto un aceite de 10.000 km, como queda al entregar una orden. */
async function ponerAceite(motoId: string, ordenId: string): Promise<void> {
  await consultar(
    `INSERT INTO repuesto_instalado
       (id, taller_id, moto_id, orden_id, descripcion, marca, km_instalacion, instalado_en, vida_km)
     SELECT gen_random_uuid(), taller_id, $1::uuid, id, 'Aceite 10W40', 'Lubrio', 9000, now(), 10000
     FROM orden WHERE id = $2::uuid`,
    [motoId, ordenId],
  );
}

test.beforeEach(async ({ page }) => {
  await entrarComoAdmin(page);
});

test('quien pone la pieza escribe cada cuánto se cambia, aunque la sugerencia sea otra', async ({
  page,
}) => {
  const { id } = await ordenEnDiagnostico(ELITE);
  const token = await tokenAdmin();
  const { version } = (await llamar(token, 'GET', `/ordenes/${id}`)) as { version: number };
  await llamar(token, 'POST', `/ordenes/${id}/repuestos`, {
    descripcion: 'Aceite 10W40',
    procedencia: 'COMPRADO_FUERA',
    marca: 'Lubrio',
    cantidad: 1,
    precioUnitario: 60000,
    vida: { vidaKm: 3000, vidaTiempo: null, vidaUnidad: 'DIAS' },
    version,
  });

  await page.goto(`/taller/ordenes/${id}`);
  await expect(page.getByLabel('Cada cuántos km')).toHaveValue('3000');
  await page.getByLabel('Cada cuántos km').fill('7350');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Guardado. Al entregar el vehículo empieza a contar.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Cada cuántos km')).toHaveValue('7350');
});

test('al recibir manda lo que se anotó y el manual no pide otra vez el aceite', async ({
  page,
}) => {
  const placa = placaUnica();
  const { motoId } = await clienteConMoto(placa, ELITE);
  await ponerAceite(motoId, (await ordenEnDiagnostico(ELITE)).id);

  await page.goto('/taller/recepcion');
  await page.getByLabel('Placa', { exact: true }).fill(placa);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByRole('button', { name: /falla/i }).click();

  const puesto = page.getByRole('region', { name: 'Lo que se le puso en el taller' });
  await expect(puesto).toContainText('Aceite 10W40 Lubrio: le toca a los 19.000 km');
  await expect(puesto).toContainText('Se puso a los 9.000 km y dura 10.000 km');
  const manual = page.getByRole('region', { name: 'Revisión según el manual' });
  await manual.getByText(/Ver los \d+ trabajos/).click();
  await expect(manual).toContainText('filtro de aire');
  await expect(manual).not.toContainText('aceite de motor');

  await page.getByLabel('Kilometraje').fill('18600');
  await expect(puesto).toContainText('Aceite 10W40 Lubrio: ya le toca');
});

test('la cotización cuenta desde el aceite que tiene puesto', async ({ page }) => {
  const { id, motoId } = await ordenEnDiagnostico(ELITE);
  await ponerAceite(motoId, id);
  await page.goto(`/taller/ordenes/${id}`);
  await page.getByRole('button', { name: 'Cotizar repuesto o mano de obra' }).click();
  const sugerencia = page.getByRole('region', { name: 'Puedes decirle al cliente' });

  // El filtro no está anotado: vale el manual. El aceite tiene 3.000 km de uso y dura 10.000.
  await page.getByLabel('Qué se necesita').fill('Filtro de aire');
  await expect(sugerencia).toContainText('cada 12.000 km');
  await page.getByLabel('Qué se necesita').fill('Aceite 20W50');
  await expect(sugerencia).toBeHidden();
});
