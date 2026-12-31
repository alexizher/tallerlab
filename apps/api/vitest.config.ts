import { defineConfig } from 'vitest/config';

const LOCAL_TEST_DATABASE = 'postgresql://tallerlab:tallerlab@127.0.0.1:55433/tallerlab_test';
const LOCAL_TEST_DATABASE_APP =
  'postgresql://tallerlab_app:tallerlab_app@127.0.0.1:55433/tallerlab_test';

export default defineConfig({
  test: {
    globals: true,
    setupFiles: ['test/apoyo/vigia.ts'],
    include: ['src/**/*.spec.ts', 'test/**/*.int-spec.ts'],
    // Las pruebas de integración comparten la base de datos.
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      PAYMENTS_PROVIDER: 'off',
      DATABASE_URL: process.env.DATABASE_URL ?? LOCAL_TEST_DATABASE,
      DATABASE_URL_APP: process.env.DATABASE_URL_APP ?? LOCAL_TEST_DATABASE_APP,
      CORS_ORIGIN: 'http://localhost:3001',
      OUTBOX_POLL_MS: '0',
      JWT_SECRET: 'secreto-de-pruebas-con-mas-de-32-caracteres',
      OTP_PEPPER: 'pimienta-de-pruebas-con-mas-de-32-caracteres',
      COOKIE_SECURE: 'false',
      S3_ENDPOINT: 'http://127.0.0.1:8333',
      S3_BUCKET: 'tallerlab-test',
      S3_ACCESS_KEY_ID: 'local',
      S3_SECRET_ACCESS_KEY: 'local',
      WHATSAPP_APP_SECRET: 'secreto-de-la-app-de-meta-para-pruebas',
      WHATSAPP_VERIFY_TOKEN: 'verificacion-de-pruebas',
      WHATSAPP_NUMERO: '573001234567',
      ENCRYPTION_KEY: 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=',
    },
    reporters: process.env.CI ? ['default', 'junit'] : ['default'],
    outputFile: { junit: 'junit.xml' },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/generated/**', 'src/main.ts', 'src/**/*.spec.ts'],
      reporter: ['text', 'html', 'cobertura'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
