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
  await page.getByRole('button', { name: 'Cambios', exact: true }).click();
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

  await page.getByRole('button', { name: /^Sugeridos/ }).click();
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

  await ficha.getByRole('button', { name: 'Configuración', exact: true }).click();
  await ficha.getByRole('button', { name: 'Bahías' }).click();
  const nombre = `Elevador ${Date.now()}`;
  await ficha.getByLabel('Nombre de la bahía').fill(nombre);
  await ficha.getByRole('button', { name: 'Agregar bahía' }).click();
  await expect(ficha.getByText('Escribe el motivo del cambio')).toBeVisible();
  await ficha.getByLabel('Motivo de los cambios de configuración').fill('Pidió otra bahía');
  await ficha.getByLabel('Nombre de la bahía').fill(nombre);
  await ficha.getByRole('button', { name: 'Agregar bahía' }).click();
  const verCambios = async () => {
    await ficha.getByRole('button', { name: 'Historial', exact: true }).click();
    await ficha.getByRole('button', { name: 'Cambios de soporte' }).click();
  };
  await verCambios();
  await expect(ficha.getByText(`Nombre: sin valor → ${nombre}`)).toBeVisible();

  // Al volver, la configuración sigue abierta y con su motivo.
  await ficha.getByRole('button', { name: 'Configuración', exact: true }).click();
  await expect(ficha.getByLabel('Motivo de los cambios de configuración')).toHaveValue(
    'Pidió otra bahía',
  );

  await ficha.getByRole('button', { name: 'Paquetes', exact: true }).click();
  await expect(ficha.getByRole('heading', { name: 'Paquetes', exact: false })).toBeVisible();
  await ficha.getByRole('button', { name: 'Personal', exact: true }).click();
  const correo = `mecanico-${Date.now()}@soporte.example`;
  await ficha.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Luis Mora');
  await ficha.getByRole('textbox', { name: 'Correo', exact: true }).fill(correo);
  await ficha.getByRole('button', { name: 'Agregar y enviar enlace' }).click();
  await expect(ficha.getByText(`Mecánico · ${correo}`)).toBeVisible();
  await verCambios();
  await expect(ficha.getByText('Rol: sin valor → MECANICO')).toBeVisible();
});

test('recargar conserva la sesión y salir la cierra', async ({ page }) => {
  const titulo = page.getByRole('heading', { name: 'Talleres', exact: true });
  await page.reload();
  await expect(titulo).toBeVisible();

  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
});

test('un taller recibe un plan personalizado con su valor y sus funciones', async ({ page }) => {
  const slug = 'plan-a-la-medida';
  await registrarTallerDePrueba(slug, 'Taller a la medida');
  await page.reload();
  await page.getByLabel('Nombre o subdominio').fill(slug);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.getByRole('button', { name: 'Taller a la medida' }).click();
  const ficha = page.getByRole('region', { name: 'Ficha del taller' });
  await ficha.getByLabel('Acción').selectOption('PERSONALIZAR_PLAN');
  await ficha.getByLabel('Valor mensual en COP').fill('5000');
  await ficha.getByRole('checkbox', { name: 'Usuarios sin tope' }).uncheck();
  await ficha.getByLabel('Usuarios', { exact: true }).fill('4');
  await ficha.getByRole('checkbox', { name: 'Caja completa' }).check();
  await ficha.getByLabel('Motivo', { exact: true }).fill('Acuerdo con el taller');
  await ficha.getByRole('button', { name: 'Revisar cambio' }).click();
  await ficha.getByRole('button', { name: 'Confirmar cambio' }).click();
  await expect(ficha.getByText('Usuarios: 4 ·')).toBeVisible();
  await expect(ficha.getByText(/Plan personalizado, sobre/)).toBeVisible();

  await page.getByRole('button', { name: 'Volver a talleres' }).click();
  await page.getByLabel('Plan', { exact: true }).selectOption('personalizados');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByRole('row', { name: /Taller a la medida/ })).toContainText('5.000 al mes');
});

test('el taller abierto sigue al recargar y atrás vuelve a la lista filtrada', async ({ page }) => {
  await page.getByLabel('Nombre o subdominio').fill(SLUG);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.getByRole('button', { name: NOMBRE }).click();
  const ficha = page.getByRole('region', { name: 'Ficha del taller' });
  await ficha.getByRole('button', { name: 'Accesos' }).click();
  await expect(ficha.getByRole('heading', { name: /Quién entra al taller/ })).toBeVisible();

  await page.goBack();
  await expect(ficha.getByLabel('Acción')).toBeVisible();
  await page.goBack();
  await expect(ficha).toHaveCount(0);
  await expect(page.getByLabel('Nombre o subdominio')).toHaveValue(SLUG);
  await expect(page.getByRole('button', { name: NOMBRE })).toBeFocused();

  await page.goForward();
  await page.reload();
  await expect(ficha.getByRole('heading', { name: NOMBRE })).toBeVisible();
});
