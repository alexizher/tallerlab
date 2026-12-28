import { expect, test } from '@playwright/test';
import { ADMIN, llamar, placaUnica, sufijo, tokenAdmin } from './apoyo.js';

test('mostrador cotiza, el cliente acepta sin cuenta y se recibe la moto con las líneas aceptadas', async ({
  page,
  browser,
}) => {
  const token = await tokenAdmin();
  const cliente = await llamar(token, 'POST', '/clientes', {
    email: `cotizacion.${sufijo()}@correo.example`,
    nombre: 'Cliente de cotización',
    telefono: `3${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`,
    aceptaTratamientoDatos: true,
  });
  expect(cliente).toMatchObject({ id: expect.any(String) });
  if (!cliente || typeof cliente !== 'object' || !('id' in cliente))
    throw new Error('El cliente no se creó.');
  const placa = placaUnica();
  await llamar(token, 'POST', `/clientes/${cliente.id}/motos`, {
    placa,
    marca: 'Kuntur',
    modelo: 'KMAX',
    anio: 2023,
    cilindraje: 155,
    kmActual: 10000,
  });
  await page.addInitScript(() => localStorage.setItem('taller-inicial.recorrido-menu', '1'));
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('link', { name: 'Cotizaciones' }).click();
  await page.getByRole('button', { name: 'Nueva cotización' }).click();
  await page.getByLabel('Placa del vehículo').fill(placa);
  await page.getByRole('button', { name: 'Buscar vehículo' }).click();
  await expect(page.getByText(`${placa} · Kuntur KMAX`)).toBeVisible();
  await page.getByLabel('Descripción').fill('Instalación de bombillos');
  await page.getByLabel('Precio por unidad (COP)').fill('24000');
  await page.getByRole('button', { name: 'Agregar línea' }).click();
  await page.getByLabel('Tipo de línea').selectOption('COMPRADO_FUERA');
  await page.getByLabel('Descripción').fill('Bombillos de repuesto');
  await page.getByLabel('Cantidad').fill('2');
  await page.getByLabel('Precio por unidad (COP)').fill('18000');
  await page.getByRole('button', { name: 'Agregar línea' }).click();
  await page.getByRole('button', { name: 'Crear cotización' }).click();

  const enlace = page.getByRole('link', { name: 'Vista del cliente' });
  await expect(enlace).toBeVisible();
  const ruta = await enlace.getAttribute('href');
  if (!ruta) throw new Error('Falta el enlace de la cotización.');
  const anonimo = await browser.newContext();
  try {
    const clientePagina = await anonimo.newPage();
    await clientePagina.goto(new URL(ruta, page.url()).href);
    await expect(clientePagina.getByText('Bombillos de repuesto')).toBeVisible();
    await clientePagina.getByRole('button', { name: 'Aceptar cotización' }).click();
    await expect(clientePagina.getByText(/^Aceptada/)).toBeVisible();
  } finally {
    await anonimo.close();
  }

  await page.getByRole('combobox', { name: 'Estado', exact: true }).selectOption('ACEPTADA');
  await page.getByRole('button', { name: new RegExp(placa) }).click();
  await page.getByRole('button', { name: 'Convertir en orden' }).click();
  await page.getByRole('button', { name: '3/4' }).click();
  const lienzo = page.getByLabel('Firma del cliente');
  await lienzo.scrollIntoViewIfNeeded();
  const caja = await lienzo.boundingBox();
  if (!caja) throw new Error('No se ve la firma.');
  await page.mouse.move(caja.x + 25, caja.y + 55);
  await page.mouse.down();
  await page.mouse.move(caja.x + 150, caja.y + 95, { steps: 12 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Crear orden' }).click();
  await expect(page.getByRole('heading', { name: /^Orden \d+$/ })).toBeVisible({ timeout: 20_000 });
  const manoDeObra = page.getByRole('row').filter({
    has: page.getByRole('cell', { name: 'Instalación de bombillos', exact: true }),
  });
  const repuesto = page.getByRole('row').filter({
    has: page.getByRole('cell', { name: /Bombillos de repuesto/ }),
  });
  await expect(manoDeObra.getByRole('cell', { name: /24[.,]000/ })).toBeVisible();
  await expect(repuesto.getByRole('cell', { name: /36[.,]000/ })).toBeVisible();
});
