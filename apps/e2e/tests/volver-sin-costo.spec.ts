import { expect, test } from '@playwright/test';
import { consultar } from './apoyo.js';
import { entrarComoAdmin, ordenEnDiagnostico } from './mostrador.js';

const CARRO = { marca: 'Cordillera', modelo: 'Onice', cilindraje: 1000 };

async function ordenConAlineacion(): ReturnType<typeof ordenEnDiagnostico> {
  const orden = await ordenEnDiagnostico(CARRO);
  await consultar(
    `INSERT INTO linea_orden
       (id, taller_id, orden_id, tipo, descripcion, cantidad, precio_unitario, origen)
     SELECT gen_random_uuid(), taller_id, id, 'MANO_OBRA', 'Alineación', 1, 80000, 'PAQUETE'
     FROM orden WHERE id = $1::uuid`,
    [orden.id],
  );
  return orden;
}

test('el taller anota la próxima alineación sin costo y la ve cuando el carro vuelve', async ({
  page,
}) => {
  const { id, motoId, placa } = await ordenConAlineacion();
  await entrarComoAdmin(page);
  await page.goto(`/taller/ordenes/${id}`);
  const volver = page.getByRole('region', { name: 'Cuándo debe volver' });
  await expect(volver).toContainText('No tiene que volver');
  await volver.getByText('Alineación').click();

  // Marcarla sin costo exige decir cuándo.
  await volver.getByLabel('Esa visita va sin costo').check();
  await volver.getByRole('button', { name: 'Guardar regreso' }).click();
  await expect(volver.getByRole('status')).toHaveText(
    'Escribe en cuánto tiempo o en cuántos km debe volver.',
  );
  await volver.getByLabel('Vuelve en cuánto tiempo').fill('45');
  await volver.getByRole('button', { name: 'Guardar regreso' }).click();
  await expect(volver).toContainText('Vuelve en 45 días, sin costo');

  await consultar(
    `UPDATE orden SET estado = 'ENTREGADA', entregada_en = now() WHERE id = $1::uuid`,
    [id],
  );
  await page.goto('/taller/recepcion');
  await page.getByLabel('Placa', { exact: true }).fill(placa);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByRole('button', { name: /falla/i }).click();
  const pendiente = page.getByRole('region', { name: 'Visitas que quedaron pendientes' });
  await expect(pendiente).toContainText('Alineación, sin costo');
  await expect(pendiente).toContainText('Se le dijo en la orden');

  const otra = await ordenEnDiagnostico(CARRO);
  await consultar('UPDATE orden SET moto_id = $1::uuid WHERE id = $2::uuid', [motoId, otra.id]);
  await page.goto(`/taller/ordenes/${otra.id}`);
  await pendiente.getByRole('button', { name: 'Ya se le hizo' }).click();
  await expect(pendiente).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { name: /Orden/ }).first()).toBeVisible();
  await expect(pendiente).toBeHidden();
});
