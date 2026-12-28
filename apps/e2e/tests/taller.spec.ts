import { expect, type Page, test } from '@playwright/test';
import {
  ADMIN,
  API,
  codigoDeAcceso,
  cupoActual,
  llamar,
  placaUnica,
  prepararTaller,
  sufijo,
  tokenAdmin,
} from './apoyo.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

// El recorrido guiado se abre la primera vez y tapa la pantalla: aquí ya se da por visto.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('taller-inicial.recorrido-menu', '1'));
});

async function clienteConMoto(placa: string): Promise<{ email: string; motoId: string }> {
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
      marca: 'Kuntur',
      modelo: 'KMAX',
      anio: 2023,
      cilindraje: 155,
      kmActual: 12000,
    }),
  });
  expect(moto.status).toBe(201);
  return { email, motoId: ((await moto.json()) as { id: string }).id };
}

test('de la reserva a la entrega: recepción, repuesto aprobado, pago con Bre-B y firma', async ({
  page,
  browser,
}) => {
  const { paquete, paqueteId } = await prepararTaller();
  const placa = placaUnica();
  const { email: emailCliente, motoId } = await clienteConMoto(placa);
  // Recepción agenda la cita del cliente para el cupo en curso.
  await llamar(await tokenAdmin(), 'POST', '/reservas', {
    motoId,
    paqueteId,
    inicio: cupoActual(),
  });

  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);

  await page.getByRole('link', { name: 'Recepción' }).click();
  await expect(page).toHaveURL(/\/taller\/recepcion$/);
  await page.getByRole('button', { name: new RegExp(`${paquete}`) }).click();

  await page.getByLabel('Kilometraje').fill('12350');
  await page.getByRole('button', { name: '3/4' }).click();
  await page
    .getByRole('group', { name: 'Estado de Llantas' })
    .getByRole('button', { name: 'Daño' })
    .click();
  await page.getByLabel('Qué daño tiene: Llantas').fill('Llanta trasera gastada');
  await page.locator('input[type=file]').setInputFiles({
    name: 'llanta.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await expect(page.getByRole('button', { name: 'Recibir el vehículo' })).toBeDisabled();

  const lienzo = page.getByLabel('Firma del cliente');
  await lienzo.scrollIntoViewIfNeeded();
  const caja = (await lienzo.boundingBox())!;
  await page.mouse.move(caja.x + 30, caja.y + 80);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++)
    await page.mouse.move(caja.x + 30 + i * 15, caja.y + 80 + (i % 2) * 20);
  await page.mouse.up();

  await page.getByRole('button', { name: 'Recibir el vehículo' }).click();
  // El primer guardado tras arrancar la API sube fotos al almacenamiento: margen amplio.
  await expect(page).toHaveURL(/\/taller\/ordenes\//, { timeout: 20_000 });
  await expect(page.getByRole('heading', { name: /^Orden \d+$/ })).toBeVisible();
  await expect(page.getByText('Recibida con 12.350 km y tanque en 3/4')).toBeVisible();
  await expect(page.getByText('Llanta trasera gastada')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Foto de Llantas' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Firma del cliente/ })).toBeVisible();

  const avanzar = async (accion: string) => {
    await page.getByRole('button', { name: accion }).click();
    await expect(page.getByRole('button', { name: accion })).toBeHidden();
  };
  await avanzar('Empezar diagnóstico');

  await page.getByRole('button', { name: 'Agregar repuesto a la orden' }).click();
  await page.getByLabel('Procedencia').selectOption('TRAIDO_POR_CLIENTE');
  await page.getByLabel('Qué se necesita').fill('Bombillo delantero');
  await page.getByLabel('Marca', { exact: true }).fill('Luzco');
  await expect(page.getByLabel('Precio por unidad (pesos)')).toHaveValue('0');
  await page.getByRole('button', { name: 'Guardar en la orden' }).click();
  await expect(page.getByText('Bombillo delantero', { exact: true }).first()).toBeVisible();

  // El mecánico encuentra algo y lo propone con foto.
  await page.getByRole('button', { name: 'Cotizar repuesto o mano de obra' }).click();
  await page.getByLabel('Qué se necesita').fill('Kit de arrastre');
  await page.getByLabel('Marca', { exact: true }).fill('Cadenex');
  await page.getByLabel('Precio por unidad (pesos)').fill('180000');
  await page.getByLabel('Cada cuántos km').last().fill('4000');
  await page.getByLabel('Por qué hace falta').fill('La cadena está estirada y el piñón gastado.');
  // Next 16 deja montada (oculta) la pantalla de recepción: se apunta al campo de esta propuesta.
  await page
    .locator('input[type=file][multiple]')
    .setInputFiles({ name: 'cadena.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Enviar al cliente' }).click();
  await expect(page.getByText('Esperando al cliente')).toBeVisible();
  await expect(page.getByText('Esperando aprobación').first()).toBeVisible();

  // El cliente aprueba desde su celular.
  const celular = await browser.newContext({
    viewport: { width: 412, height: 915 },
    hasTouch: true,
  });
  const cliente = await celular.newPage();
  await cliente.goto('/ingresar');
  await cliente.getByLabel('Tu correo').fill(emailCliente);
  await cliente.getByRole('button', { name: 'Enviarme el enlace para entrar' }).click();
  await expect(cliente.getByLabel('Código')).toBeVisible();
  await cliente.getByLabel('Código').fill(await codigoDeAcceso(emailCliente));
  await cliente.getByRole('button', { name: 'Entrar' }).click();
  await cliente.getByRole('link', { name: /Ver avance/ }).click();
  await expect(
    cliente.getByRole('heading', { name: 'El mecánico necesita tu aprobación' }),
  ).toBeVisible();
  await expect(cliente.getByRole('img', { name: /Foto 1 de Kit de arrastre/ })).toBeVisible();
  await cliente.getByRole('button', { name: /Aprobar/ }).click();
  await expect(cliente.getByText('Aprobado')).toBeVisible();

  // El kit no está en inventario: la orden espera el repuesto y luego sigue.
  await page.reload();
  await expect(page.getByText('Aprobado')).toBeVisible();
  await avanzar('Empezar reparación');
  await avanzar('Pasar a control de calidad');
  await avanzar('Marcar lista para entrega');

  // El cliente ve cómo pagar y sube el comprobante de la transferencia.
  await cliente.reload();
  await expect(cliente.getByText('Total a pagar')).toBeVisible();
  await cliente
    .locator('input[accept="image/*,application/pdf"]')
    .setInputFiles({ name: 'pago.png', mimeType: 'image/png', buffer: PNG });
  await cliente.getByRole('button', { name: 'Enviar comprobante', exact: true }).click();
  await expect(
    cliente.getByText('Comprobante enviado correctamente.', { exact: true }),
  ).toBeVisible();

  // Recepción confirma el pago y entrega con la firma del cliente.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Ver comprobante del cliente' })).toBeVisible();
  await page.getByRole('button', { name: /Registrar pago de/ }).click();
  await expect(page.getByRole('heading', { name: 'Entregar el vehículo' })).toBeVisible();
  const lienzoSalida = page.getByLabel('Firma del cliente').last();
  await lienzoSalida.scrollIntoViewIfNeeded();
  const salida = (await lienzoSalida.boundingBox())!;
  await page.mouse.move(salida.x + 30, salida.y + 60);
  await page.mouse.down();
  for (let i = 1; i <= 15; i++)
    await page.mouse.move(salida.x + 30 + i * 15, salida.y + 60 + (i % 2) * 15);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Entregar vehículo' }).click();
  await expect(page.getByText('Entregada', { exact: true }).first()).toBeVisible();
  // El taller puede imprimir el recibo de la tirilla desde la orden.
  await expect(page.getByRole('button', { name: 'Imprimir recibo' })).toBeVisible();
  await expect(page.getByText('Este recibo no es factura electrónica.')).toBeVisible();

  await cliente.reload();
  await expect(cliente.getByRole('heading', { name: 'Entregamos tu vehículo' })).toBeVisible();
  await expect(cliente.getByText('Este recibo no es factura electrónica.')).toBeVisible();
  await cliente.goto('/mi-moto/perfil');
  const instalados = cliente.locator('section').filter({
    has: cliente.getByRole('heading', { name: 'Repuestos instalados', exact: true }),
  });
  const propia = instalados.getByRole('listitem').filter({ hasText: 'Bombillo delantero' });
  const externa = instalados.getByRole('listitem').filter({ hasText: 'Kit de arrastre' });
  await expect(propia).toContainText('Lo trajo el cliente');
  await expect(propia).toContainText('cubre únicamente la instalación');
  await expect(propia).not.toContainText('Próximo cambio');
  await expect(externa).toContainText('Comprado por fuera');
  await expect(externa).toContainText('16.350 km');
  await celular.close();

  // Entregada, la orden sale del tablero del taller.
  await page.getByRole('link', { name: 'Órdenes' }).click();
  await expect(page.getByRole('heading', { name: 'Órdenes en el taller' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: new RegExp(`Placa ${placa.slice(0, 3)}`) }),
  ).toHaveCount(0);

  // La orden de una KMAX no tiene ficha: el enlace lleva a buscar la de otro modelo.
  await page.goBack();
  await page.getByRole('link', { name: 'Buscar otra' }).click();
  await page.getByLabel('Modelo').fill('ns 200 fi');
  await page.getByRole('button', { name: /Centella NS 200 FI/ }).click();
  await expect(page.getByRole('heading', { name: 'Rodar Centella NS 200 FI' })).toBeVisible();
  await expect(page.getByText('Torques de apriete')).toBeVisible();
  const kit = page.getByRole('region', { name: 'Kit de arrastre' });
  await expect(kit.getByText('Cadena 520 x 108 · piñón 14 · corona 40')).toBeVisible();
  await expect(kit.getByText('Más velocidad: piñón de 15')).toBeVisible();
});

test('el taller registra una compra, prepara el pedido sugerido y marca la factura pagada', async ({
  page,
}) => {
  const token = await tokenAdmin();
  const codigo = sufijo();
  const nombre = `Filtro compras ${codigo}`;
  const proveedor = `Proveedor compras ${codigo}`;
  const factura = `FC-${codigo}`.toUpperCase();
  await llamar(token, 'POST', '/inventario/repuestos', {
    sku: `FC-${codigo}`,
    nombre,
    precioVenta: 5000,
    stockMinimo: 5,
  });
  await llamar(token, 'POST', '/inventario/proveedores', { nombre: proveedor });

  await entrarComoAdmin(page);
  await page.goto('/taller/inventario');
  await page.getByRole('link', { name: 'Compras y cuentas por pagar' }).click();
  await page.getByRole('button', { name: 'Nueva factura' }).click();
  await page
    .getByRole('combobox', { name: 'Proveedor', exact: true })
    .selectOption({ label: proveedor });
  await page.getByLabel('Número de factura').fill(factura);
  await page.getByLabel('Fecha de factura').fill('2026-12-17');
  await page.getByLabel('Fecha de vencimiento').fill('2030-01-18');
  await page
    .getByRole('combobox', { name: 'Repuesto 1', exact: true })
    .selectOption({ label: `${nombre} · FC-${codigo}` });
  await page.getByLabel('Cantidad 1').fill('2');
  await page.getByLabel('Costo unitario 1').fill('2000');
  await page.getByRole('button', { name: 'Guardar factura' }).click();
  await expect(page.getByRole('heading', { name: `Factura ${factura}` })).toBeVisible();
  await page.getByRole('button', { name: 'Pedido sugerido' }).click();
  await expect(page.getByRole('heading', { name: proveedor })).toBeVisible();
  await expect(page.getByLabel(`Cantidad a pedir de ${nombre}`)).toHaveValue('3');
  await page.getByRole('button', { name: 'Facturas y cuentas por pagar' }).click();
  await page.getByRole('button', { name: 'Marcar como pagada' }).click();
  await expect(page.getByText('La factura quedó pagada.', { exact: true })).toBeVisible();
});

test('el taller previsualiza, guarda y restaura la plantilla de SOAT', async ({ page }) => {
  await entrarComoAdmin(page);
  await page.goto('/taller/configuracion');
  await page.getByRole('link', { name: /Plantillas de correo/ }).click();
  await expect(page.getByRole('heading', { name: 'Plantillas de correo' })).toBeVisible();
  const asunto = page.getByRole('textbox', { name: 'Asunto' });
  const mensaje = page.getByRole('textbox', { name: 'Mensaje' });
  await expect(asunto).toHaveValue('Tu SOAT vence pronto');
  await expect(mensaje).toHaveValue(/aseguradora que prefieras/);
  await asunto.fill('SOAT de {{placa}}');
  await mensaje.fill('Hola {{nombreCliente}}, renueva antes del {{fechaVencimiento}}.');
  await page.getByRole('button', { name: 'Ver vista previa' }).click();
  const correo = page.frameLocator('iframe[title="Correo con la marca del taller"]');
  await expect(correo.getByRole('heading', { name: 'SOAT de ABC12D' })).toBeVisible();
  await expect(correo.getByText('Hola Ana, renueva antes del 31 de marzo.')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Plantilla guardada.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(asunto).toHaveValue('SOAT de {{placa}}');
  await page.getByRole('button', { name: 'Restaurar texto predeterminado' }).click();
  await expect(asunto).toHaveValue('Tu SOAT vence pronto');
});

test('sin sesión, el panel del taller lleva a entrar', async ({ page }) => {
  await page.goto('/taller/recepcion');
  await expect(page).toHaveURL(/\/entrar$/);
});

test('sin red, el cambio de estado queda guardado y se envía solo al volver', async ({
  page,
  context,
}) => {
  const { motoId } = await clienteConMoto(placaUnica());
  const datos = new FormData();
  datos.append(
    'datos',
    JSON.stringify({
      motoId,
      fallaReportada: 'Suena el freno delantero',
      kmIngreso: 12000,
      gasolina: 50,
      checklist: [{ item: 'Llantas', estado: 'BIEN' }],
    }),
  );
  datos.append('firma', new Blob([PNG], { type: 'image/png' }), 'firma.png');
  const recepcion = await fetch(`${API}/ordenes/recepcion`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await tokenAdmin()}` },
    body: datos,
  });
  expect(recepcion.status).toBe(201);
  const { id } = (await recepcion.json()) as { id: string };

  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);
  await page.goto(`/taller/ordenes/${id}`);
  const diagnosticar = page.getByRole('button', { name: 'Empezar diagnóstico' });
  await expect(diagnosticar).toBeVisible();

  await context.setOffline(true);
  await diagnosticar.click();
  const pendientes = page.getByRole('region', { name: 'Cambios sin enviar' });
  await expect(pendientes).toContainText('Sin conexión. 1 cambio sin enviar.');
  await expect(page.getByText('Cambio de estado guardado sin conexión')).toBeVisible();
  await expect(diagnosticar).toBeHidden();

  await context.setOffline(false);
  await expect(pendientes).toBeHidden({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Empezar reparación' })).toBeVisible();
});

test('con la sesión del taller abierta, la parte del cliente explica cómo salir', async ({
  page,
}) => {
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);

  await page.goto('/mi-moto');
  await expect(page.getByText(/cuenta del taller/)).toBeVisible();
  await page.getByRole('button', { name: 'Salir y entrar como cliente' }).click();
  await expect(page).toHaveURL(/\/ingresar$/);
});

test('el dueño ve y aprueba un repuesto desde el enlace de la moto, sin cuenta', async ({
  page,
}) => {
  const admin = await tokenAdmin();
  const { motoId } = await clienteConMoto(placaUnica());
  const recibir = new FormData();
  recibir.append(
    'datos',
    JSON.stringify({
      motoId,
      fallaReportada: 'Frena mal',
      kmIngreso: 12000,
      gasolina: 50,
      checklist: [{ item: 'Llantas', estado: 'BIEN' }],
    }),
  );
  recibir.append('firma', new Blob([PNG], { type: 'image/png' }), 'firma.png');
  const recepcion = await fetch(`${API}/ordenes/recepcion`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${admin}` },
    body: recibir,
  });
  expect(recepcion.status).toBe(201);
  const { id } = (await recepcion.json()) as { id: string };
  const { version } = (await llamar(admin, 'GET', `/ordenes/${id}`)) as { version: number };
  await llamar(admin, 'POST', `/ordenes/${id}/transiciones`, { accion: 'DIAGNOSTICAR', version });
  const proponer = new FormData();
  proponer.append(
    'datos',
    JSON.stringify({
      descripcion: 'Pastillas de freno delanteras',
      cantidad: 1,
      precioUnitario: 45000,
      motivo: 'Están gastadas',
    }),
  );
  proponer.append('foto_0', new Blob([PNG], { type: 'image/png' }), 'pastillas.png');
  const propuesta = await fetch(`${API}/ordenes/${id}/propuestas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${admin}` },
    body: proponer,
  });
  expect(propuesta.status).toBe(201);
  const { token } = (await llamar(admin, 'POST', `/motos/${motoId}/enlace`)) as { token: string };

  await page.goto(`/m/${token}`);
  await expect(page.getByText('El mecánico necesita tu aprobación')).toBeVisible();
  await expect(page.getByText('Pastillas de freno delanteras')).toBeVisible();
  await expect(page.getByAltText('Foto 1 de Pastillas de freno delanteras')).toBeVisible();
  await page.getByRole('button', { name: /Aprobar/ }).click();

  await expect(page.getByText('Aprobado', { exact: true })).toBeVisible();
  await expect(page.getByText('Trabajos y repuestos')).toBeVisible();
});

