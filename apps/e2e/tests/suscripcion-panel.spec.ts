import { expect, type Page, test } from '@playwright/test';
import { ADMIN } from './apoyo.js';

test('suscripción: se abre dentro del panel del taller y la ruta vieja redirige', async ({
  page,
}) => {
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);

  const menu = page.getByRole('navigation', { name: 'Secciones del taller' });
  await menu.getByRole('link', { name: 'Suscripción' }).click();
  await expect(page).toHaveURL(/\/taller\/suscripcion$/);
  await expect(page.getByRole('heading', { name: 'Suscripción', level: 1 })).toBeVisible();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Suscripción' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('heading', { name: 'Historial de pagos' })).toBeVisible();

  await page.goto('/suscripcion?pagosim=ok#pago');
  await expect(page).toHaveURL(/\/taller\/suscripcion\?pagosim=ok#pago$/);
  await expect(menu).toBeVisible();
});

const FECHA = '2027-01-01T12:00:00.000Z';
const configuracion = {
  proveedor: 'pagosim',
  llavePublica: 'publica-de-prueba',
  prueba: true,
  taller: { nombre: 'Taller Demo', slug: 'taller-demo' },
  personalizado: true,
  plan: 'TALLER',
  planNombre: 'Taller',
  planActual: 'TALLER',
  planActualNombre: 'Taller',
  valorCop: 5000,
  exentoCobro: false,
  gratisHasta: null,
  renovacionAuto: false,
  tienePerfil: false,
  tarjeta: null,
  pruebaHasta: null,
  coberturaHasta: null,
  periodoPagadoDesde: null,
  periodoPagadoHasta: null,
  periodoInicioSiguiente: FECHA,
  periodoFinSiguiente: FECHA,
  proximaFechaCobro: null,
  proximoCobroSiPagaHoy: FECHA,
};

/** API y SDK de PagoSim simulados: el SDK devuelve en su error los campos que leería. */
async function abrirPago(page: Page, cambios: object = {}, abrir = true) {
  let pagoEnCurso: object | null = null;
  let conexion = true;
  await page.addInitScript(() => {
    // El CI abre el taller por http, donde el navegador no tiene crypto.randomUUID.
    localStorage.setItem('pagosim.sesion', 'sesion-de-prueba');
    const leer = (formulario: HTMLFormElement) =>
      ['number', 'exp_month', 'exp_year', 'cvc'].map(
        (campo) =>
          formulario.querySelector<HTMLInputElement>(`[data-pagosim="card[${campo}]"]`)?.value,
      );
    Object.assign(window, {
      PagoSim: {
        setPublicKey: () => undefined,
        token: {
          create: (formulario: HTMLFormElement, responder: (error: unknown) => void) =>
            responder({ data: { description: `SDK: ${leer(formulario).join('|')}` } }),
        },
      },
    });
  });
  await page.route('**/emuladores/pagosim.js', (ruta) => ruta.abort());
  await page.route('**/api/**', (ruta) => {
    const { pathname } = new URL(ruta.request().url());
    if (pathname === '/api/auth/refresh')
      return ruta.fulfill({
        json: {
          accessToken: 'prueba',
          usuario: { id: '00000000-0000-4000-8000-000000000001', rol: 'ADMIN' },
        },
      });
    if (pathname === '/api/cobros/configuracion')
      return ruta.fulfill({ json: { ...configuracion, pagoEnCurso, ...cambios } });
    if (pathname === '/api/cobros/preparar')
      return conexion
        ? ruta.fulfill({ json: { listo: true } })
        : ruta.fulfill({ status: 503, json: { message: 'sin conexión' } });
    return ruta.fulfill({ status: 404, json: { message: 'sin datos' } });
  });
  await page.goto('/taller/suscripcion');
  if (abrir) await page.getByRole('button', { name: 'Continuar al pago' }).click();
  return {
    conectar: (hay: boolean) => {
      conexion = hay;
    },
    abrirOtroPago: () => {
      pagoEnCurso = {
        bill: 'TLB-en-curso',
        estado: 'PENDIENTE',
        plan: 'TALLER',
        valorCop: 5000,
        periodoFin: FECHA,
      };
    },
  };
}

