import { expect, test } from '@playwright/test';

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
