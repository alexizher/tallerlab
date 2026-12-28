import { expect, type Page, test } from '@playwright/test';

const id = '00000000-0000-4000-8000-000000000001';
const perfil = {
  id,
  email: 'cliente@example.com',
  nombre: 'Cliente Prueba',
  telefono: null,
  documento: null,
  avisos: { push: false, correo: true, whatsapp: false },
  borradoSolicitadoEn: null,
};
const cuerpos: Record<string, unknown> = {
  '/api/clientes/yo': perfil,
  '/api/clientes/yo/historial': { ordenes: [], repuestosInstalados: [], garantiasVigentes: [] },
  '/api/motos': [],
  '/api/reservas': [],
  '/api/ordenes': [],
  '/api/notificaciones/pendientes': { total: 0, hasta: '2026-12-16T12:00:00Z', elementos: [] },
};

/** API simulada: `renovar` y `salir` deciden el estado de cada llamada según su número. */
async function simularApi(
  page: Page,
  { renovar, salir = () => 204 }: { renovar: (n: number) => number; salir?: (n: number) => number },
) {
  const llamadas = { renovar: 0, salir: 0, vencidas: 0 };
  await page.route('**/api/**', async (ruta) => {
    const { pathname } = new URL(ruta.request().url());
    if (pathname === '/api/auth/logout') return ruta.fulfill({ status: salir(++llamadas.salir) });
    if (pathname === '/api/auth/refresh') {
      const status = renovar(++llamadas.renovar);
      const sesion = { accessToken: `t${llamadas.renovar}`, usuario: { id, rol: 'CLIENTE' } };
      return ruta.fulfill({ status, json: status === 200 ? sesion : { message: 'falla' } });
    }
    const cuerpo = cuerpos[pathname];
    if (!cuerpo) return ruta.fulfill({ status: 404, json: null });
    // El primer acceso ya venció: cada petición de la pantalla recibe su 401.
    if (ruta.request().headers()['authorization'] === 'Bearer t1') {
      llamadas.vencidas += 1;
      return ruta.fulfill({ status: 401, json: { message: 'venció' } });
    }
    return ruta.fulfill({ json: cuerpo });
  });
  return llamadas;
}

test('al vencer el acceso, la pantalla renueva una sola vez y sigue abierta', async ({ page }) => {
  // Una tercera renovación sería una cookie repetida: la sesión se cerraría.
  const llamadas = await simularApi(page, { renovar: (n) => (n <= 2 ? 200 : 401) });

  await page.goto('/mi-moto/perfil');

  await expect(
    page.getByRole('button', { name: 'Instalar aplicación', exact: true }),
  ).toBeVisible();
  expect(llamadas.vencidas).toBeGreaterThan(1);
  expect(llamadas.renovar).toBe(2);
});

test('si la API está caída al abrir, espera y recupera la sesión sin pedir ingreso', async ({
  page,
}) => {
  await simularApi(page, { renovar: (n) => (n === 1 ? 502 : 200) });

  await page.goto('/mi-moto/perfil');

  await expect(
    page.getByRole('button', { name: 'Instalar aplicación', exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/mi-moto\/perfil$/);
});

test('salir sin señal no deja la cuenta abierta para quien recargue después', async ({ page }) => {
  const llamadas = await simularApi(page, {
    renovar: () => 200,
    salir: (n) => (n === 1 ? 502 : 204),
  });
  await page.goto('/mi-moto');
  await page.getByRole('button', { name: 'Salir' }).first().click();
  await expect(page).toHaveURL(/\/ingresar$/);
  await expect.poll(() => llamadas.salir).toBe(1);
  const renovadas = llamadas.renovar;

  await page.goto('/mi-moto');

  await expect(page).toHaveURL(/\/ingresar$/);
  expect(llamadas.salir).toBe(2);
  expect(llamadas.renovar).toBe(renovadas);
});

test('el ingreso espera su turno: una renovación lenta no se cruza con él', async ({ page }) => {
  const orden: string[] = [];
  await page.route('**/api/**', async (ruta) => {
    const { pathname } = new URL(ruta.request().url());
    if (pathname === '/api/auth/refresh') {
      orden.push('renueva');
      await new Promise((resolver) => setTimeout(resolver, 1_500));
      orden.push('renovación terminada');
      return ruta.fulfill({ status: 401, json: { message: 'Tu sesión terminó' } });
    }
    if (pathname === '/api/plataforma/turnstile') return ruta.fulfill({ json: { siteKey: null } });
    if (pathname === '/api/auth/login') {
      orden.push('entra');
      return ruta.fulfill({ json: { accessToken: 't2', usuario: { id, rol: 'MECANICO' } } });
    }
    return ruta.fulfill({ status: 404, json: null });
  });
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill('meca@taller.example');
  await page.getByLabel('Contraseña', { exact: true }).fill('clave-larga-1234');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();

  await expect.poll(() => orden.slice(0, 3)).toEqual(['renueva', 'renovación terminada', 'entra']);
  await expect.poll(() => new URL(page.url()).pathname).toMatch(/^\/taller/);
});
