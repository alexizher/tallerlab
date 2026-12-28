import { expect, type Page, test } from '@playwright/test';
import { ADMIN } from '../tests/apoyo.js';
import { Grabadora, marcarToques } from './grabadora.js';
import {
  asignar,
  avanzar,
  enlaceDe,
  entregar,
  FOTO_FRENO,
  FOTO_MOTO,
  proponerFrenos,
  recibir,
  recuperarCupo,
  sembrarTaller,
  type Taller,
} from './sembrar.js';

let taller: Taller;

test.beforeAll(async () => {
  test.setTimeout(240_000);
  taller = await sembrarTaller();
  const [diana, camilo] = taller.mecanicos as [string, string];
  const aceite = {
    repuestoId: taller.repuestos['ACE-20W50']!,
    descripcion: 'Aceite 20W50 x 1 L',
    precioUnitario: 38_000,
  };
  const kit = {
    repuestoId: taller.repuestos['KIT-ARR']!,
    descripcion: 'Kit de arrastre',
    precioUnitario: 180_000,
  };
  await entregar(await recibir(taller, 'kz', 'Revisión general', 41_200), 'TARJETA', diana, kit);
  await entregar(
    await recibir(taller, 'faena', 'Cambio de aceite', 31_900),
    'EFECTIVO',
    camilo,
    aceite,
  );
  await asignar(await recibir(taller, 'kmax', 'Cambio de aceite', 9_900), camilo);
  await recuperarCupo();
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(marcarToques);
  await page.addInitScript(() => localStorage.setItem('taller-inicial.recorrido-menu', '1'));
});

async function entrar(page: Page): Promise<void> {
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);
}

const grabadora = (page: Page, nombre: string) =>
  new Grabadora(page, nombre, test.info().outputPath('cuadros'));

