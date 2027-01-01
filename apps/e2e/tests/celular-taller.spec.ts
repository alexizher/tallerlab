import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import {
  ADMIN,
  API,
  cupoActual,
  llamar,
  placaUnica,
  prepararTaller,
  sufijo,
  tokenAdmin,
} from './apoyo.js';

const ANCHO = 360;
const ALTO_MINIMO = 44;
const FIRMA = new URL('../demos/fotos/moto.jpg', import.meta.url);

/** Pantallas del panel que recorre la administración. */
const PANTALLAS = [
  '',
  'recepcion',
  'cotizaciones',
  'entregadas',
  'dias-cerrados',
  'reservas',
  'inventario',
  'inventario/compras',
  'fichas',
  'clientes',
  'caja',
  'ingresos',
  'calificaciones',
  'tiempos',
  'comisiones',
  'configuracion',
  'configuracion/bahias',
  'configuracion/correo',
  'configuracion/horario',
  'configuracion/marca',
  'configuracion/pagos',
  'configuracion/paquetes',
  'configuracion/personal',
  'configuracion/ubicacion',
  'configuracion/vehiculos',
  'suscripcion',
] as const;

let paquete: string;
let ordenPorCobrar: string;
let ordenConFicha: string;
let cliente: string;
let repuesto: string;

async function recibir(motoId: string, paqueteId: string, kmIngreso: number): Promise<string> {
  const token = await tokenAdmin();
  const formulario = new FormData();
  formulario.append(
    'datos',
    JSON.stringify({
      motoId,
      paqueteId,
      kmIngreso,
      gasolina: 50,
      checklist: [{ item: 'Llantas', estado: 'BIEN' }],
    }),
  );
  formulario.append('firma', new Blob([readFileSync(FIRMA)], { type: 'image/jpeg' }), 'firma.jpg');
  const res = await fetch(`${API}/ordenes/recepcion`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formulario,
  });
  if (!res.ok) throw new Error(`Recepción: ${res.status}`);
  return ((await res.json()) as { id: string }).id;
}

async function recibirYTerminar(motoId: string, paqueteId: string): Promise<string> {
  const id = await recibir(motoId, paqueteId, 1200);
  const token = await tokenAdmin();
  for (const accion of ['DIAGNOSTICAR', 'INICIAR_REPARACION', 'ENVIAR_A_CONTROL', 'FINALIZAR']) {
    const { version } = (await llamar(token, 'GET', `/ordenes/${id}`)) as { version: number };
    await llamar(token, 'POST', `/ordenes/${id}/transiciones`, { accion, version });
  }
  return id;
}

test.use({ viewport: { width: ANCHO, height: 740 }, hasTouch: true, isMobile: true });

test.beforeAll(async () => {
  const preparado = await prepararTaller();
  const { paqueteId } = preparado;
  paquete = preparado.paquete;
  const token = await tokenAdmin();
  const n = sufijo();
  cliente = `Cliente celular ${n}`;
  repuesto = `Repuesto celular ${n}`;
  const { id } = (await llamar(token, 'POST', '/clientes', {
    nombre: cliente,
    telefono: `30000${n}`,
    aceptaTratamientoDatos: true,
  })) as { id: string };
  const moto = (await llamar(token, 'POST', `/clientes/${id}/motos`, {
    placa: placaUnica(),
    marca: 'Lumbre',
    modelo: 'Acceso 125',
    anio: 2022,
    cilindraje: 125,
    kmActual: 1000,
  })) as { id: string };
  await llamar(token, 'POST', '/inventario/repuestos', {
    sku: `CEL-${n}`,
    nombre: repuesto,
    precioVenta: 20_000,
    stockMinimo: 1,
  });
  // Bahía propia: otras pruebas ocupan el mismo turno.
  await llamar(token, 'POST', '/bahias', { nombre: `Bahía celular ${n}` });
  await llamar(token, 'POST', '/reservas', {
    motoId: moto.id,
    paqueteId,
    inicio: cupoActual(),
  });
  ordenPorCobrar = await recibirYTerminar(moto.id, paqueteId);
  const conFicha = (await llamar(token, 'POST', `/clientes/${id}/motos`, {
    placa: placaUnica(),
    marca: 'Nativa',
    modelo: 'NB190R',
    anio: 2022,
    cilindraje: 184,
    kmActual: 8000,
  })) as { id: string };
  ordenConFicha = await recibir(conFicha.id, paqueteId, 8120);
});