test('recepción pasa una moto registrada a nombre de otro a su dueño real', async ({ page }) => {
  const placa = placaUnica();
  await clienteConMoto(placa);
  const duenoReal = `Dueño real ${sufijo()}`;
  const creado = await fetch(`${API}/clientes`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await tokenAdmin()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      nombre: duenoReal,
      telefono: `3${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`,
      aceptaTratamientoDatos: true,
    }),
  });
  expect(creado.status).toBe(201);

  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);
  await page.goto('/taller/clientes');
  const buscador = page.getByLabel('Buscar por nombre, placa o celular');
  await buscador.fill(placa);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByRole('button', { name: new RegExp(`Cliente de mostrador ${placa}`) }).click();

  await page.getByRole('button', { name: 'Cambiar dueño' }).click();
  await page.getByLabel('Buscar al dueño real por nombre o celular').fill(duenoReal);
  await page.getByRole('button', { name: 'Buscar', exact: true }).last().click();
  await page.getByRole('radio', { name: new RegExp(duenoReal) }).check();
  await page.getByRole('button', { name: 'Pasar el vehículo' }).click();

  await buscador.fill(placa);
  await page.getByRole('button', { name: 'Buscar', exact: true }).first().click();
  await expect(
    page.getByRole('button', { name: new RegExp(`${duenoReal} ${placa}`) }),
  ).toBeVisible();
});