async function llenarPagador(page: Page) {
  await page.getByLabel('Nombre', { exact: true }).fill('Ana');
  await page.getByLabel('Apellido').fill('Paz');
  await page.getByLabel('Correo').fill('ana@example.com');
  await page.getByLabel('Número de documento').fill('12.345.678');
  await page.getByLabel('Dirección').fill('Calle 10 # 5-20');
  await page.getByLabel('Departamento').selectOption('Antioquia');
  await page.getByRole('combobox', { name: 'Ciudad' }).fill('Medellín');
  await page.getByLabel('Celular').fill('300 123 4567');
  await page.getByRole('checkbox').check();
  await page.getByLabel('Titular').fill('Ana Paz');
}

test('la ciudad sale de la lista del departamento y queda con un solo nombre', async ({ page }) => {
  await abrirPago(page);
  await llenarPagador(page);
  const departamento = page.getByLabel('Departamento');
  const ciudad = page.getByRole('combobox', { name: 'Ciudad' });
  const aviso = () => ciudad.evaluate((campo: HTMLInputElement) => campo.validationMessage);

  await ciudad.fill('medellin');
  await ciudad.blur();
  await expect(ciudad).toHaveValue('Medellín');

  await ciudad.fill('Medayin');
  await expect.poll(aviso).toBe('Escoge una ciudad de la lista de Antioquia');

  // Al cambiar de departamento no queda una ciudad de otro; Bogotá se llena sola.
  await departamento.selectOption('Cundinamarca');
  await expect(ciudad).toHaveValue('');
  await ciudad.fill('Bogota');
  await expect.poll(aviso).toBe('Bogotá está en el departamento Bogotá, D.C.');
  await departamento.selectOption('Bogotá, D.C.');
  await expect(ciudad).toHaveValue('Bogotá');
  await expect.poll(aviso).toBe('');
});

test('la tarjeta se escribe con el vencimiento en un campo y muestra su franquicia', async ({
  page,
}) => {
  await abrirPago(page);
  await expect(page.getByText('Suscripción del taller Taller Demo (taller-demo.')).toBeVisible();
  await expect(page.getByText('Plan Taller personalizado')).toBeVisible();
  await expect(page.getByText('Se cobrará hoy $5.000 COP por el taller Taller Demo')).toBeVisible();
  await llenarPagador(page);

  const numero = page.getByLabel('Número de tarjeta');
  await numero.pressSequentially('378282246310005');
  await expect(numero).toHaveValue('3782 822463 10005');
  await expect(page.getByRole('status').getByText('American Express')).toBeAttached();
  await numero.fill('');
  await numero.pressSequentially('4111111111111111');
  await expect(numero).toHaveValue('4111 1111 1111 1111');
  await expect(page.getByRole('status').getByText('Visa', { exact: true })).toBeAttached();

  const vencimiento = page.getByLabel('Vencimiento');
  await page.getByLabel('CVC').fill('123');
  await vencimiento.pressSequentially('0120');
  await page.getByRole('button', { name: 'Pagar y activar' }).click();
  await expect(vencimiento).toHaveJSProperty('validationMessage', 'La tarjeta está vencida.');

  await vencimiento.fill('');
  await vencimiento.pressSequentially('0531');
  await expect(vencimiento).toHaveValue('05/31');
  const registrado = page.waitForRequest(
    (peticion) =>
      peticion.url().endsWith('/api/registro') &&
      Boolean(peticion.postData()?.includes('tarjeta-rechazada')),
  );
  await page.getByRole('button', { name: 'Pagar y activar' }).click();
  await expect(page.getByText('SDK: 4111 1111 1111 1111|05|2031|123')).toBeVisible();
  await expect(page.getByText(/No repitas el pago todavía/)).toBeVisible();
  await registrado;

  await page.getByRole('button', { name: 'Pagar y activar' }).click();
  await expect(page.getByText(/Espera 10 min antes de intentar otra vez/)).toBeVisible();
  await expect(page.getByText(/^PagoSim no pudo validar la tarjeta/)).toHaveCount(0);
});

