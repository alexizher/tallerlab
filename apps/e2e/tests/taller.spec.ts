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
import { clienteConMoto, entrarComoAdmin, ordenEnDiagnostico, PNG } from './mostrador.js';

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
  // El mecánico deja la foto de la pieza retirada; la nueva es opcional.
  await page.getByLabel('Pieza retirada de Kit de arrastre').setInputFiles({
    name: 'vieja.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await expect(page.getByAltText('Pieza retirada: Kit de arrastre')).toBeVisible();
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
  await page.getByLabel('Referencia de la transferencia (opcional)').fill('BREB-4471');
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
  await expect(cliente.getByText(/Bre-B, referencia BREB-4471/)).toBeVisible();
  await expect(cliente.getByAltText('Pieza retirada: Kit de arrastre')).toBeVisible();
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
  await expect(externa.getByAltText('Pieza retirada: Kit de arrastre')).toBeVisible();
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
  await page.getByRole('link', { name: 'Centella NS 200 FI' }).click();
  await expect(page.getByRole('heading', { name: 'Rodar Centella NS 200 FI' })).toBeVisible();
  const partes = page.getByRole('navigation', { name: 'Partes de la ficha' });
  await partes.getByRole('button', { name: 'Torques' }).click();
  await expect(page.getByRole('region', { name: 'Torques de apriete' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'A la mano' })).toBeHidden();
  const mapa = page.getByRole('region', { name: 'Torques sobre la moto' });
  await mapa.getByRole('button', { name: 'Bujía' }).click();
  await expect(mapa.getByRole('button', { name: 'Bujía' })).toHaveAttribute('aria-pressed', 'true');
  await expect(mapa.getByRole('listitem')).toContainText('Bujía');
  await partes.getByRole('button', { name: 'Kit' }).click();
  const kit = page.getByRole('region', { name: 'Kit de arrastre' });
  await expect(
    kit.getByRole('img', { name: /^Cadena 520 x 108 · piñón 14 · corona 40/ }),
  ).toBeVisible();
  await expect(kit.getByText('Más velocidad: piñón de 15')).toBeVisible();

  // En computador "A la mano" queda siempre a la vista, al lado de la parte escogida.
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(page.getByRole('region', { name: 'A la mano' })).toBeVisible();
  await expect(kit).toBeInViewport();
  await partes.getByRole('button', { name: 'Revisión' }).click();
  await expect(kit).toBeHidden();
  // Su manual dice "cada 2.500 km": señalar una sola revisión escondería el aceite.
  await expect(page.getByText('Este manual dice cada cuánto se hace cada trabajo')).toBeVisible();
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

test('un segundo código de barras encuentra el repuesto en inventario, compras y órdenes', async ({
  page,
}) => {
  const token = await tokenAdmin();
  const n = sufijo();
  const nombre = `Bujía dos códigos ${n}`;
  const otroCodigo = `EAN-${n}`;
  await llamar(token, 'POST', '/inventario/repuestos', {
    sku: `BD-${n}`,
    nombre,
    precioVenta: 14_000,
    stockMinimo: 0,
  });
  const { id } = await ordenEnDiagnostico({ marca: 'MXT', modelo: 'QTR 125', cilindraje: 125 });

  await entrarComoAdmin(page);
  await page.goto('/taller/inventario');
  await page.getByLabel('Buscar por código o nombre').fill(nombre);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByRole('button', { name: new RegExp(nombre) }).click();
  await page.getByLabel('Código nuevo').fill(otroCodigo);
  await page.getByRole('button', { name: 'Agregar código' }).click();
  await expect(page.getByRole('list', { name: 'Códigos adicionales' })).toContainText(otroCodigo);

  // Un lector USB escribe el código y Enter.
  await page.goto('/taller/inventario/compras');
  await page.getByRole('button', { name: 'Nueva factura' }).click();
  const buscador = page.getByLabel('Buscar repuesto por código o nombre');
  await buscador.fill(otroCodigo);
  await buscador.press('Enter');
  await expect(page.getByText(`${nombre} quedó en la línea 1.`)).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Repuesto 1', exact: true })).toHaveValue(/.+/);
  await buscador.fill(otroCodigo);
  await buscador.press('Enter');
  await expect(page.getByText(/ya está en la línea 1/)).toBeVisible();
  await expect(page.getByLabel('Cantidad 1')).toHaveValue('1');

  await page.goto(`/taller/ordenes/${id}`);
  await page.getByRole('button', { name: 'Cotizar repuesto o mano de obra' }).click();
  await page.getByLabel('Procedencia').selectOption('INVENTARIO');
  await page.getByLabel('Nombre o código').fill(otroCodigo);
  await page.getByLabel('Nombre o código').press('Enter');
  await expect(page.getByLabel('Qué se necesita')).toHaveValue(nombre);
  await expect(page.getByLabel('Precio por unidad (pesos)')).toHaveValue('14000');
});

test('la ficha del modelo llena la pieza que trae el cliente sin escribir', async ({ page }) => {
  const { id } = await ordenEnDiagnostico({ marca: 'MXT', modelo: 'QTR 125', cilindraje: 125 });
  await entrarComoAdmin(page);
  await page.goto(`/taller/ordenes/${id}`);
  await page.getByRole('button', { name: 'Cotizar repuesto o mano de obra' }).click();
  await page.getByLabel('Procedencia').selectOption('TRAIDO_POR_CLIENTE');
  const ficha = page.getByRole('region', { name: 'Lo que usa MXT QTR 125' });
  await ficha.getByRole('button', { name: 'Bujía CHISPAX D8-DEMO' }).click();

  await expect(page.getByLabel('Qué se necesita')).toHaveValue('Bujía CHISPAX D8-DEMO');
  await expect(page.getByLabel('Marca', { exact: true })).toHaveValue('CHISPAX');
  await expect(page.getByLabel('Cada cuántos km').last()).toHaveValue('12500');
  await expect(page.getByLabel('Precio por unidad (pesos)')).toHaveValue('0');
  await expect(page.getByLabel('Procedencia')).toHaveValue('TRAIDO_POR_CLIENTE');

  // Borrar el nombre borra lo que se llenó con él y vuelve a ofrecer la ficha.
  await page.getByLabel('Qué se necesita').fill('');
  await expect(page.getByLabel('Marca', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Cada cuántos km').last()).toHaveValue('');
  await expect(ficha).toBeVisible();

  await page.getByRole('button', { name: 'Mano de obra', exact: true }).click();
  await page.getByRole('button', { name: 'Cambiar aceite de motor' }).click();
  await expect(page.getByLabel('Qué trabajo')).toHaveValue('Cambiar aceite de motor');
});

test('el inventario se recorre por páginas y conserva la búsqueda', async ({ page }) => {
  const token = await tokenAdmin();
  const lote = `Lote ${sufijo()}`;
  const TOTAL = 23;
  for (let i = 1; i <= TOTAL; i++) {
    const numero = String(i).padStart(2, '0');
    await llamar(token, 'POST', '/inventario/repuestos', {
      sku: `${lote}-${numero}`,
      nombre: `${lote} pieza ${numero}`,
      precioVenta: 1000,
      stockMinimo: 0,
    });
  }
  await entrarComoAdmin(page);
  await page.goto('/taller/inventario');
  await page.getByLabel('Buscar por código o nombre').fill(lote);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();

  const paginas = page.getByRole('navigation', { name: 'Páginas de inventario' });
  await expect(paginas).toContainText(`Página 1 de 2 · ${TOTAL} en total`);
  await expect(page.getByRole('button', { name: `${lote} pieza 21` })).toBeHidden();
  await paginas.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('button', { name: `${lote} pieza 23` })).toBeVisible();
  await expect(page.getByRole('button', { name: `${lote} pieza 01` })).toBeHidden();
  await expect(paginas.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
});

test('entregadas busca al tocar Filtrar', async ({ page }) => {
  await entrarComoAdmin(page);
  const placa = page.getByRole('textbox', { name: 'Placa', exact: true });
  const pedidos: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/ordenes/entregadas?')) pedidos.push(r.url());
  });
  await page.goto('/taller/entregadas');
  await expect.poll(() => pedidos.length).toBeGreaterThan(0);
  const alAbrir = pedidos.length;
  await placa.fill('zzz99z');
  expect(pedidos).toHaveLength(alAbrir);
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page.getByText('No hay vehículos entregados con ese filtro.')).toBeVisible();
  expect(pedidos.at(-1)).toContain('placa=ZZZ99Z');
  await page.getByRole('button', { name: 'Limpiar' }).click();
  await expect(placa).toHaveValue('');
  await expect.poll(() => pedidos.at(-1)).not.toContain('placa=');
});

test('el tablero marca la orden demorada y mostrador ve la entrega sugerida', async ({ page }) => {
  const { id } = await ordenEnDiagnostico();
  // Los promedios salen de días de trabajo: aquí se responde como si ya existieran.
  await page.route('**/api/tiempos/demoradas', (ruta) =>
    ruta.fulfill({
      json: [{ ordenId: id, etapa: 'EN_DIAGNOSTICO', horas: 50, promedioHoras: 3.5 }],
    }),
  );
  await page.route(`**/api/tiempos/ordenes/${id}/entrega`, (ruta) =>
    ruta.fulfill({ json: { fecha: '2027-01-15', ordenes: 8 } }),
  );
  await entrarComoAdmin(page);
  await page.goto('/taller');
  const tarjeta = page.locator(`a[href="/taller/ordenes/${id}"]`);
  await expect(tarjeta).toContainText('Demorada: lleva 2 días 2 h aquí, lo normal es 3 h 30 min');
  await expect(page.getByText('Demorada:')).toHaveCount(1);

  await tarjeta.click();
  const sugerida = page.getByText('Entrega sugerida:');
  await expect(sugerida).toContainText('15 de enero');
  await expect(sugerida).toContainText('Según lo que tardaron 8 órdenes');
});

test('al escribir un repuesto sugiere el del inventario y llena precio y vida', async ({
  page,
}) => {
  const token = await tokenAdmin();
  const codigo = sufijo();
  const nombre = `Bujía iridio ${codigo}`;
  const { id: repuestoId } = (await llamar(token, 'POST', '/inventario/repuestos', {
    sku: `BJ-${codigo}`,
    nombre,
    precioVenta: 32000,
    stockMinimo: 1,
    vidaKm: 9000,
  })) as { id: string };
  expect(repuestoId).toBeTruthy();
  const { id: ordenId } = await ordenEnDiagnostico();

  await entrarComoAdmin(page);
  await page.goto(`/taller/ordenes/${ordenId}`);
  await page.getByRole('button', { name: 'Cotizar repuesto o mano de obra' }).click();
  await page.getByLabel('Qué se necesita').fill(`iridio ${codigo}`);
  await page
    .getByRole('region', { name: 'Piezas parecidas' })
    .getByRole('button', { name: new RegExp(nombre) })
    .click();

  await expect(page.getByLabel('Qué se necesita')).toHaveValue(nombre);
  await expect(page.getByLabel('Procedencia')).toHaveValue('INVENTARIO');
  await expect(page.getByLabel('Precio por unidad (pesos)')).toHaveValue('32000');
  await expect(page.getByLabel('Cada cuántos km').last()).toHaveValue('9000');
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
  const { token } = await ordenConPropuesta({
    descripcion: 'Pastillas de freno delanteras',
    precioUnitario: 45000,
  });

  await page.goto(`/m/${token}`);
  await expect(page.getByText('El mecánico necesita tu aprobación')).toBeVisible();
  await expect(page.getByText('Pastillas de freno delanteras')).toBeVisible();
  await expect(page.getByAltText('Foto 1 de Pastillas de freno delanteras')).toBeVisible();
  await page.getByRole('button', { name: /Aprobar/ }).click();

  await expect(page.getByText('Aprobado', { exact: true })).toBeVisible();
  await expect(page.getByText('Trabajos y repuestos')).toBeVisible();
});

test('el dueño confirma que trae la pieza y mostrador la recibe', async ({ page, browser }) => {
  const { id, token } = await ordenConPropuesta({
    descripcion: 'Espejo izquierdo',
    procedencia: 'TRAIDO_POR_CLIENTE',
    marca: 'Genérico',
    precioUnitario: 0,
  });
  const dueno = await (await browser.newContext()).newPage();
  await dueno.goto(`/m/${token}`);
  await expect(dueno.getByText('Lo trae el cliente')).toBeVisible();
  await dueno.getByRole('button', { name: 'Confirmo que lo traigo' }).click();
  await expect(dueno.getByText('Confirmado. Entrega la pieza en el taller.')).toBeVisible();

  await entrarComoAdmin(page);
  await page.goto(`/taller/ordenes/${id}`);
  await expect(page.getByText('Esperando repuesto').first()).toBeVisible();
  await page.getByRole('button', { name: 'El cliente entregó la pieza' }).click();

  await expect(page.getByText(/^El cliente entregó la pieza el/)).toBeVisible();
  await expect(page.getByText('En reparación', { exact: true }).first()).toBeVisible();
  await dueno.reload();
  await expect(dueno.getByText('Aprobado', { exact: true })).toBeVisible();
  await dueno.context().close();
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

/** Una orden sin paquete, ya en diagnóstico. */
/** Una orden en diagnóstico con una propuesta sin decidir, y el enlace del dueño. */
async function ordenConPropuesta(pieza: object): Promise<{ id: string; token: string }> {
  const admin = await tokenAdmin();
  const { id, motoId } = await ordenEnDiagnostico();
  const proponer = new FormData();
  proponer.append('datos', JSON.stringify({ cantidad: 1, motivo: 'Están gastadas', ...pieza }));
  proponer.append('foto_0', new Blob([PNG], { type: 'image/png' }), 'pastillas.png');
  const propuesta = await fetch(`${API}/ordenes/${id}/propuestas`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${admin}` },
    body: proponer,
  });
  expect(propuesta.status).toBe(201);
  const { token } = (await llamar(admin, 'POST', `/motos/${motoId}/enlace`)) as { token: string };
  return { id, token };
}
