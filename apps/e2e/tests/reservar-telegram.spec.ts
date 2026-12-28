import { expect, type Page, test } from '@playwright/test';

const id = '00000000-0000-4000-8000-000000000001';
const MANANA = new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', {
  timeZone: 'America/Bogota',
});
const INICIO = `${MANANA}T15:00:00.000Z`;
const FIN = `${MANANA}T16:00:00.000Z`;
const ENLACE = 'https://t.me/tallerlab_prueba_bot?start=reservar-taller-demo';
const vitrina = {
  nombre: 'Motos Ana',
  vehiculos: 'MOTOS',
  razonSocial: null,
  nit: null,
  correoContacto: null,
  direccion: 'Calle 10 # 5-20',
  whatsapp: null,
  horario: null,
  logoUrl: null,
  colorPrimario: null,
  colorSecundario: null,
};

/** API simulada: responde `cuerpos` por ruta y sin sesión si no se da una. */
async function simularApi(page: Page, cuerpos: Record<string, unknown>) {
  await page.route('**/api/**', async (ruta) => {
    const { pathname } = new URL(ruta.request().url());
    const cuerpo = cuerpos[pathname];
    if (cuerpo !== undefined) return ruta.fulfill({ json: cuerpo });
    const status = pathname === '/api/auth/refresh' ? 401 : 404;
    return ruta.fulfill({ status, json: { message: 'sin datos' } });
  });
}

test('desde el bot, la página nombra el taller y la solicitud lleva su origen', async ({
  page,
}) => {
  await simularApi(page, {
    '/api/configuracion/vitrina': vitrina,
    '/api/dias-cerrados': [],
    '/api/paquetes/publicos': [],
    '/api/reservas/dias-disponibles': [MANANA],
    '/api/reservas/disponibilidad': [{ inicio: INICIO, fin: FIN }],
    '/api/plataforma/turnstile': { siteKey: null },
    '/api/reservas/invitado': { mensaje: 'Te enviamos un correo para confirmar la cita' },
  });
  await page.goto('/reservar?origen=telegram');
  await expect(page.getByText('En Motos Ana, Calle 10 # 5-20')).toBeVisible();
  await page.getByRole('radio', { name: /Dejarlo con el mecánico/ }).check();
  await page.getByRole('button', { name: /10:00/ }).click();
  await page.getByRole('button', { name: 'Reservar como invitado' }).click();
  await page.getByLabel('Nombre').fill('Ana Prueba');
  await page.getByLabel('Correo', { exact: true }).fill('ana@example.com');
  await page.getByLabel('Placa').fill('ABC12D');
  await page.getByLabel('Marca').fill('Kuntur');
  await page.getByLabel('Modelo').fill('KMAX');
  await page.getByLabel(/^Cilindraje/).fill('155');
  await page.getByLabel('Kilometraje aproximado').fill('12000');
  await page.getByRole('checkbox', { name: /Autorizo/ }).check();
  const solicitud = page.waitForRequest('**/api/reservas/invitado');
  await page.getByRole('button', { name: 'Confirmar reserva' }).click();

  expect((await solicitud).postDataJSON()).toMatchObject({ origen: 'TELEGRAM', inicio: INICIO });
  await expect(page.getByRole('status').filter({ hasText: 'en Motos Ana' })).toBeVisible();
});

test('el taller ve su enlace con el código QR y qué citas llegaron por Telegram', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('taller-inicial.recorrido-menu', '1'));
  await simularApi(page, {
    '/api/configuracion/vitrina': vitrina,
    '/api/auth/refresh': { accessToken: 'prueba', usuario: { id, rol: 'RECEPCION' } },
    '/api/notificaciones/telegram/reservas': { disponible: true, url: ENLACE },
    '/api/reservas': [
      {
        id,
        motoId: id,
        placa: 'ABC12D',
        paquete: 'Revisión',
        motivo: null,
        esRevision: true,
        bahia: 'Bahía 1',
        inicio: INICIO,
        fin: FIN,
        estado: 'ACTIVA',
        origen: 'TELEGRAM',
      },
    ],
  });
  await page.goto('/taller/reservas');
  await page.getByRole('button', { name: 'Siguiente' }).click();

  await expect(page.getByText(/Bahía 1, hasta las .*, por Telegram/)).toBeVisible();
  await expect(page.getByRole('link', { name: ENLACE })).toHaveAttribute('href', ENLACE);
  const qr = page.getByAltText('Código QR para reservar por Telegram');
  await expect(qr).toBeVisible();
  await expect
    .poll(() => qr.evaluate((img) => (img as unknown as { naturalWidth: number }).naturalWidth))
    .toBe(1024);
});