test('con un mes pagado muestra la marca y los últimos cuatro dígitos de la tarjeta', async ({
  page,
}) => {
  await abrirPago(
    page,
    {
      tienePerfil: true,
      tarjeta: { marca: 'visa', ultimosCuatro: '1234', vence: '2031-05' },
      renovacionAuto: true,
      periodoPagadoDesde: '2026-12-29T17:20:35.531Z',
      periodoPagadoHasta: '2027-01-29T17:20:35.531Z',
      proximaFechaCobro: '2027-01-27T12:00:00.000Z',
    },
    false,
  );
  await expect(page.getByText('Próximo cobro automático:')).toContainText('27 de enero de 2027');
  await expect(
    page.getByText('antes de que venza tu mes, el 29 de enero de 2027, y no pierdes esos días.'),
  ).toBeVisible();
  await expect(
    page.getByText('Tarjeta guardada: Visa terminada en 1234, vence 05/31.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancelar renovación automática' })).toBeVisible();
});

test('una tarjeta rechazada no aparece como guardada', async ({ page }) => {
  await abrirPago(
    page,
    {
      tienePerfil: true,
      tarjeta: { marca: null, ultimosCuatro: null, vence: null },
      renovacionAuto: true,
      pruebaHasta: '2020-01-01T12:00:00.000Z',
    },
    false,
  );
  await expect(page.getByRole('button', { name: 'Continuar al pago' })).toBeVisible();
  await expect(page.getByText('La prueba gratis terminó el')).toBeVisible();
  await expect(page.getByText(/Tarjeta guardada|renovación automática está/)).toHaveCount(0);
});

test('no envía la tarjeta con datos inválidos ni con otro pago en curso', async ({ page }) => {
  const { abrirOtroPago } = await abrirPago(page);
  await llenarPagador(page);
  await page.getByLabel('Número de tarjeta').fill('4111111111111111');
  await page.getByLabel('Vencimiento').fill('0531');
  await page.getByLabel('CVC').fill('123');
  const pagar = page.getByRole('button', { name: 'Pagar y activar' });

  await page.getByLabel('Correo').fill('ana@correo');
  await pagar.click();
  await expect(page.getByText('Revisa el correo')).toBeVisible();

  await page.getByLabel('Correo').fill('ana@example.com');
  abrirOtroPago();
  await pagar.click();
  await expect(page.getByText('Ya hay un pago en curso')).toBeVisible();
  await expect(page.getByText('TLB-en-curso')).toBeVisible();
  await expect(page.getByText('tu suscripción se activa sola')).toBeVisible();
  await expect(page.getByText('Te enviaremos un correo con el resultado')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Consultar estado del pago' })).toBeVisible();
  await expect(page.getByText(/SDK:/)).toHaveCount(0);
});

test('no envía la tarjeta si el servidor no alcanza a PagoSim, y deja intentar luego', async ({
  page,
}) => {
  const { conectar } = await abrirPago(page);
  await llenarPagador(page);
  await page.getByLabel('Número de tarjeta').fill('4111111111111111');
  await page.getByLabel('Vencimiento').fill('0531');
  await page.getByLabel('CVC').fill('123');
  const pagar = page.getByRole('button', { name: 'Pagar y activar' });

  conectar(false);
  await pagar.click();
  await expect(page.getByText('no enviamos la tarjeta')).toBeVisible();
  await expect(page.getByText(/SDK:/)).toHaveCount(0);

  conectar(true);
  await pagar.click();
  await expect(page.getByText(/SDK:/)).toBeVisible();
});
