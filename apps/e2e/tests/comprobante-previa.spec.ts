import { expect, test } from '@playwright/test';
const id = '00000000-0000-4000-8000-000000000001';
const configuracion = {
  nombre: 'Taller Prueba',
  vehiculos: 'MOTOS',
  nit: null,
  razonSocial: null,
  correoContacto: null,
  llaveBreb: '3001234567',
  banco: 'Banco',
  direccion: null,
  whatsapp: null,
  horario: null,
  logoUrl: null,
  colorPrimario: null,
  colorSecundario: null,
  tieneQr: false,
  resenaUrl: null,
};

test('revisa la miniatura antes de enviar y reintenta conservando el archivo', async ({ page }) => {
  let intentos = 0;
  await page.route('**/api/**', async (ruta) => {
    const url = new URL(ruta.request().url());
    if (ruta.request().method() === 'PUT' && url.pathname.endsWith('/comprobante')) {
      intentos++;
      await new Promise((resolver) => setTimeout(resolver, 300));
      await ruta.fulfill({
        status: intentos === 1 ? 503 : 204,
        ...(intentos === 1 ? { json: { message: 'Error temporal de carga' } } : {}),
      });
      return;
    }
    const cuerpo = url.pathname.endsWith('/auth/refresh')
      ? { accessToken: 'sesion-de-prueba', usuario: { id, rol: 'CLIENTE' } }
      : url.pathname.endsWith('/configuracion/vitrina') || url.pathname.endsWith('/configuracion')
        ? configuracion
        : url.pathname.endsWith('/propuestas')
          ? []
          : url.pathname.endsWith('/pagos')
            ? { total: 10000, pagado: 0, saldo: 10000, aFavor: 0, pagos: [] }
            : url.pathname.endsWith(`/ordenes/${id}`)
              ? {
                  id,
                  numero: 1,
                  estado: 'LISTA_PARA_ENTREGA',
                  version: intentos,
                  mecanico: null,
                  mecanicoId: null,
                  acciones: [],
                  puedeProponer: false,
                  tieneComprobante: intentos > 1,
                  pago: null,
                  entregadaEn: null,
                  encuesta: null,
                  historial: [],
                  motoId: id,
                  placa: 'ABC12D',
                  kmIngreso: 1000,
                  gasolina: 50,
                  motor: null,
                  fallaReportada: null,
                  total: 10000,
                  creadaEn: '2026-12-16T12:00:00Z',
                  lineas: [],
                  checklist: [],
                }
              : null;
    await ruta.fulfill({ status: cuerpo ? 200 : 404, json: cuerpo });
  });
  await page.goto(`/mi-moto/orden/${id}`);
  const entrada = page.locator('input[type=file]');
  await entrada.setInputFiles({
    name: 'comprobante.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aRzsAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  await expect(page.getByAltText('Vista previa del comprobante')).toBeVisible();
  expect(intentos).toBe(0);
  await page.getByRole('button', { name: 'Enviar comprobante', exact: true }).click();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expect(page.getByText('Error temporal de carga', { exact: true })).toBeVisible();
  await expect(page.getByAltText('Vista previa del comprobante')).toBeVisible();
  await page.getByRole('button', { name: 'Reintentar envío', exact: true }).click();
  await expect(page.getByText('Comprobante enviado correctamente.', { exact: true })).toBeVisible();
  expect(intentos).toBe(2);
});
