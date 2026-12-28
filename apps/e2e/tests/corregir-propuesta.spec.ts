import { expect, test } from '@playwright/test';
import { ADMIN, API, llamar, placaUnica, sufijo, tokenAdmin } from './apoyo.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test('corrige una aprobada y reemplaza sus fotos sin conservar la imagen en caché', async ({
  page,
}) => {
  const token = await tokenAdmin();
  const headers = { Authorization: `Bearer ${token}` };
  const cliente = identidad(
    await llamar(token, 'POST', '/clientes', {
      email: `correccion.${sufijo()}@correo.example`,
      nombre: 'Cliente corrección',
      telefono: `30000${sufijo()}`,
      aceptaTratamientoDatos: true,
    }),
  );
  const moto = identidad(
    await llamar(token, 'POST', `/clientes/${cliente.id}/motos`, {
      placa: placaUnica(),
      marca: 'Kuntur',
      modelo: 'KMAX',
      anio: 2023,
      cilindraje: 155,
      kmActual: 1000,
    }),
  );
  const recepcion = new FormData();
  recepcion.append(
    'datos',
    JSON.stringify({
      motoId: moto.id,
      fallaReportada: 'Freno gastado',
      kmIngreso: 1000,
      gasolina: 50,
      checklist: [{ item: 'Llantas', estado: 'BIEN' }],
    }),
  );
  recepcion.append('firma', new Blob([PNG], { type: 'image/png' }), 'firma.png');
  const recibida = await fetch(`${API}/ordenes/recepcion`, {
    method: 'POST',
    headers,
    body: recepcion,
  });
  expect(recibida.status).toBe(201);
  const orden = identidad(await recibida.json());
  await llamar(token, 'POST', `/ordenes/${orden.id}/transiciones`, {
    accion: 'DIAGNOSTICAR',
    version: 0,
  });
  const datos = new FormData();
  datos.append(
    'datos',
    JSON.stringify({
      descripcion: 'Pastillas de freno',
      cantidad: 2,
      precioUnitario: 25000,
      motivo: 'Gastadas bajo el mínimo',
    }),
  );
  datos.append('foto_0', new Blob([PNG], { type: 'image/png' }), 'pastillas.png');
  const respuesta = await fetch(`${API}/ordenes/${orden.id}/propuestas`, {
    method: 'POST',
    headers,
    body: datos,
  });
  expect(respuesta.status).toBe(201);
  const propuesta = identidad(await respuesta.json());
  await llamar(token, 'POST', `/propuestas/${propuesta.id}/decision`, {
    aprobar: true,
    totalVisto: 50000,
  });

  await page.addInitScript(() => localStorage.setItem('taller-inicial.recorrido-menu', '1'));
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);
  await page.goto(`/taller/ordenes/${orden.id}`);
  const tarjeta = page.getByRole('listitem').filter({ hasText: 'Pastillas de freno' });
  await tarjeta.getByRole('button', { name: 'Editar propuesta' }).click();
  await expect(tarjeta.getByText(/Si sube el total o cambia la pieza/)).toBeVisible();
  await tarjeta.getByLabel('Cantidad', { exact: true }).fill('1');
  await tarjeta.getByRole('button', { name: 'Guardar corrección' }).click();
  await expect(tarjeta.getByText('Aprobado', { exact: true })).toBeVisible();
  await expect(tarjeta.getByText(/25[.,]000/)).toBeVisible();
  const foto = tarjeta.getByRole('img');
  await expect(foto).toHaveAttribute('src', /^blob:/);
  const anterior = await foto.getAttribute('src');
  await tarjeta.getByRole('button', { name: 'Cambiar fotos' }).click();
  await tarjeta
    .locator('input[type=file]')
    .setInputFiles({ name: 'nueva.png', mimeType: 'image/png', buffer: PNG });
  await tarjeta.getByRole('button', { name: 'Guardar fotos' }).click();
  await expect(foto).toHaveAttribute('src', /^blob:/);
  await expect(foto).not.toHaveAttribute('src', anterior ?? '');
  await tarjeta.getByRole('button', { name: 'Editar propuesta' }).click();
  await tarjeta.getByLabel('Precio por unidad').fill('60000');
  await tarjeta.getByRole('button', { name: 'Guardar corrección' }).click();
  await expect(tarjeta.getByText('Esperando al cliente', { exact: true })).toBeVisible();
  await expect(page.getByText('Esperando aprobación', { exact: true }).first()).toBeVisible();
});

function identidad(valor: unknown): { id: string } {
  if (
    typeof valor !== 'object' ||
    valor === null ||
    !('id' in valor) ||
    typeof valor.id !== 'string'
  )
    throw new Error('Respuesta sin identidad');
  return { id: valor.id };
}
