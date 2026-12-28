import { expect, test } from '@playwright/test';
const id = '00000000-0000-4000-8000-000000000001';

test('campana: muestra pendientes en perfil y retira solo los avisos leídos', async ({ page }) => {
  let leido = false;
  await page.route('**/api/**', async (ruta) => {
    const url = new URL(ruta.request().url());
    if (url.pathname.endsWith('/pendientes/leidos')) {
      leido = true;
      await ruta.fulfill({ status: 204 });
      return;
    }
    const cuerpo = url.pathname.endsWith('/auth/refresh')
      ? { accessToken: 'sesion-prueba', usuario: { id, rol: 'CLIENTE' } }
      : url.pathname.endsWith('/clientes/yo/historial')
        ? { ordenes: [], repuestosInstalados: [], garantiasVigentes: [] }
        : url.pathname.endsWith('/clientes/yo')
          ? {
              id,
              email: 'cliente@example.com',
              nombre: 'Cliente Prueba',
              telefono: null,
              documento: null,
              avisos: { push: false, correo: true, whatsapp: false },
              borradoSolicitadoEn: null,
            }
          : url.pathname.endsWith('/notificaciones/pendientes')
            ? {
                total: leido ? 1 : 2,
                hasta: '2026-12-16T12:00:00Z',
                elementos: [
                  {
                    id,
                    tipo: 'PAGO',
                    titulo: 'Pago pendiente de la orden 1',
                    ruta: `/mi-moto/orden/${id}`,
                  },
                  ...(leido
                    ? []
                    : [
                        {
                          id: 'aviso-1',
                          tipo: 'AVISO',
                          titulo: 'Mantenimiento próximo',
                          ruta: '/mi-moto',
                        },
                      ]),
                ],
              }
            : null;
    await ruta.fulfill({ status: cuerpo ? 200 : 404, json: cuerpo });
  });
  await page.goto('/mi-moto/perfil');
  const campana = page.getByLabel('Avisos: 2 pendientes', { exact: true });
  await expect(campana).toBeVisible();
  await campana.click();
  await expect(page.getByRole('link', { name: 'Pago pendiente de la orden 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Marcar avisos como leídos' }).click();
  await expect(page.getByLabel('Avisos: 1 pendiente', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mantenimiento próximo' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Pago pendiente de la orden 1' })).toBeVisible();
});

test('resolver una propuesta actualiza la campana sin esperar el intervalo', async ({ page }) => {
  let aprobada = false;
  await page.route('**/api/**', async (ruta) => {
    const url = new URL(ruta.request().url());
    if (url.pathname.endsWith('/decision')) {
      aprobada = true;
      await ruta.fulfill({ status: 204 });
      return;
    }
    const cuerpo = url.pathname.endsWith('/auth/refresh')
      ? { accessToken: 'sesion-prueba', usuario: { id, rol: 'CLIENTE' } }
      : url.pathname.endsWith('/notificaciones/pendientes')
        ? {
            total: aprobada ? 0 : 1,
            hasta: '2026-12-16T12:00:00Z',
            elementos: aprobada
              ? []
              : [
                  {
                    id,
                    tipo: 'PROPUESTA',
                    titulo: 'Aprobar repuesto',
                    ruta: `/mi-moto/orden/${id}`,
                  },
                ],
          }
        : url.pathname.endsWith('/propuestas')
          ? [
              {
                id,
                tipo: 'REPUESTO',
                descripcion: 'Aceite',
                cantidad: 1,
                precioUnitario: 10000,
                motivo: 'Cambio',
                estado: aprobada ? 'APROBADA' : 'PENDIENTE',
                requierePagoAnticipado: false,
                tieneComprobante: false,
                fotos: 0,
                creadaEn: '2026-12-16T12:00:00Z',
                resueltaEn: null,
                porEnlace: false,
              },
            ]
          : url.pathname.endsWith(`/ordenes/${id}`)
            ? {
                id,
                numero: 1,
                estado: aprobada ? 'EN_REPARACION' : 'ESPERANDO_APROBACION',
                version: aprobada ? 1 : 0,
                mecanico: null,
                mecanicoId: null,
                acciones: [],
                puedeProponer: false,
                tieneComprobante: false,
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
  await expect(page.getByLabel('Avisos: 1 pendiente', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Aprobar/ }).click();
  await expect(page.getByLabel('Avisos: 0 pendientes', { exact: true })).toBeVisible({
    timeout: 2000,
  });
});
