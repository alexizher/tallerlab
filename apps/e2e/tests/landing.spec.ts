import { expect, test } from '@playwright/test';

function urlRaiz(baseURL: string) {
  const raiz = new URL(baseURL);
  raiz.hostname = raiz.hostname.slice(raiz.hostname.indexOf('.') + 1);
  return raiz;
}

test('el dominio raíz muestra los planes y permite elegir Taller', async ({ page, baseURL }) => {
  const raiz = urlRaiz(baseURL!);
  await page.goto(raiz.origin);

  for (const [nombre, precio] of [
    ['Básico', '69.000'],
    ['Taller', '119.000'],
    ['Pro', '199.000'],
  ] as const) {
    const plan = page.getByRole('article', { name: nombre });
    await expect(plan.getByText(precio, { exact: false })).toBeVisible();
  }

  await page.getByRole('link', { name: 'Elegir plan Taller' }).click();
  await expect(page).toHaveURL(new URL('/registro?plan=TALLER', raiz).href);
});

test('la portada invita a probar y describe el producto a los buscadores', async ({
  page,
  baseURL,
}) => {
  const raiz = urlRaiz(baseURL!);
  await page.goto(raiz.origin);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);

  // Next puede tener dos copias por un instante mientras revela el contenido transmitido.
  const bloque = page.locator('script[type="application/ld+json"]');
  await expect(bloque).toHaveCount(1);
  const datos = await bloque.textContent();
  const tipos = JSON.parse(datos!)['@graph'].map((n: { '@type': string }) => n['@type']);
  expect(tipos).toEqual(['Organization', 'SoftwareApplication', 'FAQPage']);

  await page.getByRole('main').getByRole('link', { name: 'Probar 14 días gratis' }).first().click();
  await expect(page).toHaveURL(new URL('/registro?plan=TALLER', raiz).href);
});

test('los botones de la portada se leen sobre su fondo', async ({ page, baseURL }) => {
  await page.goto(urlRaiz(baseURL!).origin);
  const botones = page.getByRole('main').locator('a[href^="/registro"], a[href="#planes"]');
  await expect(botones).toHaveCount(6);
  for (const boton of await botones.all())
    await expect(boton).toHaveCSS('font-size', /^(1[6-9]|2\d)px$/);
  // El del cierre es blanco sobre azul: su texto no puede ser el blanco de los demás.
  const colores = await botones.evaluateAll((nodos) =>
    nodos.map((nodo) => nodo.ownerDocument.defaultView!.getComputedStyle(nodo).color),
  );
  expect(colores.at(-1)).not.toBe(colores[0]);
});

test('los demos cargan al tocar reproducir', async ({ page, baseURL }) => {
  const videos: string[] = [];
  page.on('request', (peticion) => {
    if (peticion.url().endsWith('.mp4')) videos.push(new URL(peticion.url()).pathname);
  });
  await page.goto(urlRaiz(baseURL!).origin, { waitUntil: 'networkidle' });
  const reproducir = page.getByRole('button', { name: /^Reproducir video:/ });
  await expect(reproducir).toHaveCount(7);
  expect(videos).toEqual([]);

  await reproducir.first().click();
  const video = page.locator('video');
  await expect(video).toHaveCount(1);
  await expect(video).toBeFocused();
  expect(new Set(videos)).toEqual(new Set(['/demos/aprobacion.mp4']));

  // Al empezar otro, el anterior se detiene.
  await reproducir.first().click();
  await expect(video).toHaveCount(2);
  await expect(video.first()).toHaveJSProperty('paused', true);
});

test('los buscadores no rastrean los enlaces privados', async ({ request, baseURL }) => {
  const robots = await (await request.get(new URL('/robots.txt', urlRaiz(baseURL!)).href)).text();
  for (const ruta of ['/m/', '/cotizacion/', '/calificar/', '/definir-clave'])
    expect(robots).toContain(`Disallow: ${ruta}`);
});

test('el subdominio conserva la portada del taller', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Tu vehículo en el taller, paso a paso' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Reservar turno' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Planes' })).toHaveCount(0);
});

test('el dominio raíz publica la URL canónica, Open Graph y el sitemap', async ({
  page,
  request,
  baseURL,
}) => {
  const raiz = urlRaiz(baseURL!);
  await page.goto(raiz.origin);
  await expect(page).toHaveTitle('Software para talleres de motos y carros | TallerLab');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://tallerlab.example',
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    'https://tallerlab.example/tallerlab-og.png',
  );

  const robots = await request.get(new URL('/robots.txt', raiz).href);
  expect(await robots.text()).toContain('Sitemap: https://tallerlab.example/sitemap.xml');
  const sitemap = await request.get(new URL('/sitemap.xml', raiz).href);
  expect(await sitemap.text()).toContain('<loc>https://tallerlab.example</loc>');
});

test('la landing se adapta a móvil y escritorio', async ({ page, baseURL }, testInfo) => {
  for (const [nombre, width, height] of [
    ['escritorio', 1440, 1000],
    ['movil', 390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(urlRaiz(baseURL!).origin);
    await expect(page.getByRole('heading', { name: 'Planes' })).toBeVisible();
    expect(await page.locator('html').evaluate((html) => html.scrollWidth)).toBeLessThanOrEqual(
      width,
    );

    const captura = testInfo.outputPath(`landing-${nombre}.png`);
    await page.screenshot({ path: captura, fullPage: true, animations: 'disabled' });
    await testInfo.attach(`Landing en ${nombre}`, { path: captura, contentType: 'image/png' });
  }
});

test('la página abierta y un error del navegador llegan al registro', async ({ page }) => {
  // Chrome no expone el cuerpo de sendBeacon: el contenido lo cubre registro.spec.ts en la web.
  const anotado = () =>
    page.waitForResponse(
      (r) => new URL(r.url()).pathname === '/api/registro' && r.status() === 204,
    );
  const pagina = anotado();
  await page.goto('/privacidad');
  await pagina;

  const error = anotado();
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error('falla de prueba');
    });
  });
  await error;
});