async function entrarComoAdmin(page: Page): Promise<void> {
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);
}

/** Pulsa la acción de avance y espera a que el estado cambie (el botón desaparece). */
async function avanzarOrden(page: Page, accion: string): Promise<void> {
  await page.getByRole('button', { name: accion }).click();
  await expect(page.getByRole('button', { name: accion })).toBeHidden();
}

async function enlaceDeMoto(motoId: string): Promise<string> {
  const { token } = (await llamar(await tokenAdmin(), 'POST', `/motos/${motoId}/enlace`)) as {
    token: string;
  };
  return token;
}

test('anticipo en recepción, repuesto con pago anticipado y cierre que cobra solo el saldo', async ({
  page,
  browser,
}) => {
  const { paquete, paqueteId } = await prepararTaller();
  const { motoId } = await clienteConMoto(placaUnica());
  await llamar(await tokenAdmin(), 'POST', '/reservas', {
    motoId,
    paqueteId,
    inicio: cupoActual(),
  });

  // Recepción: el cliente deja 20.000 en efectivo de anticipo.
  await entrarComoAdmin(page);
  await page.getByRole('link', { name: 'Recepción' }).click();
  await page.getByRole('button', { name: new RegExp(`${paquete}`) }).click();
  await page.getByLabel('Kilometraje').fill('12350');
  await page.getByRole('button', { name: '3/4' }).click();
  await page
    .getByRole('group', { name: 'Cómo va a pagar' })
    .getByRole('button', { name: 'Transferencia (Bre-B)' })
    .click();
  await page.getByLabel('Anticipo (opcional)').fill('20000');
  await page
    .getByRole('group', { name: 'Medio del anticipo' })
    .getByRole('button', { name: 'Efectivo' })
    .click();
  const lienzo = page.getByLabel('Firma del cliente');
  await lienzo.scrollIntoViewIfNeeded();
  const caja = (await lienzo.boundingBox())!;
  await page.mouse.move(caja.x + 30, caja.y + 80);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++)
    await page.mouse.move(caja.x + 30 + i * 15, caja.y + 80 + (i % 2) * 20);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Recibir el vehículo' }).click();
  await expect(page).toHaveURL(/\/taller\/ordenes\//, { timeout: 20_000 });
  const titulo = await page.getByRole('heading', { name: /^Orden \d+$/ }).innerText();
  const numeroOrden = titulo.replace('Orden ', '');

  // El mecánico cotiza un repuesto de 180.000 y pide que se pague antes de pedirlo.
  await avanzarOrden(page, 'Empezar diagnóstico');
  await page.getByRole('button', { name: 'Cotizar repuesto o mano de obra' }).click();
  await page.getByLabel('Qué se necesita').fill('Kit de arrastre');
  await page.getByLabel('Marca', { exact: true }).fill('Cadenex');
  await page.getByLabel('Precio por unidad (pesos)').fill('180000');
  await page.getByLabel('Por qué hace falta').fill('La cadena está estirada y el piñón gastado.');
  await page.getByLabel('Pedir pago anticipado').check();
  await page
    .locator('input[type=file][multiple]')
    .setInputFiles({ name: 'cadena.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Enviar al cliente' }).click();
  await expect(
    page.getByText('Pide pago anticipado: se aprueba cuando el cliente pague.'),
  ).toBeVisible();

  // El dueño aprueba desde el enlace de su moto, paga y sube el comprobante.
  const celular = await browser.newContext({
    viewport: { width: 412, height: 915 },
    hasTouch: true,
  });
  const dueno = await celular.newPage();
  const enlace = `/m/${await enlaceDeMoto(motoId)}`;
  await dueno.goto(enlace);
  await expect(dueno.getByText('Para pedir este repuesto debes pagarlo antes.')).toBeVisible();
  await dueno.getByRole('button', { name: /Aprobar/ }).click();
  await expect(dueno.getByRole('region', { name: 'Pago con Bre-B' })).toContainText('180.000');
  await dueno
    .locator('input[accept="image/*,application/pdf"]')
    .setInputFiles({ name: 'anticipo.png', mimeType: 'image/png', buffer: PNG });
  await dueno.getByRole('button', { name: 'Enviar comprobante', exact: true }).click();
  await expect(
    dueno.getByText('Comprobante enviado correctamente.', { exact: true }),
  ).toBeVisible();

  // Mostrador no puede confirmar sin abrir el comprobante.
  await page.reload();
  await expect(page.getByText(/El cliente subió el comprobante del anticipo/)).toBeVisible();
  const confirmar = page.getByRole('button', { name: 'Confirmar pago' });
  await expect(confirmar).toBeDisabled();
  const [comprobante] = await Promise.all([
    page.context().waitForEvent('page'),
    page.getByRole('button', { name: 'Ver comprobante' }).click(),
  ]);
  await comprobante.close();
  await expect(confirmar).toBeEnabled();
  await confirmar.click();
  await expect(page.getByText(/^Aprobado por/)).toBeVisible();

  await avanzarOrden(page, 'Empezar reparación');
  await avanzarOrden(page, 'Pasar a control de calidad');
  await avanzarOrden(page, 'Marcar lista para entrega');

  // El QR de cierre cobra el saldo (230.000 de total menos 200.000 pagados), no el total.
  await dueno.reload();
  const qr = dueno.getByRole('region', { name: 'Pago con Bre-B' });
  await expect(qr).toContainText('30.000');
  await expect(qr).not.toContainText('230.000');
  await expect(qr).not.toContainText('180.000');
  await celular.close();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Cobrar' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Registrar pago de .*30\.000/ })).toBeVisible();
  await page
    .getByRole('group', { name: 'Medio de pago' })
    .getByRole('button', { name: 'Tarjeta' })
    .click();
  await page.getByRole('button', { name: /Registrar pago de/ }).click();
  await expect(page.getByRole('heading', { name: 'Entregar el vehículo' })).toBeVisible();
  await expect(page.getByText(/Pagada con Tarjeta: .*30\.000/)).toBeVisible();

  // La caja del informe muestra los tres pagos de la orden, cada uno con su medio.
  await page.goto('/taller/ingresos');
  const filas = page
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: numeroOrden, exact: true }) });
  await expect(filas).toHaveCount(3);
  await expect(filas.filter({ hasText: 'Anticipo en recepción' })).toContainText('Efectivo');
  await expect(filas.filter({ hasText: 'Anticipo en recepción' })).toContainText('20.000');
  await expect(filas.filter({ hasText: 'Anticipo de repuesto: Kit de arrastre' })).toContainText(
    'Transferencia (Bre-B)',
  );
  await expect(filas.filter({ hasText: 'Anticipo de repuesto: Kit de arrastre' })).toContainText(
    '180.000',
  );
  await expect(filas.filter({ hasText: 'Pago final' })).toContainText('Tarjeta');
  await expect(filas.filter({ hasText: 'Pago final' })).toContainText('30.000');
});

