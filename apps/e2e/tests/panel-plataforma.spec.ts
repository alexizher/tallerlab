import { expect, test } from '@playwright/test';
import {
  ADMIN,
  crearOperadorPlataforma,
  OPERADOR,
  registrarTallerDePrueba,
  registrarVehiculoDePrueba,
  restaurarPlanBasico,
  urlRaiz,
} from './apoyo.js';

const SLUG = 'soporte-plataforma';
const NOMBRE = 'Taller de soporte';

test.beforeEach(async ({ page }) => {
  await crearOperadorPlataforma();
  await restaurarPlanBasico();
  await registrarTallerDePrueba(SLUG, NOMBRE);
  await page.goto(`${urlRaiz()}/plataforma/admin`);
  await page.getByLabel('Correo').fill(OPERADOR);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Talleres', exact: true })).toBeVisible();
});

test.afterEach(restaurarPlanBasico);

test('un cambio del catálogo se confirma, queda en el historial y llega a la portada', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Planes y prueba' }).click();
  const basico = page.getByRole('form', { name: 'Plan Básico' });
  await basico.getByLabel('Mensajes de WhatsApp al mes').fill('50');
  await basico.getByLabel('Motivo').fill('Cupo de cortesía');
  await basico.getByRole('button', { name: 'Revisar cambio' }).click();
  await expect(page.getByText('La web pública mostrará')).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar cambio' }).click();
  await expect(page.getByText('WhatsApp al mes: 0 → 50').first()).toBeVisible();

  await page.goto(urlRaiz());
  await expect(
    page.getByRole('article', { name: 'Básico' }).getByText('50 mensajes de WhatsApp al mes'),
  ).toBeVisible();
});

test('un modelo escrito por un taller se corrige, se aprueba y luego se quita', async ({
  page,
}) => {
  const n = Date.now();
  await registrarVehiculoDePrueba(SLUG, `Simbol ${n}`);
  await page.getByRole('button', { name: 'Modelos', exact: true }).click();
  const pendiente = page.getByRole('form', { name: `Marca e2e Simbol ${n}` });
  await pendiente.getByLabel('Modelo').fill(`Symbol ${n}`);
  await pendiente.getByRole('button', { name: 'Aprobar' }).click();
  await expect(pendiente).toHaveCount(0);

  await page.getByLabel('Buscar en la lista').fill(`symbol ${n}`);
  await expect(page.getByText('Carro, 1598 cc')).toHaveCount(1);
  await page.getByRole('button', { name: `Quitar Marca e2e Symbol ${n}` }).click();
  await page.getByRole('button', { name: 'Quitar', exact: true }).click();
  await expect(page.getByText('Ningún modelo coincide con la búsqueda.')).toBeVisible();
});

test('soporte ajusta límites y corrige la configuración de un taller con motivo', async ({
  page,
}) => {
  await page.getByLabel('Nombre o subdominio').fill(SLUG);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.getByRole('button', { name: NOMBRE }).click();
  const ficha = page.getByRole('region', { name: 'Ficha del taller' });
  await ficha.getByLabel('Acción').selectOption('AJUSTAR_LIMITES');
  await ficha.getByRole('checkbox', { name: 'Usuarios sin tope' }).check();
  await ficha.getByLabel('Motivo', { exact: true }).fill('Acuerdo comercial');
  await ficha.getByRole('button', { name: 'Revisar cambio' }).click();
  await ficha.getByRole('button', { name: 'Confirmar cambio' }).click();
  await expect(ficha.getByText('Usuarios: Sin tope')).toBeVisible();

  await ficha.getByText('Configuración del taller', { exact: true }).click();
  await ficha.getByRole('button', { name: 'Bahías' }).click();
  const nombre = `Elevador ${Date.now()}`;
  await ficha.getByLabel('Nombre de la bahía').fill(nombre);
  await ficha.getByRole('button', { name: 'Agregar bahía' }).click();
  await expect(ficha.getByText('Escribe el motivo del cambio')).toBeVisible();
  await ficha.getByLabel('Motivo de los cambios de configuración').fill('Pidió otra bahía');
  await ficha.getByLabel('Nombre de la bahía').fill(nombre);
  await ficha.getByRole('button', { name: 'Agregar bahía' }).click();
  await expect(ficha.getByText(`Nombre: sin valor → ${nombre}`)).toBeVisible();

  await ficha.getByRole('button', { name: 'Paquetes', exact: true }).click();
  await expect(ficha.getByRole('heading', { name: 'Paquetes', exact: false })).toBeVisible();
  await ficha.getByRole('button', { name: 'Personal', exact: true }).click();
  const correo = `mecanico-${Date.now()}@soporte.example`;
  await ficha.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Luis Mora');
  await ficha.getByRole('textbox', { name: 'Correo', exact: true }).fill(correo);
  await ficha.getByRole('button', { name: 'Agregar y enviar enlace' }).click();
  await expect(ficha.getByText('Rol: sin valor → MECANICO')).toBeVisible();
  await expect(ficha.getByText(`Mecánico · ${correo}`)).toBeVisible();
});
