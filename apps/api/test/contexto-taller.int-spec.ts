import { Test } from '@nestjs/testing';
import { ConfigModule } from '../src/shared/infrastructure/config/config.module.js';
import { PrismaModule } from '../src/shared/infrastructure/prisma/prisma.module.js';
import {
  ContextoTaller,
  SinTallerError,
} from '../src/shared/infrastructure/taller/contexto-taller.js';
import {
  crearClienteTaller,
  PrismaTaller,
  type ClienteTaller,
} from '../src/shared/infrastructure/prisma/prisma-taller.service.js';

const TALLER_A = '00000000-0000-4000-8000-00000000000a';
const TALLER_B = '00000000-0000-4000-8000-00000000000b';

type Fila = { taller: string; usuario: string };

describe('ContextoTaller con PrismaTaller (integración)', () => {
  let prisma: ClienteTaller;

  beforeAll(() => {
    prisma = crearClienteTaller(process.env.DATABASE_URL_APP ?? '');
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('la consulta ve el set_config del taller en contexto', async () => {
    const [fila] = await ContextoTaller.ejecutar(
      TALLER_A,
      () => prisma.$queryRaw<Fila[]>`
        select current_setting('app.taller_id') as taller, current_user as usuario`,
    );

    expect(fila).toEqual({ taller: TALLER_A, usuario: 'tallerlab_app' });
  });

  it('una transacción interactiva fija el taller antes de su primera sentencia', async () => {
    const [fila] = await ContextoTaller.ejecutar(TALLER_B, () =>
      prisma.$transaction(
        (tx) => tx.$queryRaw<Fila[]>`select current_setting('app.taller_id') as taller`,
      ),
    );

    expect(fila?.taller).toBe(TALLER_B);
  });

  it('$queryRawUnsafe y $executeRawUnsafe también fijan el taller', async () => {
    const [fila] = await ContextoTaller.ejecutar(TALLER_A, () =>
      prisma.$queryRawUnsafe<Fila[]>("select current_setting('app.taller_id') as taller"),
    );
    // El set_config y la sentencia comparten transacción: la sentencia falla si el taller
    // no estaba fijado.
    const filas = await ContextoTaller.ejecutar(TALLER_B, () =>
      prisma.$executeRawUnsafe("select 1 where current_setting('app.taller_id') = $1", TALLER_B),
    );

    expect(fila?.taller).toBe(TALLER_A);
    expect(filas).toBe(1);
  });

  it('sin taller en contexto $queryRawUnsafe y $executeRawUnsafe lanzan SinTallerError', async () => {
    await expect(prisma.$queryRawUnsafe('select 1')).rejects.toBeInstanceOf(SinTallerError);
    await expect(prisma.$executeRawUnsafe('select 1')).rejects.toBeInstanceOf(SinTallerError);
  });

  it('las consultas de modelo corren con el taller en contexto', async () => {
    const cuantos = await ContextoTaller.ejecutar(TALLER_A, () => prisma.taller.count());

    expect(cuantos).toBeGreaterThanOrEqual(0);
  });

  it('dos contextos concurrentes no se mezclan', async () => {
    const leer = (taller: string) =>
      ContextoTaller.ejecutar(taller, async () => {
        const [fila] = await prisma.$queryRaw<Fila[]>`
          select current_setting('app.taller_id') as taller from pg_sleep(0.05)`;
        return fila?.taller;
      });

    const vistos = await Promise.all([
      leer(TALLER_A),
      leer(TALLER_B),
      leer(TALLER_A),
      leer(TALLER_B),
    ]);

    expect(vistos).toEqual([TALLER_A, TALLER_B, TALLER_A, TALLER_B]);
  });

  it('fuera de contexto ContextoTaller.actual() lanza SinTallerError', () => {
    expect(() => ContextoTaller.actual()).toThrow(SinTallerError);
  });

  it('Nest inyecta PrismaTaller conectado con el rol de aplicación', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, PrismaModule],
    }).compile();
    const inyectado = moduleRef.get<PrismaTaller>(PrismaTaller);

    const [fila] = await ContextoTaller.ejecutar(
      TALLER_A,
      () => inyectado.$queryRaw<Fila[]>`select current_user as usuario`,
    );

    expect(fila?.usuario).toBe('tallerlab_app');
    await moduleRef.close();
  });
});
