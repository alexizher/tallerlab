import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { LIMITE_DEL_PLAN, PLAN_SIN_FUNCION } from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { RevisarMantenimiento } from '../src/modules/mantenimiento/application/revisar-mantenimiento.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { ContextoTaller } from '../src/shared/infrastructure/taller/contexto-taller.js';
import {
  conTaller,
  crearTallerDePrueba,
  numeroOrden,
  type TallerDePrueba,
} from './apoyo/taller-de-prueba.js';

type Plan = 'BASICO' | 'TALLER' | 'PRO';

describe('Límites por plan (integración)', () => {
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

  async function taller(slug: string, plan: Plan): Promise<TallerDePrueba> {
    const t = await crearTallerDePrueba(prisma, slug);
    await prisma.taller.update({ where: { id: t.tallerId }, data: { plan } });
    return t;
  }

  it('crear la tercera bahía en BASICO da 403 LIMITE_DEL_PLAN; en PRO sí se puede', async () => {
    const basico = await taller('plan-basico', 'BASICO');
    const pro = await taller('plan-pro', 'PRO');
    const crear = (t: TallerDePrueba, nombre: string) =>
      http(t).post('/bahias').set('Authorization', t.admin.token).send({ nombre });

    await crear(basico, 'B1').expect(201);
    await crear(basico, 'B2').expect(201);
    const tercera = await crear(basico, 'B3').expect(403);
    for (const n of ['B1', 'B2', 'B3']) await crear(pro, n).expect(201);

    expect(tercera.body.code).toBe(LIMITE_DEL_PLAN);
  });

  it('inventario en BASICO da 403 PLAN_SIN_FUNCION; en TALLER responde', async () => {
    const basico = await taller('plan-basico', 'BASICO');
    const conPlan = await taller('plan-taller', 'TALLER');

    const negado = await http(basico)
      .get('/inventario/repuestos')
      .set('Authorization', basico.admin.token)
      .expect(403);
    await http(conPlan)
      .get('/inventario/repuestos')
      .set('Authorization', conPlan.admin.token)
      .expect(200);

    expect(negado.body.code).toBe(PLAN_SIN_FUNCION);
  });

  it('bajar de plan no desactiva usuarios existentes, pero no deja activar más', async () => {
    const t = await taller('plan-baja', 'PRO');
    const nuevo = { nombre: 'Otro Mecánico', email: 'otro@plan-baja.example', rol: 'MECANICO' };
    await prisma.taller.update({ where: { id: t.tallerId }, data: { plan: 'BASICO' } });

    const activos = await prisma.usuario.count({
      where: { activo: true, membresias: { some: { tallerId: t.tallerId } } },
    });
    expect(activos).toBe(3);
    const crear = await http(t)
      .post('/usuarios/personal')
      .set('Authorization', t.admin.token)
      .send(nuevo)
      .expect(403);
    expect(crear.body.code).toBe(LIMITE_DEL_PLAN);

    // Desactivar libera un cupo; con el taller al tope reactivar a otro da 403.
    const activo = (activo: boolean) =>
      http(t)
        .patch(`/usuarios/${t.mecanico.id}/activo`)
        .set('Authorization', t.admin.token)
        .send({ activo });
    await activo(false).expect(204);
    const reactivar = await activo(true).expect(403);
    expect(reactivar.body.code).toBe(LIMITE_DEL_PLAN);
  });

  it('los recordatorios por km solo se generan con plan TALLER o PRO', async () => {
    const basico = await taller('plan-basico', 'BASICO');
    const conPlan = await taller('plan-taller', 'TALLER');
    for (const t of [basico, conPlan]) {
      await prisma.moto.create({
        data: {
          tallerId: t.tallerId,
          clienteId: t.cliente.clienteId,
          placa: t.slug === 'plan-basico' ? 'AAA11A' : 'BBB22B',
          marca: 'MXT',
          modelo: 'BRS 125',
          anio: 2024,
          cilindraje: 125,
          kmActual: 10_000,
          kmActualEn: new Date('2027-01-01T12:00:00Z'),
        },
      });
    }
    const hoy = new Date('2027-03-01T12:00:00Z');
    const revisar = (t: TallerDePrueba) =>
      ContextoTaller.ejecutar(t.tallerId, () => app.get(RevisarMantenimiento).ejecutar(hoy));

    expect(await revisar(basico)).toBe(0);
    expect(await revisar(conPlan)).toBe(1);
  });

  it('el informe de ingresos en BASICO trae la caja en resumen, sin movimientos', async () => {
    const basico = await taller('plan-basico', 'BASICO');
    const conPlan = await taller('plan-taller', 'TALLER');
    for (const t of [basico, conPlan]) {
      const moto = await prisma.moto.create({
        data: {
          tallerId: t.tallerId,
          clienteId: t.cliente.clienteId,
          placa: t.slug === 'plan-basico' ? 'AAA11A' : 'BBB22B',
          marca: 'MXT',
          modelo: 'BRS 125',
          anio: 2024,
          cilindraje: 125,
          kmActual: 1,
          kmActualEn: new Date(),
        },
      });
      await prisma.orden.create({
        data: {
          tallerId: t.tallerId,
          numero: numeroOrden(),
          motoId: moto.id,
          estado: 'PAGADA',
          kmIngreso: 1,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
          pagos: {
            create: {
              tallerId: t.tallerId,
              valor: 90000,
              metodo: 'EFECTIVO',
              registradoPor: t.admin.id,
            },
          },
        },
      });
    }
    const hoy = new Date().toISOString().slice(0, 10);
    const ayer = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const pedir = (t: TallerDePrueba) =>
      http(t)
        .get(`/ingresos?desde=${ayer}&hasta=${hoy}`)
        .set('Authorization', t.admin.token)
        .expect(200);

    const resumen = await pedir(basico);
    const completa = await pedir(conPlan);

    expect(resumen.body.caja.total).toBe(90000);
    expect(resumen.body.caja.porMedio).toHaveLength(1);
    expect(resumen.body.caja.movimientos).toEqual([]);
    expect(completa.body.caja.movimientos).toHaveLength(1);
  });
});
