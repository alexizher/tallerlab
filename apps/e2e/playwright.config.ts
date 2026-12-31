import { defineConfig, devices } from '@playwright/test';
import { URL_BASE } from './tests/apoyo.js';

/**
 * La geolocalización y `crypto.randomUUID` solo existen en HTTPS o localhost, y en la red de
 * compose los talleres están en http://<taller>.web. Esta excepción necesita el Chromium completo:
 * la versión reducida que Playwright usa sin ventana la ignora.
 */
const comoOrigenSeguro = {
  channel: 'chromium',
  launchOptions: {
    args: [
      '--unsafely-treat-insecure-origin-as-secure=' +
        ['taller-demo', 'segundo', 'registrado', 'vencido']
          .map((slug) => `http://${slug}.web:3001`)
          .join(','),
    ],
  },
};

/**
 * Pruebas de punta a punta contra el entorno de contenedores
 * (infra/compose.dev.yml). Cada taller vive en su subdominio: `taller-demo.localhost` en
 * local y `taller-demo.web` dentro de la red de compose (alias de red del servicio web).
 */
export default defineConfig({
  globalSetup: './preparar-entorno.ts',
  testDir: 'tests',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['junit', { outputFile: 'resultados/junit.xml' }]] : 'list',
  outputDir: 'resultados/evidencias',
  use: {
    baseURL: URL_BASE,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
  },
  projects: [
    { name: 'celular', use: { ...devices['Pixel 7'] }, testMatch: /(^|\/)cliente\.spec\.ts/ },
    {
      name: 'tablet',
      use: { viewport: { width: 800, height: 1280 }, hasTouch: true },
      testMatch: /(^|\/)taller\.spec\.ts/,
    },
    { name: 'multi-taller', testMatch: /(multi-taller|landing)\.spec\.ts/ },
    { name: 'acceso-correo', testMatch: /acceso-correo\.spec\.ts/ },
    { name: 'ingreso-taller', testMatch: /ingreso-taller\.spec\.ts/ },
    { name: 'comprobante', testMatch: /comprobante-previa\.spec\.ts/ },
    { name: 'calificar', testMatch: /calificar\.spec\.ts/, use: { ...devices['Pixel 7'] } },
    { name: 'instalacion', testMatch: /instalar-perfil\.spec\.ts/ },
    { name: 'escritorio', testMatch: /controles-escritorio\.spec\.ts/ },
    { name: 'panel-plataforma', testMatch: /(panel-plataforma|historial-panel)\.spec\.ts/ },
    { name: 'campana', testMatch: /campana-pendientes\.spec\.ts/ },
    { name: 'sesion', testMatch: /sesion-(estable|plataforma)\.spec\.ts/ },
    { name: 'reservar-telegram', testMatch: /reservar-telegram\.spec\.ts/ },
    { name: 'caja', testMatch: /caja\.spec\.ts/ },
    { name: 'cotizaciones', testMatch: /cotizaciones\.spec\.ts/ },
    { name: 'telegram', testMatch: /(^|\/)telegram\.spec\.ts/ },
    { name: 'autocompletar', testMatch: /autocompletar\.spec\.ts/ },
    { name: 'carros', testMatch: /carros\.spec\.ts/ },
    { name: 'registro', testMatch: /registro\.spec\.ts/ },
    { name: 'primer-ingreso', testMatch: /primer-ingreso\.spec\.ts/ },
    { name: 'aviso-whatsapp', testMatch: /aviso-whatsapp\.spec\.ts/ },
    { name: 'vida-anotada', testMatch: /vida-anotada\.spec\.ts/ },
    { name: 'volver-sin-costo', testMatch: /volver-sin-costo\.spec\.ts/ },
    { name: 'suscripcion-panel', testMatch: /suscripcion-panel\.spec\.ts/ },
    { name: 'corregir-propuesta', testMatch: /corregir-propuesta\.spec\.ts/ },
    { name: 'suscripcion', testMatch: /suscripcion\.spec\.ts/ },
    { name: 'ubicacion', testMatch: /ubicacion\.spec\.ts/, use: comoOrigenSeguro },
    // Usan la pasarela emulada, que el resto de la suite necesita apagada. `make e2e` los
    // corre aparte, con la pasarela encendida.
    ...(process.env.EMULADORES
      ? [{ name: 'emuladores', testMatch: /emuladores\.spec\.ts/, use: comoOrigenSeguro }]
      : []),
    // Los recorridos que escriben los estudiantes van en su propia carpeta.
    { name: 'estudiantes', testDir: 'estudiantes', use: comoOrigenSeguro },
    // De último: abre muchas páginas seguidas y gasta el cupo de peticiones por minuto de la API.
    { name: 'celular-taller', testMatch: /celular-taller\.spec\.ts/ },
  ],
});
