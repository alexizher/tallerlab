import { expect, type Page, test } from '@playwright/test';
import { urlRaiz } from './apoyo.js';

const taller = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'motos-ana',
  subdominio: 'motos-ana.tallerlab.example',
  nombre: 'Motos Ana',
  plan: 'TALLER',
  estado: 'PRUEBA',
  pruebaHasta: null,
  ultimoPago: null,
  proximoCobro: null,
  personalizado: true,
  precioMensualCop: 5000,
};
const listado = (estado: string) => ({
  talleres: [{ ...taller, estado }],
  pagina: 1,
  total: 1,
  porPagina: 20,
  resumen: {
    porEstado: { PRUEBA: 1, ACTIVO: 0, SOLO_LECTURA: 0, EN_MORA: 0, SUSPENDIDO: 0 },
    porPlan: { BASICO: 0, TALLER: 1, PRO: 0 },
    ingresosMesCop: 0,
  },
});

/** API simulada: `servidor` se cambia durante la prueba. */
async function simularApi(page: Page) {
  const servidor = { renovar: 200, listar: 200, estado: 'PRUEBA', renovadas: 0, listadas: 0 };
  await page.route('**/api/**', (ruta) => {
    const { pathname } = new URL(ruta.request().url());
    if (pathname === '/api/plataforma/admin/sesion/renovar') {
      servidor.renovadas += 1;
      const json = { accessToken: `t${servidor.renovadas}`, rol: 'ADMIN_PLATAFORMA' };
      return ruta.fulfill({ status: servidor.renovar, json });
    }
    if (pathname === '/api/plataforma/admin/sesion/salir') {
      servidor.renovar = 401;
      return ruta.fulfill({ status: 204 });
    }
    if (pathname === '/api/plataforma/admin/talleres') {
      servidor.listadas += 1;
      return ruta.fulfill({ status: servidor.listar, json: listado(servidor.estado) });
    }
    return ruta.fulfill({ status: 404, json: { message: 'sin datos' } });
  });
  return servidor;
}

const abrir = (page: Page) => page.goto(`${urlRaiz()}/plataforma/admin`);
const fila = (page: Page) => page.getByRole('row', { name: /Motos Ana/ });
const ingreso = (page: Page) => page.getByRole('heading', { name: 'Iniciar sesión' });

test('recargar el panel conserva la sesión hasta que se sale', async ({ page }) => {
  await simularApi(page);
  await abrir(page);
  await expect(fila(page)).toBeVisible();
  await page.reload();
  await expect(fila(page)).toBeVisible();

  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(ingreso(page)).toBeVisible();
  await page.reload();
  await expect(ingreso(page)).toBeVisible();
});

test('si la API está caída al recargar, espera sin pedir la contraseña', async ({ page }) => {
  const servidor = await simularApi(page);
  servidor.renovar = 502;
  await abrir(page);
  await expect.poll(() => servidor.renovadas).toBeGreaterThan(0);
  await expect(page.getByText('Abriendo tu sesión…')).toBeVisible();
  servidor.renovar = 200;
  await expect(fila(page)).toBeVisible();
});

test('la tabla se actualiza con el botón y sola cada minuto', async ({ page }) => {
  await page.clock.install();
  const servidor = await simularApi(page);
  await abrir(page);
  await expect(fila(page)).toContainText('En prueba');
  await expect(fila(page)).toContainText(/Personalizado\$\s?5\.000 al mes, sobre Taller/);

  servidor.estado = 'ACTIVO';
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(fila(page)).toContainText('Activo');

  servidor.estado = 'EN_MORA';
  await page.clock.runFor(61_000);
  await expect(fila(page)).toContainText('En mora');

  // Un fallo de la actualización automática deja la lista como estaba.
  servidor.listar = 502;
  const antes = servidor.listadas;
  await page.clock.runFor(61_000);
  await expect.poll(() => servidor.listadas).toBeGreaterThan(antes);
  await expect(fila(page)).toContainText('En mora');
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});

test('el acceso se renueva antes de vencer y tras un 401 sin volver al ingreso', async ({
  page,
}) => {
  await page.clock.install();
  const servidor = await simularApi(page);
  await abrir(page);
  await expect(fila(page)).toBeVisible();
  const iniciales = servidor.renovadas;
  await page.clock.runFor(10 * 60_000 + 1_000);
  await expect.poll(() => servidor.renovadas).toBeGreaterThan(iniciales);

  const antes = servidor.renovadas;
  servidor.listar = 401;
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect.poll(() => servidor.renovadas).toBeGreaterThan(antes);
  servidor.listar = 200;
  await expect(fila(page)).toBeVisible();
  await expect(ingreso(page)).toHaveCount(0);
});

test('se agrega una persona al panel y se le quita el acceso', async ({ page }) => {
  await simularApi(page);
  const dueno = {
    id: '00000000-0000-4000-8000-000000000002',
    nombre: 'Alba Ríos',
    email: 'alba@example.com',
    activo: true,
    claveDefinida: true,
    esPropia: true,
    esPrincipal: true,
  };
  const luz = {
    id: '00000000-0000-4000-8000-000000000003',
    nombre: 'Luz Mora',
    email: 'luz@example.com',
    activo: true,
    claveDefinida: false,
    esPropia: false,
    esPrincipal: false,
  };
  await page.route('**/api/plataforma/admin/usuarios**', (ruta) => {
    const metodo = ruta.request().method();
    if (metodo === 'POST')
      return ruta.fulfill({ status: 201, json: { usuarios: [dueno, luz], correoEnviado: true } });
    const usuarios = metodo === 'PATCH' ? [dueno, { ...luz, activo: false }] : [dueno];
    return ruta.fulfill({ json: { usuarios } });
  });
  await page.route('**/api/plataforma/admin/usuarios/*/activo', (ruta) =>
    ruta.fulfill({ json: { usuarios: [dueno, { ...luz, activo: false }] } }),
  );
  await abrir(page);
  await page.getByRole('button', { name: 'Usuarios' }).click();
  await expect(page.getByText('Cuenta principal · Eres tú')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Quitar acceso' })).toHaveCount(0);

  await page.getByLabel('Nombre').fill('Luz Mora');
  await page.getByLabel('Correo').fill('luz@example.com');
  await page.getByRole('button', { name: 'Agregar y enviar enlace' }).click();
  await expect(page.getByText('Enviamos a luz@example.com el enlace')).toBeVisible();
  const persona = page.getByRole('listitem', { name: 'luz@example.com' });
  await expect(persona).toContainText('Falta que ponga su contraseña');

  await persona.getByRole('button', { name: 'Quitar acceso' }).click();
  await persona.getByRole('button', { name: 'Sí, quitar' }).click();
  await expect(persona).toContainText('Sin acceso');
});

test('el enlace del correo pone la contraseña y lleva al panel', async ({ page }) => {
  await simularApi(page);
  await page.route('**/api/plataforma/admin/clave', (ruta) => ruta.fulfill({ status: 204 }));
  await page.goto(`${urlRaiz()}/plataforma/clave#token-de-prueba-para-el-panel`);
  await page.getByLabel('Contraseña nueva').fill('clave-de-prueba-1');
  await page.getByLabel('Repítela').fill('clave-de-prueba-1');
  const enviada = page.waitForRequest('**/api/plataforma/admin/clave');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  expect((await enviada).postDataJSON()).toMatchObject({ token: 'token-de-prueba-para-el-panel' });
  await expect(page.getByRole('link', { name: 'Entrar al panel' })).toBeVisible();
});
