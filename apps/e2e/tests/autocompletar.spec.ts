import { expect, test } from '@playwright/test';
import { llamar, placaUnica, sufijo, tokenAdmin } from './apoyo.js';
import { clienteConMoto, entrarComoAdmin, ordenEnDiagnostico } from './mostrador.js';

const KTZ = { marca: 'Kuntur', modelo: 'KTZ 125', cilindraje: 125 };

test.beforeEach(async ({ page }) => {
  await entrarComoAdmin(page);
});

test('al cotizar propone el motivo de la ficha y la marca y el precio de la última vez', async ({
  page,
}) => {
  const pieza = `Bombillo ${sufijo()}`;
  const token = await tokenAdmin();
  const anterior = await ordenEnDiagnostico(KTZ);
  const { version } = (await llamar(token, 'GET', `/ordenes/${anterior.id}`)) as {
    version: number;
  };
  await llamar(token, 'POST', `/ordenes/${anterior.id}/repuestos`, {
    descripcion: pieza,
    procedencia: 'COMPRADO_FUERA',
    marca: 'Lumina',
    cantidad: 1,
    precioUnitario: 23000,
    vida: { vidaKm: null, vidaTiempo: null, vidaUnidad: 'DIAS' },
    version,
  });

  const { id } = await ordenEnDiagnostico(KTZ);
  await page.goto(`/taller/ordenes/${id}`);
  await page.getByRole('button', { name: 'Cotizar repuesto o mano de obra' }).click();
  await page.getByLabel('Qué se necesita').fill(pieza);
  await page.getByRole('button', { name: 'Lumina' }).click();
  await expect(page.getByLabel('Marca', { exact: true })).toHaveValue('Lumina');
  await page
    .getByRole('region', { name: 'Lo que cobraste la última vez' })
    .getByRole('button', { name: /23\.000, Kuntur KTZ 125/ })
    .click();
  await expect(page.getByLabel('Precio por unidad (pesos)')).toHaveValue('23000');

  // La orden entró con 12.000 km y el filtro se cambia cada 6.000.
  await page.getByLabel('Qué se necesita').fill('');
  await page.getByRole('button', { name: 'Filtro de aire', exact: true }).click();
  await page.getByRole('button', { name: /cada 6\.000 km y tu moto tiene 12\.000 km/ }).click();
  await expect(page.getByLabel('Por qué hace falta')).toHaveValue(/^El plan de mantenimiento/);
});

test('la pieza que trae el cliente se guarda sin marca', async ({ page }) => {
  const { id } = await ordenEnDiagnostico(KTZ);
  await page.goto(`/taller/ordenes/${id}`);
  await page.getByRole('button', { name: 'Agregar repuesto a la orden' }).click();
  await page.getByLabel('Procedencia').selectOption('TRAIDO_POR_CLIENTE');
  await page.getByLabel('Qué se necesita').fill('Espejo derecho');
  await page.getByRole('button', { name: 'Guardar en la orden' }).click();
  await expect(page.getByRole('cell', { name: /Espejo derecho/ })).toBeVisible();
});

test('la cotización sin orden usa la ficha del vehículo escogido', async ({ page }) => {
  const placa = placaUnica();
  await clienteConMoto(placa, KTZ);
  await page.goto('/taller/cotizaciones');
  await page.getByRole('button', { name: 'Nueva cotización' }).click();
  await page.getByLabel('Placa del vehículo').fill(placa);
  await page.getByRole('button', { name: 'Buscar vehículo' }).click();
  await page.getByRole('button', { name: 'Cambiar aceite de motor' }).click();
  await expect(page.getByLabel('Descripción')).toHaveValue('Cambiar aceite de motor');
  await page.getByLabel('Tipo de línea').selectOption('COMPRADO_FUERA');
  await page.getByLabel('Descripción').fill('');
  await page.getByRole('button', { name: 'Filtro de aire', exact: true }).click();
  await page.getByLabel('Precio por unidad (COP)').fill('30000');
  await page.getByRole('button', { name: 'Agregar línea' }).click();
  await expect(page.getByText(/1 × Filtro de aire · 30\.000 COP/)).toBeVisible();
});

test('al recibir muestra la revisión que corresponde al kilometraje', async ({ page }) => {
  const placa = placaUnica();
  await clienteConMoto(placa, KTZ);
  await page.goto('/taller/recepcion');
  await page.getByLabel('Placa', { exact: true }).fill(placa);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByRole('button', { name: /falla/i }).click();
  const revision = page.getByRole('region', { name: 'Revisión según el manual' });
  await expect(revision).toContainText('la revisión de 12.000 km');
  await expect(revision).toContainText('La que sigue es la de 15.000 km');
  await page.getByLabel('Kilometraje').fill('15100');
  await expect(revision).toContainText('la revisión de 15.000 km');
  await page.getByLabel('Kilometraje').fill('40000');
  await expect(revision).toBeHidden();
});

test('la falla ya vista en el modelo se registra otra vez sin escribirla', async ({ page }) => {
  const descripcion = `Tensor flojo ${sufijo()}`;
  const anterior = await ordenEnDiagnostico(KTZ);
  await llamar(await tokenAdmin(), 'POST', '/fallas-conocidas', {
    ordenId: anterior.id,
    descripcion,
    solucion: 'Cambiar el tensor',
  });
  const { id } = await ordenEnDiagnostico(KTZ);
  await page.goto(`/taller/ordenes/${id}`);
  await page.getByRole('button', { name: 'Registrar como falla conocida del modelo' }).click();
  await page.getByRole('button', { name: descripcion }).click();
  await expect(page.getByLabel('Cómo se arregla (opcional)')).toHaveValue('Cambiar el tensor');
  await page.getByRole('button', { name: 'Guardar', exact: true }).last().click();
  await expect(page.getByText('Quedó registrada para este modelo.')).toBeVisible();
});

test('el paquete de una revisión se llena con el manual del modelo', async ({ page }) => {
  await page.goto('/taller/configuracion/paquetes');
  await page
    .getByLabel('Llenar con el manual de un modelo (opcional)')
    .selectOption({ label: 'Kuntur KTZ 125' });
  await page.getByRole('button', { name: '6.000 km', exact: true }).click();
  await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue(
    'Revisión 6.000 km Kuntur KTZ 125',
  );
  await expect(page.getByLabel('Kilometraje de la revisión')).toHaveValue('6000');
  await expect(page.getByLabel('Qué se revisa (un punto por línea)')).toHaveValue(
    /Cambiar aceite de motor/,
  );
});

test('el repuesto nuevo sale de lo que usan los vehículos del taller', async ({ page }) => {
  await clienteConMoto(placaUnica(), KTZ);
  await page.goto('/taller/inventario');
  const nuevo = page.locator('form').filter({ hasText: 'Nuevo repuesto' });
  await nuevo.getByLabel('Nombre').fill('bujía');
  const opcion = nuevo
    .getByRole('region', { name: 'Lo que usan los vehículos que atiendes' })
    .getByRole('button')
    .first();
  const nombre = (await opcion.textContent()) ?? '';
  expect(nombre).toMatch(/bujía/i);
  await opcion.click();
  await expect(nuevo.getByLabel('Nombre')).toHaveValue(nombre);
});
