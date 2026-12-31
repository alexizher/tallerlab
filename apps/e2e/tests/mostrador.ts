import { expect, type Page } from '@playwright/test';
import { ADMIN, API, llamar, placaUnica, sufijo, tokenAdmin } from './apoyo.js';

export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

export async function clienteConMoto(
  placa: string,
  modelo = { marca: 'Kuntur', modelo: 'KMAX', cilindraje: 155 },
): Promise<{ email: string; motoId: string }> {
  const accessToken = await tokenAdmin();
  const email = `mostrador.${sufijo()}@correo.example`;
  const headers = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };
  const cliente = await fetch(`${API}/clientes`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      email,
      nombre: 'Cliente de mostrador',
      telefono: `3${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`,
      aceptaTratamientoDatos: true,
    }),
  });
  const { id } = (await cliente.json()) as { id: string };
  const moto = await fetch(`${API}/clientes/${id}/motos`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      placa,
      ...modelo,
      anio: 2023,
      kmActual: 12000,
    }),
  });
  expect(moto.status).toBe(201);
  return { email, motoId: ((await moto.json()) as { id: string }).id };
}

export async function entrarComoAdmin(page: Page): Promise<void> {
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);
}

export async function ordenEnDiagnostico(
  modelo?: Parameters<typeof clienteConMoto>[1],
): Promise<{ id: string; motoId: string; placa: string }> {
  const admin = await tokenAdmin();
  const placa = placaUnica();
  const { motoId } = await clienteConMoto(placa, modelo);
  const datos = new FormData();
  datos.append(
    'datos',
    JSON.stringify({
      motoId,
      fallaReportada: 'Frena mal',
      kmIngreso: 12000,
      gasolina: 50,
      checklist: [{ item: 'Llantas', estado: 'BIEN' }],
    }),
  );
  datos.append('firma', new Blob([PNG], { type: 'image/png' }), 'firma.png');
  const recepcion = await fetch(`${API}/ordenes/recepcion`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${admin}` },
    body: datos,
  });
  expect(recepcion.status).toBe(201);
  const { id } = (await recepcion.json()) as { id: string };
  const { version } = (await llamar(admin, 'GET', `/ordenes/${id}`)) as { version: number };
  await llamar(admin, 'POST', `/ordenes/${id}/transiciones`, { accion: 'DIAGNOSTICAR', version });
  return { id, motoId, placa };
}
