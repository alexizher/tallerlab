import { expect, test } from '@playwright/test';

const vitrina = {
  nombre: 'Taller de prueba',
  razonSocial: null,
  nit: null,
  correoContacto: null,
  direccion: null,
  whatsapp: null,
  horario: null,
  logoUrl: null,
  colorPrimario: null,
  colorSecundario: null,
};
const RESENA = 'https://g.page/r/taller-prueba/review';

test('el cliente califica sin cuenta y el enlace deja de servir', async ({ page }) => {
  let respuesta: unknown = null;
  await page.route('**/api/**', async (ruta) => {
    const url = new URL(ruta.request().url());
    if (url.pathname.endsWith('/configuracion/vitrina')) return ruta.fulfill({ json: vitrina });
    if (!url.pathname.endsWith('/publico/encuestas/enlace-de-prueba'))
      return ruta.fulfill({ status: 401, json: { message: 'Sin sesión' } });
    if (respuesta)
      return ruta.fulfill({ status: 404, json: { message: 'Este enlace ya se usó o venció' } });
    if (ruta.request().method() === 'GET')
      return ruta.fulfill({ json: { vehiculo: 'MXT BRS 125' } });
    respuesta = ruta.request().postDataJSON();
    return ruta.fulfill({ status: 201, json: { resenaUrl: RESENA } });
  });

  await page.goto('/calificar/enlace-de-prueba');
  await expect(page.getByText('Califica el servicio de tu MXT BRS 125.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar' })).toBeDisabled();
  await page.getByRole('radio', { name: '2 de 5' }).click();
  await page.getByLabel('Comentario (opcional)').fill('Se demoraron en entregarla');
  await page.getByRole('button', { name: 'Enviar' }).click();

  await expect(page.getByText('Gracias por contarnos.')).toBeVisible();
  expect(respuesta).toEqual({ estrellas: 2, comentario: 'Se demoraron en entregarla' });
  // La invitación sale también con una calificación baja.
  await expect(page.getByRole('link', { name: 'dejar una reseña en Google' })).toHaveAttribute(
    'href',
    RESENA,
  );

  await page.reload();
  await expect(page.getByText('Este enlace ya se usó o venció')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar' })).toHaveCount(0);
});
