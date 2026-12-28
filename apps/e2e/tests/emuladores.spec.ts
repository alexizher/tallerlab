import { expect, type Page, test } from '@playwright/test';
import {
  ADMIN,
  crearTallerEnPrueba,
  datosDeTaller,
  llamar,
  sufijo,
  TALLER_VENCIDO,
  tokenAdmin,
  urlDeTaller,
} from './apoyo.js';

/** Recorridos que pasan por los servicios emulados. Necesitan PAYMENTS_PROVIDER=pagosim. */
const EMULADORES = process.env.EMULADORES_URL ?? 'http://localhost:4010';

async function control<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T | null> {
  const res = await fetch(`${EMULADORES}${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
  });
  if (!res.ok) throw new Error(`${metodo} ${ruta}: ${res.status}`);
  return res.status === 204 ? null : ((await res.json()) as T);
}

/** El código de seis dígitos del último correo que recibió esa dirección. */
async function codigoDelCorreo(email: string): Promise<string | undefined> {
  const mensajes = await control<{ texto: string; recibidoEn: string }[]>(
    'GET',
    `/_mensajes?canal=correo&para=${encodeURIComponent(email)}`,
  );
  const ultimo = mensajes?.toSorted((a, b) => b.recibidoEn.localeCompare(a.recibidoEn))[0];
  return /\b\d{6}\b/.exec(ultimo?.texto ?? '')?.[0];
}

test.beforeEach(async ({ page }) => {
  await control('DELETE', '/_fallos');
  // El recorrido guiado se abre la primera vez y tapa la pantalla: aquí ya se da por visto.
  await page.addInitScript(() => localStorage.setItem('taller-inicial.recorrido-menu', '1'));
});

test('si el correo falla el cliente lo ve, reintenta y entra con el código que recibe', async ({
  page,
}) => {
  const email = `emulado.${sufijo()}@correo.example`;
  await llamar(await tokenAdmin(), 'POST', '/clientes', {
    nombre: 'Cliente emulado',
    email,
    telefono: `3${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`,
    aceptaTratamientoDatos: true,
  });
  await control('POST', '/_fallos', { servicio: 'correo', estado: 500, veces: 1 });

  await page.goto('/ingresar');
  await page.getByLabel('Tu correo').fill(email);
  await page.getByRole('button', { name: 'Enviarme el enlace para entrar' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
  expect(await codigoDelCorreo(email)).toBeUndefined();

  await page.getByRole('button', { name: 'Enviarme el enlace para entrar' }).click();
  await expect(page.getByLabel('Código')).toBeVisible();
  await expect.poll(() => codigoDelCorreo(email)).toBeDefined();
  await page.getByLabel('Código').fill((await codigoDelCorreo(email))!);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/mi-moto$/);
});

async function abrirPago(page: Page): Promise<void> {
  await crearTallerEnPrueba(TALLER_VENCIDO, 'Taller Vencido');
  const base = urlDeTaller(TALLER_VENCIDO);
  await page.goto(`${base}/entrar`);
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);
  await page.goto(`${base}/taller/suscripcion`);
  await page.getByRole('button', { name: 'Continuar al pago' }).click();
}

async function pagarCon(page: Page, tarjeta: string): Promise<void> {
  await page.getByLabel('Nombre', { exact: true }).fill('Dueño');
  await page.getByLabel('Apellido').fill('De Prueba');
  await page.getByLabel('Correo').fill('pagos@correo.example');
  await page.getByLabel('Número de documento').fill('12345678');
  await page.getByLabel('Titular').fill('Dueño De Prueba');
  await page.getByLabel('Número', { exact: true }).fill(tarjeta);
  await page.getByLabel('Mes').fill('12');
  await page.getByLabel('Año').fill('2035');
  await page.getByLabel('CVC').fill('123');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Pagar y activar' }).click();
}

test('una tarjeta rechazada no activa el taller y permite pagar con otra', async ({ page }) => {
  await abrirPago(page);
  await pagarCon(page, '4000 0000 0000 0002');

  await expect(page.getByText('PagoSim rechazó el pago.')).toBeVisible();
  expect(await datosDeTaller(TALLER_VENCIDO)).toMatchObject({ periodosPagados: 0 });

  // El formulario sigue en pantalla para cambiar la tarjeta.
  await pagarCon(page, '4242 4242 4242 4242');

  await expect(page.getByText(/Suscripción activa\. Factura/)).toBeVisible();
  expect(await datosDeTaller(TALLER_VENCIDO)).toMatchObject({
    estado: 'ACTIVO',
    periodosPagados: 1,
  });
});

test('un pago pendiente activa el taller cuando llega la confirmación', async ({ page }) => {
  await abrirPago(page);
  await pagarCon(page, '4000 0000 0000 0259');
  await expect(page.getByText('Estado pendiente')).toBeVisible();
  const factura = await page.getByText('Factura').locator('strong').innerText();
  expect(await datosDeTaller(TALLER_VENCIDO)).toMatchObject({ periodosPagados: 0 });

  const pagos = await control<{ ref: string; bill: string }[]>('GET', '/_pagos');
  const pago = pagos?.find((p) => p.bill === factura);
  await control('POST', `/_pagos/${pago?.ref}/resolver`, { desenlace: 'aprobada' });

  await expect.poll(async () => (await datosDeTaller(TALLER_VENCIDO)).periodosPagados).toBe(1);
  await page.getByRole('button', { name: 'Consultar estado del pago' }).click();
  await expect(page.getByText(/Suscripción activa\. Factura/)).toBeVisible();
});
