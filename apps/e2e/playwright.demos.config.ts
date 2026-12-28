import { defineConfig } from '@playwright/test';
import { PANTALLA } from './demos/grabadora.js';
import { URL_BASE } from './tests/apoyo.js';

/** Graba los videos de la landing. No es una prueba: CI no la corre. Ver demos/README.md. */
export default defineConfig({
  globalSetup: './preparar-entorno.ts',
  testDir: 'demos',
  testMatch: /grabar\.ts/,
  workers: 1,
  timeout: 90_000,
  use: {
    baseURL: URL_BASE,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    viewport: PANTALLA,
    deviceScaleFactor: 2,
    hasTouch: true,
  },
});
