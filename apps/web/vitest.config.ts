import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Las pruebas importan componentes con el alias "@/" de tsconfig; vitest no lo lee solo.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: {
    include: ['src/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/**/*.ts'],
      exclude: ['src/**/*.spec.ts'],
      reporter: ['text', 'html'],
    },
  },
});