test.beforeEach(async ({ page }) => {
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/taller$/);
});

async function abrir(page: Page, ruta: string): Promise<void> {
  await page.goto(`/taller${ruta && `/${ruta}`}`);
  await expect(page.locator('main').getByRole('heading').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
}

const anchoDePagina = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

/** Botones y campos de `main` más bajos de lo que un dedo toca con comodidad. */
const controlesBajos = (page: Page) =>
  page.evaluate(
    (minimo) =>
      [
        ...document.querySelectorAll<HTMLElement>(
          'main :is(button, select, input:not([type=checkbox], [type=radio], [type=file], [type=hidden]))',
        ),
      ]
        .map((e) => ({ e, alto: e.getBoundingClientRect().height }))
        .filter(({ alto }) => alto > 1 && alto < minimo)
        .map(({ e, alto }) => `${e.getAttribute('aria-label') ?? e.innerText} (${alto} px)`),
    ALTO_MINIMO,
  );

/** Pocas pantallas por prueba: si una falla, el nombre dice cerca de cuál. */
const POR_GRUPO = 5;
for (let i = 0; i < PANTALLAS.length; i += POR_GRUPO) {
  const grupo = PANTALLAS.slice(i, i + POR_GRUPO);
  test(`caben en el celular: ${grupo.map((r) => r || 'tablero').join(', ')}`, async ({ page }) => {
    test.setTimeout(60_000);
    for (const ruta of grupo) {
      await abrir(page, ruta);
      expect.soft(await anchoDePagina(page), `ancho de /taller/${ruta}`).toBe(ANCHO);
      expect.soft(await controlesBajos(page), `controles de /taller/${ruta}`).toEqual([]);
    }
  });
}

test('la orden muestra lo más consultado de la ficha y abre cada parte con un toque', async ({
  page,
}) => {
  await abrir(page, `ordenes/${ordenConFicha}`);
  const ficha = page.getByRole('region', { name: 'Ficha técnica' });
  await expect(ficha.getByText('Entró con 8.120 km: revisión de 8.000')).toBeVisible();
  await expect(ficha.getByText('Se cambia: Bujía, Aceite de motor')).toBeVisible();
  await expect(ficha.getByText('CHISPAX C8-DEMO')).toBeVisible();

  await ficha.getByRole('link', { name: 'Torques' }).click();
  await expect(page.getByText('Tornillo de drenaje de aceite')).toBeVisible();
  const partes = page.getByRole('navigation', { name: 'Partes de la ficha' });
  await partes.getByRole('button', { name: 'Revisión' }).click();
  await expect(page.getByRole('button', { name: '8.000', pressed: true })).toBeVisible();
  await expect(page.getByText('Tornillo de drenaje de aceite')).toBeHidden();
  await page.getByRole('button', { name: '12.000' }).click();
  await expect(page.getByText('Se cambia a los 12.000 km')).toBeVisible();

  // Recargar conserva la moto y la parte abierta, y se vuelve a la misma orden.
  await page.reload();
  await expect(page.getByText('Se cambia a los 8.000 km')).toBeVisible();
  await page.getByRole('link', { name: 'Volver a la orden' }).click();
  await expect(page).toHaveURL(new RegExp(`/taller/ordenes/${ordenConFicha}$`));
});

/** Fichas difíciles de acomodar: presiones juntas, 13 revisiones, textos largos y sin tabla. */
const FICHAS_DIFICILES = [
  'mxt-brinco-50',
  'vicuna-mqx-125',
  'rodar-centella-ns-160-fi',
  'kuntur-ktz-250',
  'nativa-nre-300',
];
test('cada parte de una ficha cabe en el celular y ningún botón tapa el último dato', async ({
  page,
}) => {
  test.setTimeout(90_000);
  for (const id of FICHAS_DIFICILES) {
    await abrir(page, `fichas?ficha=${id}`);
    const partes = page.getByRole('navigation', { name: 'Partes de la ficha' });
    for (const boton of await partes.getByRole('button').all()) {
      const parte = await boton.innerText();
      await boton.click();
      await expect(boton).toHaveAttribute('aria-pressed', 'true');
      expect.soft(await page.evaluate(() => window.scrollY), `inicio de ${id}, ${parte}`).toBe(0);
      expect.soft(await anchoDePagina(page), `ancho de ${id}, ${parte}`).toBe(ANCHO);
      expect.soft(await controlesBajos(page), `controles de ${id}, ${parte}`).toEqual([]);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const [fin, barra] = await Promise.all([
        page.locator('article > div').boundingBox(),
        partes.boundingBox(),
      ]);
      expect.soft(fin!.y + fin!.height, `final de ${id}, ${parte}`).toBeLessThanOrEqual(barra!.y);
    }
  }
});

test('un scooter de correa no ofrece kit de arrastre, ni aunque la dirección lo pida', async ({
  page,
}) => {
  await abrir(page, 'fichas?ficha=nativa-alteza-125&vista=kit');
  const partes = page.getByRole('navigation', { name: 'Partes de la ficha' });
  await expect(partes.getByRole('button', { name: 'A la mano', pressed: true })).toBeVisible();
  await expect(partes.getByRole('button', { name: 'Kit' })).toHaveCount(0);
  await expect(page.getByText('Aceite de motor').first()).toBeVisible();
});

test('al cobrar se ven los cuatro medios de pago y se puede volver', async ({ page }) => {
  await abrir(page, `ordenes/${ordenPorCobrar}`);
  const medios = page.getByRole('group', { name: 'Medio de pago' });
  await expect(medios.getByRole('button', { name: 'Efectivo' })).toBeVisible();
  expect(await anchoDePagina(page)).toBe(ANCHO);
  for (const medio of await medios.getByRole('button').all()) {
    const caja = (await medio.boundingBox())!;
    expect(caja.x + caja.width).toBeLessThanOrEqual(ANCHO);
  }
  expect(await controlesBajos(page)).toEqual([]);
  await page.getByRole('link', { name: 'Volver a órdenes' }).click();
  await expect(page).toHaveURL(/\/taller$/);
});

test('una cita del día se lee a lo ancho de la pantalla', async ({ page }) => {
  await abrir(page, 'reservas');
  const cita = page.getByRole('listitem').filter({ hasText: paquete });
  await expect(cita).toBeVisible();
  const servicio = (await cita.getByText(paquete, { exact: true }).boundingBox())!;
  expect(servicio.width).toBeGreaterThanOrEqual(250);
});

test('el horario muestra completa la hora de abrir y la de cerrar', async ({ page }) => {
  await abrir(page, 'configuracion/horario');
  for (const campo of ['Lunes: abre', 'Lunes: cierra']) {
    const caja = (await page.getByLabel(campo).boundingBox())!;
    expect(caja.width).toBeGreaterThanOrEqual(140);
  }
  await expect(page.getByRole('link', { name: 'Horario' })).toBeInViewport({ ratio: 1 });
});

test('al tocar un cliente o un repuesto se ve su detalle', async ({ page }) => {
  await abrir(page, 'clientes');
  await page.getByLabel('Buscar por nombre, placa o celular').fill(cliente);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByRole('button', { name: cliente }).click();
  await expect(page.getByRole('heading', { name: cliente })).toBeInViewport();
  await page.getByRole('button', { name: 'Cerrar ficha' }).click();
  await expect(page.getByRole('heading', { name: cliente })).toBeHidden();

  await abrir(page, 'inventario');
  await page.getByLabel('Buscar por código o nombre').fill(repuesto);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByRole('button', { name: repuesto }).click();
  await expect(page.getByRole('heading', { name: repuesto })).toBeInViewport();
});
