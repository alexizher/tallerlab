import { expect, test } from '@playwright/test';
import {
  EMAIL_REGISTRADO,
  PASSWORD_REGISTRADO,
  registrarTallerPorFormulario,
  TALLER_REGISTRADO,
  urlDeTaller,
} from './apoyo.js';

const PENDIENTE = 'Tus clientes todavía no pueden reservar.';

test('un taller recién creado queda listo paso a paso y sus clientes pasan de escribir a reservar', async ({
  page,
  browser,
}) => {
  await registrarTallerPorFormulario(page);
  await expect(page.getByRole('link', { name: /Entrar a registrado\./ })).toBeVisible();
  const taller = urlDeTaller(TALLER_REGISTRADO);

  // El cliente llega antes de que el taller configure nada.
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const cliente = await contexto.newPage();
  await cliente.goto(taller);
  await cliente.getByRole('link', { name: 'Pedir turno por WhatsApp' }).click();
  await expect(cliente.getByRole('heading', { name: 'Pide tu turno por WhatsApp' })).toBeVisible();
  await cliente.getByLabel('Placa (opcional)').fill('ebk46q');
  await cliente.getByLabel('¿Qué le pasa? (opcional)').fill('Suena al frenar');
  const escribir = cliente.getByRole('link', { name: 'Escribir al taller' });
  await expect(escribir).toHaveAttribute('href', /^https:\/\/wa\.me\/573001234567\?text=/);
  const mensaje = new URL((await escribir.getAttribute('href'))!).searchParams.get('text');
  expect(mensaje).toBe('Hola, quiero un turno para el vehículo EBK46Q. Suena al frenar.');

  // La dueña o el dueño entra por primera vez: una pregunta, sin recorrido encima.
  await page.goto(`${taller}/entrar`);
  await page.getByLabel('Correo').fill(EMAIL_REGISTRADO);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_REGISTRADO);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: '¿Tienes una moto en el taller ahora?' }),
  ).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(PENDIENTE)).toBeVisible();

  // Horario y puesto con un toque: el WhatsApp ya lo dio al registrarse.
  await page.getByRole('button', { name: /Horario y puestos/ }).click();
  await expect(page.getByLabel('WhatsApp del taller')).toHaveCount(0);
  await page.getByRole('button', { name: 'Sí, así está bien' }).click();
  await expect(page.getByText('1 de 6')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Compartir mi enlace de reservas' })).toBeVisible();

  // Ya hay calendario, con horas para escoger.
  await cliente.goto(`${taller}/reservar`);
  await cliente.getByRole('radio', { name: /Dejarlo con el mecánico/ }).check();
  // El mes siguiente: la noche del último día del mes, este ya no tiene horas.
  await cliente.getByRole('button', { name: 'Mes siguiente' }).click();
  await expect(cliente.getByRole('button', { name: /con horas libres/ }).first()).toBeEnabled();
  await contexto.close();

  await page.getByRole('button', { name: /Servicios y precios/ }).click();
  await page.getByRole('button', { name: 'Guardar precios' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    'Escribe el precio de al menos un servicio.',
  );
  await page.getByLabel('Cambio de aceite').fill('20.000');
  await page.getByRole('button', { name: 'Guardar precios' }).click();
  await expect(page.getByText('2 de 6')).toBeVisible();

  await page.getByRole('button', { name: /Tu equipo/ }).click();
  await page.getByRole('button', { name: 'Trabajo solo' }).click();
  await expect(page.getByText('3 de 6')).toBeVisible();

  // Lo que falta se puede descartar y no vuelve a salir.
  await page.getByRole('button', { name: 'No mostrar más esta lista' }).click();
  await expect(page.getByRole('heading', { name: 'Órdenes en el taller' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Empezar' })).toHaveCount(0);
});

test('una dirección sin taller lo dice en vez de mostrar formularios', async ({ page }) => {
  await page.route('**/api/configuracion/vitrina', (ruta) =>
    ruta.fulfill({
      status: 404,
      json: { statusCode: 404, code: 'TALLER_NO_EXISTE', message: 'Ese taller no existe.' },
    }),
  );
  for (const ruta of ['/reservar', '/', '/entrar']) {
    await page.goto(ruta);
    await expect(
      page.getByRole('heading', { name: 'No hay un taller en esta dirección' }),
    ).toBeVisible();
    await expect(page.getByRole('radio')).toHaveCount(0);
  }
});

test('si los servicios no cargan, dice qué hacer y deja reintentar', async ({ page }) => {
  let falla = true;
  await page.route('**/api/configuracion/vitrina', async (ruta) => {
    const respuesta = await ruta.fetch();
    await ruta.fulfill({ json: { ...(await respuesta.json()), recibeReservas: true } });
  });
  await page.route('**/api/paquetes/publicos', (ruta) =>
    falla ? ruta.abort() : ruta.fulfill({ json: [] }),
  );
  await page.goto('/reservar');
  const aviso = page.getByText(/No pudimos traer la lista de precios/);
  await expect(aviso).toBeVisible();
  falla = false;
  await page.getByRole('button', { name: 'Volver a intentar' }).click();
  await expect(aviso).toBeHidden();
});
