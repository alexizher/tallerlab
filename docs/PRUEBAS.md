# Guía de pruebas

## Suites del proyecto

| Suite            | Herramienta        | Dónde viven                              | Comando                   |
| ---------------- | ------------------ | ---------------------------------------- | ------------------------- |
| Unitarias, API   | Vitest             | `apps/api/src/**/*.spec.ts`              | `make pruebas-unitarias`  |
| Integración, API | Vitest y Supertest | `apps/api/test/*.int-spec.ts`            | `make pruebas-api`        |
| Contratos        | Vitest y Zod       | `packages/contracts/src/*.spec.ts`       | `make pruebas-contratos`  |
| Unitarias, front | Vitest             | `apps/web/src/**/*.spec.ts`              | `make pruebas-web`        |
| Emuladores       | Vitest             | `apps/emuladores/src/*.spec.ts`          | `make pruebas-emuladores` |
| Punta a punta    | Playwright         | `apps/e2e/tests`, `apps/e2e/estudiantes` | `make e2e`                |

`make pruebas` corre las de Vitest y `make calidad` revisa formato, lint y tipos.

Antes de la primera vez: Node 24, pnpm 11 (`corepack enable`) y `make instalar`. Los recorridos de
`make e2e` corren en un contenedor y no piden Node.

## Unitarias de la API

Prueban reglas del dominio sin base de datos ni red. Las reglas están en la carpeta `domain` de cada
módulo y muchas son funciones puras. La fecha actual entra como parámetro, así que un límite de tiempo
se prueba sin esperar ni alterar el reloj.

```ts
import { describe, expect, it } from 'vitest';
import { respetaAnticipacion } from './cupos.js';

describe('RN-01 anticipación del cliente', () => {
  const ahora = new Date('2026-03-02T15:00:00Z');

  it.each([
    ['2026-03-02T16:00:00Z', true],
    ['2026-03-02T15:59:00Z', false],
  ])('con inicio %s responde %s', (inicio, esperado) => {
    expect(respetaAnticipacion(new Date(inicio), ahora)).toBe(esperado);
  });
});
```

Las importaciones relativas de la API terminan en `.js` aunque el archivo sea `.ts`.

Para correr un archivo, o repetirlo al guardar:

```sh
pnpm --filter @tallerlab/api exec vitest run src/modules/agenda
pnpm --filter @tallerlab/api exec vitest src/modules/agenda
```

## Integración de la API

Levantan la aplicación de Nest en memoria y le hacen peticiones HTTP con Supertest. Usan la base
`tallerlab_test`, separada de la que ves en el navegador. `make pruebas-api` la prepara; para un solo
archivo, `make pruebas-api S=test/health`.

`apps/api/test/apoyo/taller-de-prueba.ts` ahorra la preparación: `crearTallerDePrueba` crea un taller
con administración, recepción, mecánico y cliente, cada uno con su token.

```ts
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba, type TallerDePrueba } from './apoyo/taller-de-prueba.js';

describe('RN-20 directorio de clientes', () => {
  let app: NestExpressApplication;
  let taller: TallerDePrueba;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    const prisma = app.get(PrismaPlataforma);
    await prisma.$executeRaw`TRUNCATE usuario, cliente CASCADE`;
    taller = await crearTallerDePrueba(prisma, 'taller-a');
  });

  afterAll(() => app.close());

  it('recepción lo consulta', async () => {
    await conTaller(app.getHttpServer(), taller.slug)
      .get('/clientes')
      .set('Authorization', taller.recepcion.token)
      .expect(200);
  });

  it('el mecánico recibe 403', async () => {
    await conTaller(app.getHttpServer(), taller.slug)
      .get('/clientes')
      .set('Authorization', taller.mecanico.token)
      .expect(403);
  });
});
```

Cada archivo limpia las tablas que usa. Los archivos corren uno tras otro porque comparten la base.

### Probar la API desde Postman o curl

Apunta a `http://localhost:3000` y agrega la cabecera del taller:

```sh
curl -X POST http://localhost:3000/auth/login \
  -H 'X-Taller: taller-demo' -H 'Content-Type: application/json' \
  -d '{"email":"recepcion@tallerlab.example","password":"demo-local-1234"}'
```

La respuesta trae `accessToken`. Envíalo como `Authorization: Bearer <token>`. Las rutas y sus permisos
están en [API.md](API.md); el cuerpo que espera cada una, en los esquemas de `packages/contracts/src`.

## Unitarias del front

Prueban la lógica de `apps/web/src/lib` y la que acompaña a los componentes: formatos, permisos,
sesión, trabajo sin conexión. Importan con el alias `@/`. El aspecto y la interacción de las pantallas
se prueban con Playwright.

## Recorridos con Playwright

`make e2e` levanta los servicios y corre el navegador dentro de la red de contenedores. Crea sus
propios datos en `taller-demo`, así que después verás clientes y órdenes de más. Con `make limpiar`,
`make todo` y `make demo` vuelves al punto de partida.

Los recorridos nuevos van en `apps/e2e/estudiantes`. El archivo `apps/e2e/tests/apoyo.ts` tiene
funciones para iniciar sesión, llamar a la API y crear datos únicos.

```ts
import { expect, test } from '@playwright/test';
import { ADMIN } from '../tests/apoyo.js';

test('administración entra al panel del taller', async ({ page }) => {
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(ADMIN.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();

  await expect(page).toHaveURL(/\/taller$/);
});
```

Mientras escribes, es más cómodo correrlos en tu equipo con los servicios arriba:

```sh
pnpm --filter @tallerlab/e2e exec playwright install chromium    # una vez
pnpm --filter @tallerlab/e2e exec playwright test --project=estudiantes --headed
pnpm --filter @tallerlab/e2e exec playwright test --project=estudiantes --ui
```

Para probar una pantalla sin depender de la API, `page.route` responde en su lugar. Sirve para errores
difíciles de provocar, como un 500.

Si un recorrido falla, Playwright deja una captura y una traza en `apps/e2e/resultados/evidencias`:

```sh
pnpm --filter @tallerlab/e2e exec playwright show-trace resultados/evidencias/<prueba>/trace.zip
```

## Cobertura

```sh
make cobertura                                         # API completa
make cobertura-modulo S=src/modules/agenda/domain      # una carpeta, solo con unitarias
make cobertura-web                                     # front
```

Los reportes quedan en `apps/api/coverage/index.html` y `apps/web/coverage/index.html`.

- **Sentencias y líneas:** qué parte del código se ejecutó.
- **Funciones:** cuáles se llamaron al menos una vez.
- **Ramas:** qué salidas de cada decisión se tomaron. Un `if` sin caso falso deja una rama sin cubrir.

Ejecutar una línea no prueba que su resultado sea correcto. Este caso cubre el 100 % de `saldoDe` y no
detecta ningún error, porque no compara nada:

```ts
it('calcula el saldo', () => {
  saldoDe(100, [{ tipo: 'DEVOLUCION', valor: 20 }]);
});
```

## Criterios para una buena prueba

- El nombre dice qué comportamiento revisa y cita la regla: `RN-05 se bloquea al quinto intento`.
- Prepara sus propios datos y no depende del orden en que corren las demás.
- Revisa los límites: el valor exacto y sus dos vecinos.
- Falla si la regla se rompe. Compruébalo: cambia el código un momento, corre la prueba y devuélvelo.
- En Playwright, busca por rol o etiqueta y espera con `expect`. Una pausa fija falla en otro equipo.