test('recepcion', async ({ page }) => {
  await entrar(page);
  await page.goto('/taller/recepcion');
  const placa = page.getByRole('textbox', { name: /placa/i }).first();
  await expect(placa).toBeVisible();
  const g = grabadora(page, 'recepcion');
  await g.empezar('Escribe la placa y busca el vehículo');
  await g.escribir(placa, 'KLM42F');
  await g.tocar(page.getByRole('button', { name: 'Buscar', exact: true }));
  await g.tocar(page.getByRole('button', { name: /Revisión general/ }));
  g.explicar('Anota kilometraje y gasolina');
  await g.escribir(page.getByLabel('Kilometraje'), '12350');
  await g.tocar(page.getByRole('button', { name: '3/4' }));
  g.explicar('Deja con foto los daños que ya traía');
  const danos = page.getByRole('group', { name: 'Estado de Carenaje y plásticos' });
  await g.tocar(danos.getByRole('button', { name: 'Daño' }));
  await g.escribir(page.getByLabel(/Qué daño tiene/), 'Rayón en el lado derecho');
  await page.locator('input[type=file]').first().setInputFiles(FOTO_MOTO);
  await g.pausa(900);
  g.explicar('El cliente firma en la pantalla');
  await g.firmar(page.getByLabel('Firma del cliente'));
  await g.tocar(page.getByRole('button', { name: 'Recibir el vehículo' }));
  await expect(page).toHaveURL(/\/taller\/ordenes\//);
  g.explicar('La orden queda abierta con fotos y firma');
  await g.mostrar(page.getByRole('img', { name: /Foto de Carenaje/ }));
  g.portada();
  await g.terminar();
});

test('diagnostico', async ({ page }) => {
  const orden = await recibir(taller, 'centella', 'Mantenimiento de frenos', 23_900);
  await entrar(page);
  await expect(page.getByRole('heading', { name: 'Órdenes en el taller' })).toBeVisible();
  const g = grabadora(page, 'diagnostico');
  await g.empezar('El tablero muestra cada vehículo por etapa');
  g.portada();
  const tarjeta = page.locator(`a[href="/taller/ordenes/${orden}"]`);
  await g.tocar(tarjeta);
  await expect(page.getByRole('heading', { name: /^Orden \d+$/ })).toBeVisible();
  g.explicar('Asigna la orden a un mecánico');
  const mecanico = page.getByLabel('Mecánico', { exact: true });
  await g.mostrar(mecanico);
  await mecanico.selectOption({ label: 'Diana Mora' });
  await g.pausa(900);
  await g.tocar(page.getByRole('button', { name: 'Empezar diagnóstico' }));
  g.explicar('El mecánico cotiza lo que encontró');
  await g.tocar(page.getByRole('button', { name: 'Cotizar repuesto o mano de obra' }));
  await g.escribir(page.getByLabel('Qué se necesita'), 'Disco y pastillas');
  await g.escribir(page.getByLabel('Marca', { exact: true }), 'Genérica');
  await g.escribir(page.getByLabel('Precio por unidad (pesos)'), '180000');
  await g.escribir(page.getByLabel('Por qué hace falta'), 'El disco quedó rayado.');
  await page.locator('input[type=file][multiple]').setInputFiles(FOTO_FRENO);
  g.explicar('Agrega la foto y se la manda al cliente');
  await g.mostrar(page.getByText(/^Fotos de la evidencia/));
  await g.pausa(500);
  await g.tocar(page.getByRole('button', { name: 'Enviar al cliente' }));
  await g.mostrar(page.getByText('Esperando al cliente'));
  await g.terminar();
});

test('aprobacion', async ({ page }) => {
  const orden = await recibir(taller, 'acceso', 'Mantenimiento de frenos', 18_400);
  await avanzar(orden, 'DIAGNOSTICAR');
  await proponerFrenos(orden);
  await page.goto(await enlaceDe(taller, 'acceso'));
  const foto = page.getByAltText(/^Foto 1 de/);
  await expect(foto).toBeVisible();
  const g = grabadora(page, 'aprobacion');
  await g.empezar('El cliente abre el enlace, sin crear cuenta');
  g.explicar('Ve la foto, el motivo y el precio');
  await g.mostrar(foto);
  await g.pausa(1200);
  g.portada();
  await g.pausa(1200);
  g.explicar('Decide ahí mismo');
  await g.pausa(500);
  await g.tocar(page.getByRole('button', { name: /^Aprobar/ }));
  await expect(page.getByText('Aprobado', { exact: true })).toBeVisible();
  g.explicar('La orden se actualiza con lo aprobado');
  await g.mostrar(page.getByText('Trabajos y repuestos'), 'start');
  await g.terminar();
});

test('cotizacion', async ({ page }) => {
  await entrar(page);
  await page.goto('/taller/cotizaciones');
  await expect(page.getByRole('heading', { name: 'Cotizaciones' })).toBeVisible();
  const g = grabadora(page, 'cotizacion');
  await g.empezar('Prepara la cotización antes de recibir');
  await g.tocar(page.getByRole('button', { name: 'Nueva cotización' }));
  await g.escribir(page.getByLabel('Placa del vehículo'), 'BSK29E');
  await g.tocar(page.getByRole('button', { name: 'Buscar vehículo' }));
  g.explicar('Agrega lo que vas a cobrar');
  await g.escribir(page.getByLabel('Descripción'), 'Cambio de kit de arrastre');
  await g.escribir(page.getByLabel('Precio por unidad (COP)'), '60000');
  await g.tocar(page.getByRole('button', { name: 'Agregar línea' }));
  await g.tocar(page.getByRole('button', { name: 'Crear cotización' }));
  const enlace = page.getByRole('link', { name: 'Vista del cliente' });
  await expect(enlace).toBeVisible();
  g.explicar('Mándala por correo, WhatsApp o enlace');
  await g.mostrar(enlace);
  await g.pausa(1200);
  g.portada();
  await page.goto((await enlace.getAttribute('href'))!);
  g.explicar('El cliente la acepta desde su celular');
  await g.pausa(900);
  await g.tocar(page.getByRole('button', { name: 'Aceptar cotización' }));
  await expect(page.getByText(/^Aceptada/)).toBeVisible();
  await g.terminar();
});

test('entrega', async ({ page }) => {
  const orden = await recibir(taller, 'faena', 'Revisión general', 32_400);
  await avanzar(orden, 'DIAGNOSTICAR', 'INICIAR_REPARACION', 'ENVIAR_A_CONTROL', 'FINALIZAR');
  await entrar(page);
  await page.goto(`/taller/ordenes/${orden}`);
  const cobrar = page.getByRole('heading', { name: 'Cobrar' });
  await expect(cobrar).toBeVisible();
  const g = grabadora(page, 'entrega');
  await g.empezar('El trabajo está listo para entregar');
  g.explicar('Registra el pago y su medio');
  await g.mostrar(cobrar, 'start');
  const medios = page.getByRole('group', { name: 'Medio de pago' });
  await g.tocar(medios.getByRole('button', { name: 'Tarjeta' }));
  await g.tocar(page.getByRole('button', { name: /Registrar pago de/ }));
  g.explicar('El cliente firma la entrega');
  await expect(page.getByRole('heading', { name: 'Entregar el vehículo' })).toBeVisible();
  await g.firmar(page.getByLabel('Firma del cliente').last());
  await g.tocar(page.getByRole('button', { name: 'Entregar vehículo' }));
  g.explicar('El recibo queda listo para imprimir');
  const recibo = page.getByRole('button', { name: 'Imprimir recibo' });
  await expect(recibo).toBeVisible();
  await g.mostrar(recibo);
  g.portada();
  await g.terminar();
});

test('inventario', async ({ page }) => {
  await entrar(page);
  await page.goto('/taller/inventario');
  const filtro = page.getByText('Filtro de aceite').first();
  await expect(filtro).toBeVisible();
  const g = grabadora(page, 'inventario');
  await g.empezar('Consulta existencias y precios');
  await g.mostrar(filtro);
  g.explicar('Los que bajan del mínimo quedan marcados');
  await g.pausa(1600);
  g.portada();
  await g.tocar(filtro);
  g.explicar('Cada entrada y salida queda registrada');
  await expect(page.getByText(/^Entrada/).last()).toBeVisible();
  await g.mostrar(page.getByRole('heading', { name: 'Kardex' }));
  await g.pausa(1200);
  await page.goto('/taller/inventario/compras');
  g.explicar('El pedido sugerido dice qué comprar');
  await g.tocar(page.getByRole('button', { name: 'Pedido sugerido' }));
  await g.mostrar(page.getByLabel(/Cantidad a pedir de Filtro/));
  await g.terminar();
});

test('ingresos', async ({ page }) => {
  await entrar(page);
  await page.goto('/taller/ingresos');
  const margen = page.getByText('Margen de repuestos');
  await expect(margen).toBeVisible();
  const g = grabadora(page, 'ingresos');
  await g.empezar('Mira cuánto entró en el mes');
  await g.pausa(900);
  g.portada();
  g.explicar('Separa mano de obra, repuestos y margen');
  await g.mostrar(margen);
  await g.pausa(1800);
  await page.goto('/taller/comisiones');
  g.explicar('Las comisiones salen calculadas');
  await expect(page.getByText('Diana Mora').first()).toBeVisible();
  await g.pausa(1800);
  await g.mostrar(page.getByRole('table'));
  await g.terminar();
});
