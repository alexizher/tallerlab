import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { TALLER_SOLO_LECTURA } from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba, type TallerDePrueba } from './apoyo/taller-de-prueba.js';

const DIA_MS = 86_400_000;

describe('Modo solo lectura (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  const http = (t: TallerDePrueba) => conTaller(app.getHttpServer(), t.slug);

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, pago, bahia, repuesto, auditoria, outbox CASCADE`;
  });

  async function tallerCon(
    slug: string,
    datos: { exentoCobro?: boolean; pruebaHasta?: Date | null },
  ): Promise<TallerDePrueba> {
    const t = await crearTallerDePrueba(prisma, slug);
    await prisma.taller.update({
      where: { id: t.tallerId },
      data: { exentoCobro: false, pruebaHasta: null, ...datos },
    });
    return t;
  }

  const crearBahia = (t: TallerDePrueba) =>
    http(t).post('/bahias').set('Authorization', t.admin.token).send({ nombre: 'B1' });

  it('sin prueba ni periodo pagado, una escritura da 403 TALLER_SOLO_LECTURA', async () => {
    const t = await tallerCon('sin-pago', {});

    const r = await crearBahia(t).expect(403);

    expect(r.body.code).toBe(TALLER_SOLO_LECTURA);
    expect(await prisma.bahia.count({ where: { tallerId: t.tallerId } })).toBe(0);
  });

  it('las lecturas siguen funcionando', async () => {
    const t = await tallerCon('solo-leer', {});

    await http(t).get('/bahias').set('Authorization', t.admin.token).expect(200);
  });

  it('con la prueba vigente se escribe; vencida, no', async () => {
    const vigente = await tallerCon('prueba-vigente', {
      pruebaHasta: new Date(Date.now() + DIA_MS),
    });
    const vencida = await tallerCon('prueba-vencida', {
      pruebaHasta: new Date(Date.now() - DIA_MS),
    });

    await crearBahia(vigente).expect(201);
    expect((await crearBahia(vencida).expect(403)).body.code).toBe(TALLER_SOLO_LECTURA);
  });

  it('solo el taller con cobertura vigente puede escribir', async () => {
    const ahora = Date.now();
    const crearCobertura = async (slug: string, inicio: Date, fin: Date) => {
      const t = await tallerCon(`${slug}-${randomUUID().slice(0, 8)}`, {});
      await prisma.cobro.create({
        data: {
          tallerId: t.tallerId,
          periodoInicio: inicio,
          periodoFin: fin,
          plan: 'TALLER',
          valorCop: 119_000,
          intento: 1,
          estado: 'APROBADO',
          bill: randomUUID(),
          aplicadoEn: new Date(ahora),
          periodo: { create: { inicio, fin, plan: 'TALLER' } },
        },
      });
      return t;
    };
    const vigente = await crearCobertura(
      'pago-vigente',
      new Date(ahora - DIA_MS),
      new Date(ahora + DIA_MS),
    );
    const futuro = await crearCobertura(
      'pago-futuro',
      new Date(ahora + DIA_MS),
      new Date(ahora + 2 * DIA_MS),
    );
    const vencido = await crearCobertura(
      'pago-vencido',
      new Date(ahora - 2 * DIA_MS),
      new Date(ahora - DIA_MS),
    );

    await crearBahia(vigente).expect(201);
    await crearBahia(futuro).expect(403);
    await crearBahia(vencido).expect(403);
  });

  it('un taller exento de cobro escribe sin prueba ni periodo', async () => {
    const t = await tallerCon('exento', { exentoCobro: true });

    await crearBahia(t).expect(201);
  });

  it('el estado de un taller no afecta a otro', async () => {
    const bloqueado = await tallerCon('bloqueado', {});
    const libre = await tallerCon('libre', { exentoCobro: true });

    await crearBahia(bloqueado).expect(403);
    await crearBahia(libre).expect(201);
  });

  it('crear una orden nueva en recepción da 403', async () => {
    const t = await tallerCon('sin-recepcion', {});

    const r = await http(t)
      .post('/ordenes/recepcion')
      .set('Authorization', t.recepcion.token)
      .expect(403);

    expect(r.body.code).toBe(TALLER_SOLO_LECTURA);
  });

  it.each([
    ['entregar', (t: TallerDePrueba) => http(t).post(`/ordenes/${randomUUID()}/entrega`)],
    ['cobrar', (t: TallerDePrueba) => http(t).post(`/ordenes/${randomUUID()}/pago`)],
    [
      'mover de estado',
      (t: TallerDePrueba) => http(t).post(`/ordenes/${randomUUID()}/transiciones`),
    ],
    [
      'subir el comprobante',
      (t: TallerDePrueba) => http(t).put(`/ordenes/${randomUUID()}/comprobante`),
    ],
  ])('una orden abierta se puede %s', async (_accion, peticion) => {
    const t = await tallerCon(`orden-${randomUUID().slice(0, 8)}`, {});

    const r = await peticion(t).set('Authorization', t.admin.token);

    expect(r.body.code).not.toBe(TALLER_SOLO_LECTURA);
  });

  it('inicio de sesión y enlace público de la moto no se bloquean', async () => {
    const t = await tallerCon('sesion-enlace', {});

    const login = await http(t)
      .post('/auth/login')
      .send({ email: 'nadie@x.example', password: 'x' });
    const enlace = await http(t).get('/publico/motos/token-inexistente');

    expect(login.body.code).not.toBe(TALLER_SOLO_LECTURA);
    expect(enlace.status).toBeLessThan(500);
  });
});
