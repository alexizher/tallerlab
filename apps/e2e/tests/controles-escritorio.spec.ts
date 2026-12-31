import { expect, test } from '@playwright/test';
import { ADMIN } from './apoyo.js';

for (const ruta of ['/entrar', '/ingresar']) {
  test(`controles reconocibles en escritorio: ${ruta}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(ruta);
    const campo = page.locator('input').first();
    await expect(campo).toBeVisible();
    const botones = page.locator('main button:visible');
    expect(await botones.count()).toBeGreaterThan(0);
    for (const boton of await botones.all()) {
      await expect(boton).toHaveCSS('cursor', 'pointer');
      const reconocible = await boton.evaluate((elemento) => {
        const estilo = elemento.ownerDocument.defaultView!.getComputedStyle(elemento);
        const contenedor = elemento.ownerDocument.defaultView!.getComputedStyle(
          elemento.parentElement!,
        );
        return (
          (estilo.borderStyle !== 'none' &&
            parseFloat(estilo.borderWidth) > 0 &&
            estilo.borderColor !== 'rgba(0, 0, 0, 0)') ||
          estilo.backgroundColor !== contenedor.backgroundColor ||
          (elemento.getAttribute('data-slot') !== 'button' &&
            estilo.textDecorationLine.includes('underline'))
        );
      });
      expect(reconocible).toBe(true);
      await boton.focus();
      expect(await boton.evaluate((e) => e === e.ownerDocument.activeElement)).toBe(true);
    }
    for (const enlace of await page.locator('main a[href]:visible').all()) {
      await expect(enlace).toHaveCSS('cursor', 'pointer');
    }
  });
}

test('el recorrido se abre con ¿Cómo funciona? y deja sus botones a la vista en un portátil', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();

  await page.getByRole('button', { name: '¿Cómo funciona?' }).click();
  const nota = page.getByRole('dialog', { name: /^Paso \d+ de \d+/ });
  await expect(nota).toBeVisible();
  const total = Number(/de (\d+)/.exec((await nota.getAttribute('aria-label')) ?? '')?.[1]);
  expect(total).toBeGreaterThan(5);
  for (let paso = 1; paso <= total; paso++) {
    await expect(nota).toHaveAttribute('aria-label', new RegExp(`^Paso ${paso} de`));
    await expect(nota.getByRole('button', { name: 'Saltar' })).toBeInViewport({ ratio: 1 });
    const avanzar = nota.getByRole('button', { name: paso === total ? 'Listo' : 'Siguiente' });
    await expect(avanzar).toBeInViewport({ ratio: 1 });
    await avanzar.click();
  }
  await expect(nota).toBeHidden();
});
