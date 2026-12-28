import { expect, test } from '@playwright/test';

const usuario = '00000000-0000-4000-8000-000000000001';

test('perfil: instala después de Ahora no y muestra pasos sin prompt', async ({ page }) => {
  await page.route('**/api/**', async (ruta) => {
    const url = new URL(ruta.request().url());
    const cuerpo = url.pathname.endsWith('/auth/refresh')
      ? { accessToken: 'sesion-de-prueba', usuario: { id: usuario, rol: 'CLIENTE' } }
      : url.pathname.endsWith('/clientes/yo/historial')
        ? { ordenes: [], repuestosInstalados: [], garantiasVigentes: [] }
        : url.pathname.endsWith('/clientes/yo')
          ? {
              id: usuario,
              email: 'cliente@example.com',
              nombre: 'Cliente Prueba',
              telefono: null,
              documento: null,
              avisos: { push: false, correo: true, whatsapp: false },
              borradoSolicitadoEn: null,
            }
          : null;
    await ruta.fulfill({ status: cuerpo ? 200 : 404, json: cuerpo });
  });
  await page.goto('/mi-moto/perfil');
  await page
    .locator('html')
    .evaluate((html) =>
      html.ownerDocument.defaultView!.localStorage.setItem(
        'taller-inicial.instalar.ahora-no',
        String(Date.now()),
      ),
    );
  const instalar = page.getByRole('button', { name: 'Instalar aplicación', exact: true });
  await expect(instalar).toBeVisible();
  await instalar.click();
  await expect(page.getByRole('complementary', { name: 'Instalar la aplicación' })).toContainText(
    'Abre el menú',
  );
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.locator('html').evaluate((html) => {
    const window = html.ownerDocument.defaultView!;
    const evento = new window.Event('beforeinstallprompt', { cancelable: true });
    Object.assign(evento, {
      prompt: async () => {
        html.dataset.promptInstalar = 'abierto';
      },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    });
    window.dispatchEvent(evento);
  });
  await instalar.click();
  await expect(page.locator('html')).toHaveAttribute('data-prompt-instalar', 'abierto');
  await page.locator('html').evaluate((html) => {
    const window = html.ownerDocument.defaultView!;
    window.dispatchEvent(new window.Event('appinstalled'));
  });
  await expect(instalar).toBeHidden();
});
