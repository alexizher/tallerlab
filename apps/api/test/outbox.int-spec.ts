import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DomainEvent } from '../src/shared/domain/index.js';
import { ContextoTaller } from '../src/shared/infrastructure/taller/contexto-taller.js';
import { crearTallerDePrueba, tallerId } from './apoyo/taller-de-prueba.js';
import { ConfigModule } from '../src/shared/infrastructure/config/config.module.js';
import { PrismaModule } from '../src/shared/infrastructure/prisma/prisma.module.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import type { EventSubscriber, OutboxEvent } from '../src/shared/outbox/index.js';
import {
  esperaTrasFallo,
  MAX_ATTEMPTS,
  OutboxDispatcher,
} from '../src/shared/outbox/outbox.dispatcher.js';
import { OutboxModule } from '../src/shared/outbox/outbox.module.js';
import { OutboxWriter } from '../src/shared/outbox/outbox.writer.js';
import { SubscriberRegistry } from '../src/shared/outbox/subscriber-registry.js';

class PruebaOcurrida extends DomainEvent<{ n: number }> {
  readonly type = 'prueba.ocurrida';
}

function subscriber(name: string, handle: (e: OutboxEvent) => Promise<void>): EventSubscriber {
  return { name, eventType: 'prueba.ocurrida', handle: vi.fn(handle) };
}

describe('Outbox (integración)', () => {
  let prisma: PrismaPlataforma;
  let writer: OutboxWriter;
  let registry: SubscriberRegistry;
  let dispatcher: OutboxDispatcher;
  let close: () => Promise<void>;

  beforeEach(async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, PrismaModule, OutboxModule],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaPlataforma);
    writer = moduleRef.get(OutboxWriter);
    registry = moduleRef.get(SubscriberRegistry);
    dispatcher = moduleRef.get(OutboxDispatcher);
    close = () => moduleRef.close();
    await prisma.$executeRaw`TRUNCATE outbox, evento_procesado`;
  });

  afterEach(async () => {
    await close();
    vi.restoreAllMocks();
  });

  async function publish(count: number): Promise<void> {
    const events = Array.from({ length: count }, (_, n) => new PruebaOcurrida(`agg-${n}`, { n }));
    await ContextoTaller.ejecutar(tallerId, () =>
      prisma.$transaction((tx) => writer.append(tx, events)),
    );
  }

  /** Las pruebas no esperan minutos: se adelanta la hora del próximo intento. */
  const vencerEsperas = () => prisma.outbox.updateMany({ data: { proximoIntentoEn: null } });

  it('despacha cada evento una sola vez aunque dos despachadores corran a la vez', async () => {
    const recibidos: string[] = [];
    const lento = subscriber('lento', async (e) => {
      recibidos.push(e.id);
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    registry.register(lento);
    await publish(5);

    await Promise.all([dispatcher.dispatchBatch(), dispatcher.dispatchBatch()]);
    await dispatcher.dispatchBatch();

    expect(recibidos).toHaveLength(5);
    expect(new Set(recibidos).size).toBe(5);
    const pendientes = await prisma.outbox.count({ where: { procesadoEn: null } });
    expect(pendientes).toBe(0);
  });

  it('cada evento corre en el contexto del taller que lo produjo', async () => {
    const otro = await crearTallerDePrueba(prisma, 'taller-b');
    const vistos = new Map<string, string>();
    registry.register(
      subscriber('contexto', async (e) => void vistos.set(e.aggregateId, ContextoTaller.actual())),
    );
    const escribir = (taller: string, agregado: string) =>
      ContextoTaller.ejecutar(taller, () =>
        prisma.$transaction((tx) => writer.append(tx, [new PruebaOcurrida(agregado, { n: 0 })])),
      );
    await escribir(tallerId, 'de-a');
    await escribir(otro.tallerId, 'de-b');

    await dispatcher.dispatchBatch();

    expect(Object.fromEntries(vistos)).toEqual({ 'de-a': tallerId, 'de-b': otro.tallerId });
    const guardados = await prisma.outbox.findMany({
      select: { agregadoId: true, tallerId: true },
    });
    expect(guardados.find((g) => g.agregadoId === 'de-b')?.tallerId).toBe(otro.tallerId);
  });

  it('entrega tipo, agregado y payload al suscriptor', async () => {
    const recibidos: OutboxEvent[] = [];
    registry.register(subscriber('captura', async (e) => void recibidos.push(e)));
    await publish(1);

    await dispatcher.dispatchBatch();

    expect(recibidos[0]).toMatchObject({
      type: 'prueba.ocurrida',
      aggregateId: 'agg-0',
      payload: { n: 0 },
    });
  });

  it('al reintentar solo corre el suscriptor que falló', async () => {
    let fallar = true;
    const bueno = subscriber('bueno', async () => undefined);
    const fragil = subscriber('fragil', async () => {
      if (fallar) throw new Error('caído');
    });
    registry.register(bueno);
    registry.register(fragil);
    await publish(1);

    await dispatcher.dispatchBatch();
    const tras1 = await prisma.outbox.findFirstOrThrow();
    fallar = false;
    await vencerEsperas();
    await dispatcher.dispatchBatch();
    const tras2 = await prisma.outbox.findFirstOrThrow();

    expect(tras1).toMatchObject({ intentos: 1, procesadoEn: null, ultimoError: 'fragil: caído' });
    expect(tras2.procesadoEn).not.toBeNull();
    expect(bueno.handle).toHaveBeenCalledTimes(1);
    expect(fragil.handle).toHaveBeenCalledTimes(2);
  });

  it('tras un fallo espera antes de reintentar', async () => {
    const fragil = subscriber('fragil', async () => {
      throw new Error('caído');
    });
    registry.register(fragil);
    await publish(1);

    await dispatcher.dispatchBatch();
    await dispatcher.dispatchBatch();

    expect(fragil.handle).toHaveBeenCalledTimes(1);
    const fila = await prisma.outbox.findFirstOrThrow();
    expect(fila.proximoIntentoEn!.getTime()).toBeGreaterThan(Date.now() + 20_000);
  });

  it('la espera se duplica y no pasa de una hora', () => {
    expect([1, 2, 3].map(esperaTrasFallo)).toEqual([30_000, 60_000, 120_000]);
    expect(esperaTrasFallo(20)).toBe(60 * 60_000);
  });

  it(`marca el evento como fallido tras ${MAX_ATTEMPTS} intentos`, async () => {
    registry.register(
      subscriber('siempre-falla', async () => {
        throw new Error('no');
      }),
    );
    await publish(1);

    for (let i = 0; i < MAX_ATTEMPTS + 2; i++) {
      await dispatcher.dispatchBatch();
      await vencerEsperas();
    }
    const fila = await prisma.outbox.findFirstOrThrow();

    expect(fila.intentos).toBe(MAX_ATTEMPTS);
    expect(fila.fallidoEn).not.toBeNull();
  });

  it('no escribe nada si no hay eventos', async () => {
    await prisma.$transaction((tx) => writer.append(tx, []));

    expect(await prisma.outbox.count()).toBe(0);
  });

  it('rechaza suscriptores con nombre repetido', () => {
    registry.register(subscriber('uno', async () => undefined));

    expect(() => registry.register(subscriber('uno', async () => undefined))).toThrow(
      'Suscriptor duplicado: uno',
    );
  });
});
