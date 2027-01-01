import { expect, type Page, test } from '@playwright/test';
import {
  ADMIN,
  crearTallerEnPrueba,
  cupoActual,
  datosDeTaller,
  EMAIL_REGISTRADO,
  llamarEn,
  loginAdmin,
  PASSWORD_REGISTRADO,
  placaUnica,
  registrarTallerPorFormulario,
  sufijo,
  TALLER_REGISTRADO,
  TALLER_VENCIDO,
  urlDeTaller,
  vencerPrueba,
} from './apoyo.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function entrar(page: Page, slug: string, email: string, password: string): Promise<void> {
  await page.goto(`${urlDeTaller(slug)}/entrar`);
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);
}

test('registro, prueba y activación con la pasarela apagada: el taller queda ACTIVO', async ({
  page,
}) => {
  await registrarTallerPorFormulario(page);
  await expect(page.getByRole('link', { name: /Entrar a registrado\./ })).toBeVisible();
  expect(await datosDeTaller(TALLER_REGISTRADO)).toMatchObject({
    estado: 'PRUEBA',
    periodosPagados: 0,
  });

  await entrar(page, TALLER_REGISTRADO, EMAIL_REGISTRADO, PASSWORD_REGISTRADO);
  await page.goto(`${urlDeTaller(TALLER_REGISTRADO)}/suscripcion`);
  await expect(page.getByText('Prueba gratis hasta')).toBeVisible();

  // El front se compila en modo producción: con la pasarela apagada se niega a simular el pago.
  await page.getByRole('button', { name: 'Continuar al pago' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Dueño');
  await page.getByLabel('Apellido').fill('Registrado');
  await page.getByLabel('Correo').fill(EMAIL_REGISTRADO);
  await page.getByLabel('Número de documento').fill('12345678');
  await page.getByLabel('Dirección').fill('Calle 10 # 5-20');
  await page.getByLabel('Departamento').selectOption('Antioquia');
  await page.getByRole('combobox', { name: 'Ciudad' }).fill('Medellín');
  await page.getByLabel('Celular').fill('3001234567');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Pagar y activar' }).click();
  await expect(page.getByText('La pasarela de pago no está habilitada.')).toBeVisible();
  expect((await datosDeTaller(TALLER_REGISTRADO)).estado).toBe('PRUEBA');

  // La API del compose corre en desarrollo: ahí PasarelaApagada aprueba el cobro de verdad.
  const api = `${urlDeTaller(TALLER_REGISTRADO)}/api`;
  const login = await fetch(`${api}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL_REGISTRADO, password: PASSWORD_REGISTRADO }),
  });
  expect(login.status).toBe(200);
  const { accessToken } = (await login.json()) as { accessToken: string };
  const configuracion = await fetch(`${api}/cobros/configuracion`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const { coberturaHasta } = (await configuracion.json()) as { coberturaHasta: string | null };
  const pago = await fetch(`${api}/cobros/checkout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tokenTarjeta: 'simulacion-local',
      nombre: 'Dueño',
      apellido: 'Registrado',
      email: EMAIL_REGISTRADO,
      tipoDocumento: 'CC',
      documento: '12345678',
      contacto: {
        direccion: 'Calle 10 # 5-20',
        departamento: 'Antioquia',
        ciudad: 'Medellín',
        celular: '3001234567',
        telefono: null,
      },
      aceptaRenovacion: true,
      coberturaHasta,
    }),
  });
  expect(pago.status).toBe(200);
  expect(await pago.json()).toMatchObject({ estado: 'APROBADO' });

  expect(await datosDeTaller(TALLER_REGISTRADO)).toMatchObject({
    estado: 'ACTIVO',
    periodosPagados: 1,
  });
  await page.reload();
  await expect(page.getByText('Cobertura pagada')).toBeVisible();
});

test('con la prueba vencida el taller ve la banda de solo lectura y no crea una orden', async ({
  page,
}) => {
  await crearTallerEnPrueba(TALLER_VENCIDO, 'Taller Vencido');
  const api = `${urlDeTaller(TALLER_VENCIDO)}/api`;
  const token = await loginAdmin(api);
  const horario = Array.from({ length: 7 }, (_, dia) => ({ dia, abre: '00:00', cierra: '23:59' }));
  await llamarEn(api, token, 'PATCH', '/configuracion', { horario });
  await llamarEn(api, token, 'POST', '/bahias', { nombre: 'Bahía vencida' });
  const paquete = `Revisión vencida ${sufijo()}`;
  const { id: paqueteId } = (await llamarEn(api, token, 'POST', '/paquetes', {
    nombre: paquete,
    precioManoObra: 50000,
    minutosEstimados: 30,
  })) as { id: string };
  const { id: clienteId } = (await llamarEn(api, token, 'POST', '/clientes', {
    email: `vencido.${sufijo()}@correo.example`,
    nombre: 'Cliente del taller vencido',
    telefono: `3${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`,
    aceptaTratamientoDatos: true,
  })) as { id: string };
  const { id: motoId } = (await llamarEn(api, token, 'POST', `/clientes/${clienteId}/motos`, {
    placa: placaUnica(),
    marca: 'Kuntur',
    modelo: 'KMAX',
    anio: 2023,
    cilindraje: 155,
    kmActual: 12000,
  })) as { id: string };
  await llamarEn(api, token, 'POST', '/reservas', { motoId, paqueteId, inicio: cupoActual() });

  const antes = (await datosDeTaller(TALLER_VENCIDO)).ordenes;
  await vencerPrueba(TALLER_VENCIDO);

  // La API rechaza la escritura con el código de solo lectura.
  const rechazo = await fetch(`${api}/ordenes/recepcion`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: new FormData(),
  });
  expect(rechazo.status).toBe(403);
  expect(await rechazo.json()).toMatchObject({ code: 'TALLER_SOLO_LECTURA' });

  // En la pantalla: al recibir la moto aparece la banda y la orden no se crea.
  await entrar(page, TALLER_VENCIDO, ADMIN.email, ADMIN.password);
  const banda = page.getByRole('alert').filter({ hasText: 'puedes consultar y entregar' });
  await expect(banda).toHaveCount(0);
  await page.getByRole('link', { name: 'Recepción' }).click();
  await expect(page).toHaveURL(/\/taller\/recepcion$/);
  await page.getByRole('button', { name: new RegExp(paquete) }).click();
  await page.getByLabel('Kilometraje').fill('12350');
  await page.getByRole('button', { name: '3/4' }).click();
  await page
    .getByRole('group', { name: 'Estado de Llantas' })
    .getByRole('button', { name: 'Daño' })
    .click();
  await page.getByLabel('Qué daño tiene: Llantas').fill('Llanta trasera gastada');
  await page.locator('input[type=file]').setInputFiles({
    name: 'llanta.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  const lienzo = page.getByLabel('Firma del cliente');
  await lienzo.scrollIntoViewIfNeeded();
  const caja = (await lienzo.boundingBox())!;
  await page.mouse.move(caja.x + 30, caja.y + 80);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++)
    await page.mouse.move(caja.x + 30 + i * 15, caja.y + 80 + (i % 2) * 20);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Recibir el vehículo' }).click();

  await expect(banda).toBeVisible();
  await expect(banda.getByRole('link', { name: 'Pagar' })).toHaveAttribute(
    'href',
    '/taller/suscripcion',
  );
  await expect(page).not.toHaveURL(/\/taller\/ordenes\//);
  expect((await datosDeTaller(TALLER_VENCIDO)).ordenes).toBe(antes);
});
