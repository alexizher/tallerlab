import config from '@tallerlab/eslint-config/api';

/** Módulos que pueden usar el cliente sin RLS. */
const USAN_PRISMA_PLATAFORMA = [
  'src/cli/taller-prueba.module.ts',
  'src/shared/infrastructure/prisma/**',
  'src/shared/infrastructure/taller/**',
  'src/shared/outbox/**',
  'src/shared/infrastructure/http/health.controller.ts',
  'src/shared/infrastructure/prisma-registro-auditoria.ts',
  'src/modules/identidad/**',
  // Eliminación transaccional de cuentas sin vínculos con otros talleres.
  'src/modules/clientes/infrastructure/prisma-archivo-clientes.ts',
  'src/modules/cobros/**',
  'src/modules/plataforma/**',
  'src/modules/mantenimiento/infrastructure/prisma-tarea-diaria.ts',
];

export default [
  { ignores: ['src/generated/**'] },
  ...config,
  {
    files: ['src/**/*.ts'],
    ignores: USAN_PRISMA_PLATAFORMA,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/prisma-plataforma.service.js'],
              message:
                'PrismaPlataforma salta RLS: solo identidad, cobro, outbox y resolución de taller. Usa PrismaTaller.',
            },
          ],
        },
      ],
    },
  },
];