test('si los anticipos cubren la orden, el cierre la marca pagada sin cobrar', async ({
  page,
  browser,
}) => {
  const { paqueteId } = await prepararTaller();
  const admin = await tokenAdmin();
  const { motoId } = await clienteConMoto(placaUnica());
  const recibir = new FormData();
  recibir.append(
    'datos',
    JSON.stringify({
      motoId,
      paqueteId,
      kmIngreso: 12000,
      gasolina: 50,
      checklist: [{ item: 'Llantas', estado: 'BIEN' }],
      anticipo: { valor: 50000, metodo: 'EFECTIVO' },
    }),
  );
  recibir.append('firma', new Blob([PNG], { type: 'image/png' }), 'firma.png');
  const recepcion = await fetch(`${API}/ordenes/recepcion`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${admin}` },
    body: recibir,
  });
  expect(recepcion.status).toBe(201);
  const { id } = (await recepcion.json()) as { id: string };

  await entrarComoAdmin(page);
  await page.goto(`/taller/ordenes/${id}`);
  await avanzarOrden(page, 'Empezar diagnóstico');
  await avanzarOrden(page, 'Empezar reparación');
  await avanzarOrden(page, 'Pasar a control de calidad');
  await avanzarOrden(page, 'Marcar lista para entrega');

  await expect(
    page.getByText('Los anticipos cubren la orden: no hay saldo que cobrar.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Registrar pago de/ })).toHaveCount(0);

  const celular = await browser.newContext({ viewport: { width: 412, height: 915 } });
  const dueno = await celular.newPage();
  await dueno.goto(`/m/${await enlaceDeMoto(motoId)}`);
  await expect(
    dueno.getByText('Los anticipos cubren la orden: no tienes saldo por pagar.'),
  ).toBeVisible();
  await celular.close();

  await page.getByRole('button', { name: 'Marcar pagada' }).click();
  await expect(page.getByRole('heading', { name: 'Entregar el vehículo' })).toBeVisible();
  await expect(page.getByText(/Pagada con anticipos: .*50\.000/)).toBeVisible();
});

test('el admin archiva, restaura y elimina la ficha de un cliente de prueba', async ({ page }) => {
  const nombre = `Cliente de archivo ${sufijo()}`;
  await llamar(await tokenAdmin(), 'POST', '/clientes', {
    nombre,
    telefono: `3${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`,
    aceptaTratamientoDatos: true,
  });
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/taller$/);
  await page.goto('/taller/clientes');
  const buscar = page.getByRole('textbox', { name: 'Buscar por nombre, placa o celular' });
  await buscar.fill(nombre);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();

  const cliente = page.getByRole('button', { name: new RegExp(nombre) });
  const filtro = page.getByRole('checkbox', { name: 'Ver los que quitaste de la lista' });
  await cliente.click();
  await page.getByRole('button', { name: 'Quitar de la lista' }).click();
  await expect(cliente).toBeHidden();
  await filtro.check();
  await cliente.click();
  await page.getByRole('button', { name: 'Volver a mostrarlo' }).click();
  await expect(cliente).toBeHidden();

  await filtro.uncheck();
  await cliente.click();
  await page.getByRole('button', { name: 'Eliminar cliente', exact: true }).click();
  await expect(cliente).toBeVisible();
  await page.getByRole('button', { name: 'Sí, eliminar' }).click();
  await expect(cliente).toBeHidden();
  await expect(page.getByRole('heading', { name: nombre, exact: true })).toBeHidden();
});
