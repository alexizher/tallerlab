import { createHash, randomUUID } from 'node:crypto';
import { exportacionCliente } from '@tallerlab/contracts';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import {
  PENDIENTES_REPOSITORIO,
  type PendientesRepositorio,
} from '../src/modules/notificaciones/domain/pendientes.js';
import { ContextoTaller } from '../src/shared/infrastructure/taller/contexto-taller.js';
import {
  crearTallerDePrueba,
  firmarToken,
  conTaller,
  numeroOrden,
  type TallerDePrueba,
} from './apoyo/taller-de-prueba.js';

describe('pendientes del cliente y acceso del service worker', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let a: TallerDePrueba;
  let b: TallerDePrueba;
  let ordenId: string;
  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });
  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });
  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, notificacion, refresh_token CASCADE`;
    a = await crearTallerDePrueba(prisma, 'pendientes-a');
    b = await crearTallerDePrueba(prisma, 'pendientes-b');
    const moto = await prisma.moto.create({
      data: {
        tallerId: a.tallerId,
        clienteId: a.cliente.clienteId,
        placa: 'AAA11A',
        marca: 'Kuntur',
        modelo: 'KMAX',
        cilindraje: 155,
        kmActual: 1000,
        kmActualEn: new Date(),
      },
    });
    const orden = await prisma.orden.create({
      data: {
        tallerId: a.tallerId,
        numero: numeroOrden(),
        motoId: moto.id,
        estado: 'LISTA_PARA_ENTREGA',
        total: 50000,
        kmIngreso: 1000,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'f',
      },
    });
    ordenId = orden.id;
    await prisma.propuestaRepuesto.createMany({
      data: ['PENDIENTE', 'PENDIENTE', 'ESPERANDO_PAGO'].map((estado) => ({
        tallerId: a.tallerId,
        ordenId,
        descripcion: 'Repuesto',
        cantidad: 1,
        precioUnitario: 10000,
        motivo: 'Cambio necesario',
        estado: estado === 'ESPERANDO_PAGO' ? 'ESPERANDO_PAGO' : 'PENDIENTE',
        requierePagoAnticipado: estado === 'ESPERANDO_PAGO',
      })),
    });
    const eventoId = randomUUID();
    const buzon = app.get<PendientesRepositorio>(PENDIENTES_REPOSITORIO);
    const mensaje = { titulo: 'Revisa tu vehículo', cuerpo: 'Aviso', ruta: '/mi-moto' };
    for (let i = 0; i < 2; i++)
      await ContextoTaller.ejecutar(a.tallerId, () =>
        buzon.registrar({
          usuarioId: a.cliente.id,
          eventoId,
          tipo: 'mantenimiento.aviso_programado',
          mensaje,
        }),
      );
    const aviso = {
      tallerId: a.tallerId,
      usuarioId: a.cliente.id,
      eventoId,
      tipo: 'mantenimiento.aviso_programado',
      payload: { titulo: 'Revisa tu vehículo', cuerpo: 'Aviso', ruta: '/mi-moto' },
      enviadaEn: new Date(),
    };
    await prisma.notificacion.createMany({
      data: [
        { ...aviso, canal: 'CORREO' },
        { ...aviso, canal: 'PUSH' },
      ],
    });
  });
  const http = () => conTaller(app.getHttpServer(), a.slug);

  it('cuenta propuestas individuales, pagos y avisos sin duplicar canales; no filtra datos de otro cliente o taller', async () => {
    const res = await http()
      .get('/notificaciones/pendientes')
      .set('Authorization', a.cliente.token)
      .expect(200);
    expect(res.body.total).toBe(5);
    expect(res.body.elementos.filter((e: { tipo: string }) => e.tipo === 'PROPUESTA')).toHaveLength(
      2,
    );
    expect(res.body.elementos.filter((e: { tipo: string }) => e.tipo === 'PAGO')).toHaveLength(2);
    expect(res.body.elementos.filter((e: { tipo: string }) => e.tipo === 'AVISO')).toHaveLength(1);
    await conTaller(app.getHttpServer(), b.slug)
      .get('/notificaciones/pendientes')
      .set('Authorization', b.cliente.token)
      .expect(200)
      .then((r) => expect(r.body.total).toBe(0));
    await prisma.cliente.create({
      data: {
        tallerId: a.tallerId,
        usuarioId: b.cliente.id,
        nombre: 'Otra persona',
        aceptaTratamientoDatosEn: new Date(),
      },
    });
    const otroToken = await firmarToken({ id: b.cliente.id, rol: 'CLIENTE', tallerId: a.tallerId });
    await http()
      .get('/notificaciones/pendientes')
      .set('Authorization', otroToken)
      .expect(200)
      .then((r) => expect(r.body.total).toBe(0));
    await http().get('/notificaciones/pendientes').expect(401);
  });

  it('leer avisos no borra acciones; resolver propuestas y pago limpia el contador', async () => {
    const res = await http()
      .get('/notificaciones/pendientes')
      .set('Authorization', a.cliente.token)
      .expect(200);
    await http()
      .post('/notificaciones/pendientes/leidos')
      .set('Authorization', a.cliente.token)
      .send({ hasta: res.body.hasta })
      .expect(204);
    const pendientes = await http()
      .get('/notificaciones/pendientes')
      .set('Authorization', a.cliente.token)
      .expect(200);
    expect(pendientes.body.total).toBe(4);
    await http()
      .post('/notificaciones/pendientes/leidos')
      .set('Authorization', a.cliente.token)
      .send({ hasta: '2999-01-01T00:00:00Z' })
      .expect(400);
    await prisma.propuestaRepuesto.updateMany({
      where: { ordenId },
      data: { estado: 'RECHAZADA' },
    });
    await prisma.orden.update({ where: { id: ordenId }, data: { estado: 'PAGADA' } });
    await http()
      .get('/notificaciones/pendientes')
      .set('Authorization', a.cliente.token)
      .expect(200)
      .then((r) => expect(r.body.total).toBe(0));
  });

  it('exporta el buzón propio y lo elimina al atender el borrado de datos', async () => {
    const exportado = await http()
      .get('/clientes/yo/exportar')
      .set('Authorization', a.cliente.token)
      .expect(200);
    const datos = exportacionCliente.parse(
      Buffer.isBuffer(exportado.body) ? JSON.parse(exportado.body.toString()) : exportado.body,
    );
    expect(datos.notificaciones.some((n) => n.canal === 'APP')).toBe(true);
    await prisma.avisoCliente.create({
      data: {
        tallerId: b.tallerId,
        usuarioId: b.cliente.id,
        eventoId: randomUUID(),
        tipo: 'otro',
        titulo: 'Aviso de B',
        ruta: '/mi-moto',
      },
    });
    await http()
      .post('/clientes/yo/solicitar-borrado')
      .set('Authorization', a.cliente.token)
      .expect(200);
    await http()
      .post(`/clientes/${a.cliente.clienteId}/borrar-datos`)
      .set('Authorization', a.admin.token)
      .expect(204);
    expect(await prisma.avisoCliente.count({ where: { usuarioId: a.cliente.id } })).toBe(0);
    expect(await prisma.avisoCliente.count({ where: { usuarioId: b.cliente.id } })).toBe(1);
  });

  it('el worker consulta con cookie sin rotarla y rechaza revocación, vencimiento y otro taller', async () => {
    const token = 'x'.repeat(43);
    const sesion = await prisma.refreshToken.create({
      data: {
        usuarioId: a.cliente.id,
        tallerId: a.tallerId,
        familia: randomUUID(),
        hash: createHash('sha256').update(token).digest('hex'),
        expiraEn: new Date(Date.now() + 60000),
      },
    });
    const cookie = `am_sesion=${token}`;
    for (let i = 0; i < 2; i++)
      await http()
        .get('/notificaciones/pendientes/app')
        .set('Cookie', cookie)
        .expect(200)
        .then((r) => expect(r.body.total).toBe(5));
    expect(
      (await prisma.refreshToken.findUniqueOrThrow({ where: { id: sesion.id } })).usadoEn,
    ).toBeNull();
    await conTaller(app.getHttpServer(), b.slug)
      .get('/notificaciones/pendientes/app')
      .set('Cookie', cookie)
      .expect(401);
    await prisma.refreshToken.update({
      where: { id: sesion.id },
      data: { revocadoEn: new Date() },
    });
    await http().get('/notificaciones/pendientes/app').set('Cookie', cookie).expect(401);
    await prisma.refreshToken.update({
      where: { id: sesion.id },
      data: { revocadoEn: null, expiraEn: new Date(0) },
    });
    await http().get('/notificaciones/pendientes/app').set('Cookie', cookie).expect(401);
  });
});
