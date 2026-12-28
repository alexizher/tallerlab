import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, tallerId } from './apoyo/taller-de-prueba.js';

describe('Lo que ve el mecánico (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let mecanico: string;
  let recepcion: string;
  const http = () => conTaller(app.getHttpServer());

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
    await prisma.$executeRaw`TRUNCATE usuario, repuesto, paquete_servicio, configuracion_taller, outbox, auditoria CASCADE`;
    const tokens = app.get(TokenAcceso);
    const m = await prisma.usuario.create({
      data: { email: 'm@t.example', membresias: { create: { tallerId, rol: 'MECANICO' } } },
    });
    const r = await prisma.usuario.create({
      data: { email: 'r@t.example', membresias: { create: { tallerId, rol: 'RECEPCION' } } },
    });
    mecanico = `Bearer ${await tokens.firmar({ id: m.id, rol: 'MECANICO', tallerId })}`;
    recepcion = `Bearer ${await tokens.firmar({ id: r.id, rol: 'RECEPCION', tallerId })}`;
    await prisma.repuesto.create({
      data: { tallerId, sku: 'A1', nombre: 'Aceite', precioVenta: 40000, costoPromedio: 25000 },
    });
  });

  it('no ve la lista de clientes con sus datos', async () => {
    await http().get('/clientes').set('Authorization', mecanico).expect(403);
    await http().get('/clientes').set('Authorization', recepcion).expect(200);
  });

  it('consulta el inventario sin ver el costo', async () => {
    const paraMecanico = await http()
      .get('/inventario/repuestos')
      .set('Authorization', mecanico)
      .expect(200);
    expect(paraMecanico.body[0]).toMatchObject({ nombre: 'Aceite', costoPromedio: null });
    const paraRecepcion = await http()
      .get('/inventario/repuestos')
      .set('Authorization', recepcion)
      .expect(200);
    expect(paraRecepcion.body[0]).toMatchObject({ costoPromedio: 25000 });
  });

  it('ve la agenda pero no crea, cambia ni cancela reservas', async () => {
    await http()
      .get('/reservas?desde=2030-01-01&hasta=2030-01-07')
      .set('Authorization', mecanico)
      .expect(200);
    await http().post('/reservas').set('Authorization', mecanico).send({}).expect(403);
    const id = '5b6b3f8e-1d1c-4a43-9a43-3f0c2a7d9e10';
    await http().post(`/reservas/${id}/cancelar`).set('Authorization', mecanico).expect(403);
    await http().patch(`/reservas/${id}`).set('Authorization', mecanico).send({}).expect(403);
  });

  it('crea paquetes y cambia el horario, pero no los datos de pago', async () => {
    await prisma.configuracionTaller.create({ data: { tallerId, nombre: 'Taller Ejemplo' } });
    await http()
      .post('/paquetes')
      .set('Authorization', mecanico)
      .send({ nombre: 'Mantenimiento general', precioManoObra: 80000, minutosEstimados: 90 })
      .expect(201);
    const semana = [
      { dia: 0, cerrado: true },
      ...[1, 2, 3, 4, 5, 6].map((dia) => ({ dia, abre: '08:00', cierra: '17:00' })),
    ];
    const { body } = await http()
      .put('/configuracion/horario')
      .set('Authorization', mecanico)
      .send({ horario: semana })
      .expect(200);
    expect(body.horario).toEqual(semana);
    await http()
      .put('/configuracion/horario')
      .set('Authorization', recepcion)
      .send({ horario: semana })
      .expect(403);
    await http()
      .patch('/configuracion')
      .set('Authorization', mecanico)
      .send({ banco: 'Otro banco' })
      .expect(403);
  });
});
