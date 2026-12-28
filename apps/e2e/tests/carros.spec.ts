import { expect, type Page, test } from '@playwright/test';
import {
  ADMIN,
  crearSegundoTaller,
  placaUnica,
  SEGUNDO_TALLER,
  sufijo,
  urlDeTaller,
} from './apoyo.js';

/** Tres letras y tres números. */
const placaDeCarro = () => placaUnica().slice(0, 3) + sufijo().slice(0, 3);

async function entrarAlTaller(page: Page): Promise<string> {
  await page.addInitScript(() => localStorage.setItem('taller-inicial.recorrido-menu', '1'));
  await crearSegundoTaller();
  const taller = urlDeTaller(SEGUNDO_TALLER);
  await page.goto(`${taller}/entrar`);
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);
  return taller;
}

async function firmar(page: Page): Promise<void> {
  const lienzo = page.getByLabel('Firma del cliente');
  await lienzo.scrollIntoViewIfNeeded();
  const caja = (await lienzo.boundingBox())!;
  await page.mouse.move(caja.x + 30, caja.y + 60);
  await page.mouse.down();
  for (let i = 1; i <= 15; i++)
    await page.mouse.move(caja.x + 30 + i * 12, caja.y + 60 + (i % 2) * 20);
  await page.mouse.up();
}

test('un taller activa carros, registra uno y lo recibe con su propia lista de revisión', async ({
  page,
}) => {
  const taller = await entrarAlTaller(page);
  await page.goto(`${taller}/taller/configuracion/vehiculos`);
  await page.getByRole('radio', { name: 'Motos y carros' }).check();
  await page.getByRole('button', { name: 'Guardar vehículos' }).click();
  await expect(page.getByText('Cambio guardado.')).toBeVisible();

  const placa = placaDeCarro();
  await page.goto(`${taller}/taller/recepcion`);
  await expect(page.getByPlaceholder('ABC123 o ABC12D')).toBeVisible();
  await page.getByLabel('Placa').fill(placa);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByRole('heading', { name: 'Vehículo nuevo en el taller' })).toBeVisible();

  await page.getByLabel('Marca').fill('Ribera');
  await page.getByLabel('Modelo').fill('Lagos');
  await expect(page.getByLabel('Cilindraje (cc)')).toHaveValue('1598');
  await expect(page.locator('datalist option[value="MXT"]')).toHaveCount(0);
  await page.getByLabel('Año').fill('2020');
  await page.getByLabel('Kilometraje').fill('50000');
  await page.getByLabel('Nombre del dueño').fill('Dueño de Carro');
  await page.getByLabel('Celular del dueño').fill(`3001${sufijo()}0`);
  await page.getByRole('checkbox', { name: /autoriza el tratamiento/ }).check();
  await page.getByRole('button', { name: 'Registrar y seguir' }).click();

  await page.getByRole('button', { name: 'Reparación por falla' }).click();
  await expect(page.getByRole('group', { name: 'Estado de Vidrios y parabrisas' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Estado de Sillín' })).toHaveCount(0);
  await page.getByLabel(/reporta el cliente/).fill('Vibra al frenar');
  await page.getByRole('button', { name: '1/2' }).click();
  await firmar(page);
  await page.getByRole('button', { name: 'Recibir el vehículo' }).click();

  await expect(page).toHaveURL(/\/taller\/ordenes\//, { timeout: 20_000 });
  await expect(
    page.getByRole('img', { name: `Placa ${placa.slice(0, 3)} ${placa.slice(3)}` }),
  ).toBeVisible();
  await expect(
    page.getByRole('article').getByText('Llanta de repuesto y herramienta'),
  ).toBeVisible();
});

test('un eléctrico se registra sin cilindraje y se recibe con el porcentaje de batería', async ({
  page,
}) => {
  const taller = await entrarAlTaller(page);
  await page.goto(`${taller}/taller/configuracion/vehiculos`);
  await page.getByRole('radio', { name: 'Motos y carros' }).check();
  await page.getByRole('button', { name: 'Guardar vehículos' }).click();
  await expect(page.getByText('Cambio guardado.')).toBeVisible();

  await page.goto(`${taller}/taller/recepcion`);
  await page.getByLabel('Placa').fill(placaDeCarro());
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByRole('heading', { name: 'Vehículo nuevo en el taller' })).toBeVisible();
  await expect(page.getByLabel('Tipo de motor')).toHaveValue('');
  await page.getByLabel('Marca').fill('BXD');
  await page.getByLabel('Modelo').fill('Delfin');
  await expect(page.getByLabel('Tipo de motor')).toHaveValue('ELECTRICO');
  await expect(page.getByLabel('Cilindraje (cc)')).toHaveCount(0);
  await page.getByLabel('Año').fill('2025');
  await page.getByLabel('Kilometraje').fill('9000');
  await page.getByLabel('Nombre del dueño').fill('Dueño de Eléctrico');
  await page.getByLabel('Celular del dueño').fill(`3002${sufijo()}0`);
  await page.getByRole('checkbox', { name: /autoriza el tratamiento/ }).check();
  await page.getByRole('button', { name: 'Registrar y seguir' }).click();

  await page.getByRole('button', { name: 'Reparación por falla' }).click();
  await page.getByLabel(/reporta el cliente/).fill('Suena la suspensión');
  await expect(page.getByText('Gasolina', { exact: true })).toHaveCount(0);
  await page.getByLabel('Batería (%)').fill('63');
  await firmar(page);
  await page.getByRole('button', { name: 'Recibir el vehículo' }).click();
  await expect(page).toHaveURL(/\/taller\/ordenes\//, { timeout: 20_000 });
  await expect(page.getByText('Recibida con 9.000 km y batería en 63 %')).toBeVisible();
});
