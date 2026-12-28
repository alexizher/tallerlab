import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Rol } from '@tallerlab/contracts';
import type { RolMembresia } from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, numeroOrden, tallerId } from './apoyo/taller-de-prueba.js';

describe('Estados de la orden (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let tokens: TokenAcceso;

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
    tokens = app.get(TokenAcceso);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  let ordenId: string;
  let ana: { id: string; token: string };
  let meca: { id: string; token: string };
  let recepcion: { id: string; token: string };
  let admin: { id: string; token: string };

  async function usuario(rol: Rol, email: string) {
    const u = await prisma.usuario.create({
      data: {
        email,
        ...(rol === 'CLIENTE'
          ? {
              clientes: {
                create: { tallerId, nombre: 'Ana', aceptaTratamientoDatosEn: new Date() },
              },
            }
          : { membresias: { create: { tallerId, rol: rol as RolMembresia } } }),
      },
    });
    return { id: u.id, token: `Bearer ${await tokens.firmar({ id: u.id, rol, tallerId })}` };
  }

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, outbox CASCADE`;
    ana = await usuario('CLIENTE', 'ana@correo.example');
    meca = await usuario('MECANICO', 'meca@taller.example');
    recepcion = await usuario('RECEPCION', 'recepcion@taller.example');
    admin = await usuario('ADMIN', 'admin@taller.example');
    const cliente = await prisma.cliente.findFirstOrThrow({ where: { usuarioId: ana.id } });
    const moto = await prisma.moto.create({
      data: {
        tallerId,
        clienteId: cliente.id,
        placa: 'ABC12D',
        marca: 'Kuntur',
        modelo: 'KMAX',
        anio: 2023,
        cilindraje: 155,
        kmActual: 1,
        kmActualEn: new Date(),
      },
    });
    ordenId = (
      await prisma.orden.create({
        data: {
          tallerId,
          numero: numeroOrden(),
          motoId: moto.id,
          estado: 'RECIBIDA',
          mecanicoId: meca.id,
          kmIngreso: 1,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
          lineas: {
            create: [
              {
                tallerId,
                tipo: 'MANO_OBRA',
                descripcion: 'Mantenimiento general',
                cantidad: 1,
                precioUnitario: 80000,
                origen: 'PAQUETE',
              },
            ],
          },
          historial: { create: { tallerId, de: null, a: 'RECIBIDA' } },
        },
      })
    ).id;
  });

  const http = () => conTaller(app.getHttpServer());
  const mover = (token: string, accion: string, version: number) =>
    http()
      .post(`/ordenes/${ordenId}/transiciones`)
      .set('Authorization', token)
      .send({ accion, version });

  it('recorre el flujo del taller hasta lista para entrega, con historial y eventos', async () => {
    let r = await mover(meca.token, 'DIAGNOSTICAR', 0).expect(201);
    expect(r.body).toMatchObject({
      estado: 'EN_DIAGNOSTICO',
      version: 1,
      mecanico: 'meca@taller.example',
    });
    await mover(meca.token, 'INICIAR_REPARACION', 1).expect(201);
    r = await mover(meca.token, 'ENVIAR_A_CONTROL', 2).expect(201);
    expect(r.body.acciones).toEqual(['DEVOLVER_A_REPARACION', 'FINALIZAR']);
    r = await mover(recepcion.token, 'FINALIZAR', 3).expect(201);

    expect(r.body.estado).toBe('LISTA_PARA_ENTREGA');
    expect(r.body.historial.map((h: { a: string }) => h.a)).toEqual([
      'RECIBIDA',
      'EN_DIAGNOSTICO',
      'EN_REPARACION',
      'CONTROL_CALIDAD',
      'LISTA_PARA_ENTREGA',
    ]);
    const tipos = (await prisma.outbox.findMany({ orderBy: { ocurridoEn: 'asc' } })).map(
      (e) => e.tipo,
    );
    expect(tipos.filter((t) => t === 'ordenes.estado_cambiado')).toHaveLength(4);
    expect(tipos).toContain('ordenes.orden_lista');
  });

  it('rechaza una versión vieja: dos personas no pisan el mismo cambio', async () => {
    await mover(meca.token, 'DIAGNOSTICAR', 0).expect(201);

    const r = await mover(recepcion.token, 'CANCELAR', 0).expect(409);

    expect(r.body.message).toContain('Otra persona cambió esta orden');
    expect((await prisma.orden.findUniqueOrThrow({ where: { id: ordenId } })).estado).toBe(
      'EN_DIAGNOSTICO',
    );
  });

  it('dos cambios simultáneos con la misma versión: solo uno gana', async () => {
    const [a, b] = await Promise.all([
      mover(meca.token, 'DIAGNOSTICAR', 0),
      mover(recepcion.token, 'CANCELAR', 0),
    ]);

    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await prisma.historialEstadoOrden.count({ where: { ordenId } })).toBe(2);
  });

  it('rechaza transiciones que el estado no permite', async () => {
    await mover(meca.token, 'FINALIZAR', 0).expect(409);
  });

  it('el mecánico no cancela; el cliente no mueve estados', async () => {
    await mover(meca.token, 'CANCELAR', 0).expect(403);
    await mover(ana.token, 'DIAGNOSTICAR', 0).expect(403);
    await mover(recepcion.token, 'CANCELAR', 0).expect(201);
  });

  it('tablero para el personal, el mecánico solo ve las suyas y vista del cliente', async () => {
    const otro = await usuario('MECANICO', 'otro@taller.example');
    await mover(meca.token, 'DIAGNOSTICAR', 0).expect(201);

    const tablero = await http().get('/ordenes').set('Authorization', recepcion.token).expect(200);
    expect(tablero.body).toEqual([
      expect.objectContaining({
        placa: 'ABC12D',
        estado: 'EN_DIAGNOSTICO',
        servicio: 'Mantenimiento general',
        mecanico: 'meca@taller.example',
      }),
    ]);
    expect((await http().get('/ordenes').set('Authorization', meca.token)).body).toHaveLength(1);
    expect((await http().get('/ordenes').set('Authorization', otro.token)).body).toHaveLength(0);

    const delCliente = await http().get('/ordenes').set('Authorization', ana.token).expect(200);
    expect(delCliente.body).toHaveLength(1);
    const detalle = await http()
      .get(`/ordenes/${ordenId}`)
      .set('Authorization', ana.token)
      .expect(200);
    expect(detalle.body.acciones).toEqual([]);
    expect(detalle.body.historial).toHaveLength(2);
  });

  describe('asignación de mecánico', () => {
    const asignar = (token: string, mecanicoId: string | null, version: number) =>
      http()
        .patch(`/ordenes/${ordenId}/mecanico`)
        .set('Authorization', token)
        .send({ mecanicoId, version });

    it('el admin lista los mecánicos y reasigna la orden', async () => {
      const otro = await usuario('MECANICO', 'otro@taller.example');

      const lista = await http()
        .get('/ordenes/mecanicos')
        .set('Authorization', admin.token)
        .expect(200);
      expect(lista.body.map((m: { nombre: string }) => m.nombre)).toEqual([
        'admin@taller.example',
        'meca@taller.example',
        'otro@taller.example',
      ]);

      const r = await asignar(admin.token, otro.id, 0).expect(200);
      expect(r.body).toMatchObject({ mecanico: 'otro@taller.example', version: 1 });
      expect((await http().get('/ordenes').set('Authorization', meca.token)).body).toEqual([]);
      await http().get(`/ordenes/${ordenId}`).set('Authorization', meca.token).expect(403);
      await mover(meca.token, 'DIAGNOSTICAR', 1).expect(403);
      await mover(otro.token, 'DIAGNOSTICAR', 1).expect(201);
    });

    it('el admin del taller también hace mecánica: se le asigna, pero no a la cuenta oculta de soporte', async () => {
      const soporte = await usuario('ADMIN', 'soporte@taller.example');
      await prisma.usuario.update({ where: { id: soporte.id }, data: { superadmin: true } });
      const inactivo = await usuario('ADMIN', 'antes@taller.example');
      await prisma.usuario.update({ where: { id: inactivo.id }, data: { activo: false } });

      const lista = await http()
        .get('/ordenes/mecanicos')
        .set('Authorization', admin.token)
        .expect(200);
      const nombres = lista.body.map((m: { nombre: string }) => m.nombre);
      expect(nombres).toContain('admin@taller.example');
      expect(nombres).not.toContain('soporte@taller.example');
      expect(nombres).not.toContain('antes@taller.example');

      const r = await asignar(admin.token, admin.id, 0).expect(200);
      expect(r.body).toMatchObject({ mecanico: 'admin@taller.example' });
      await asignar(admin.token, soporte.id, 1).expect(400);
    });

    it('solo el admin asigna, y solo a un mecánico activo', async () => {
      await asignar(recepcion.token, meca.id, 0).expect(403);
      await asignar(meca.token, meca.id, 0).expect(403);
      await http().get('/ordenes/mecanicos').set('Authorization', recepcion.token).expect(403);
      await asignar(admin.token, recepcion.id, 0).expect(400);
      await asignar(admin.token, meca.id, 5).expect(409);
    });

    it('sin mecánico, la orden no le aparece a ningún mecánico', async () => {
      await asignar(admin.token, null, 0).expect(200);
      expect((await http().get('/ordenes').set('Authorization', meca.token)).body).toEqual([]);
      expect(
        (await http().get('/ordenes').set('Authorization', recepcion.token)).body,
      ).toHaveLength(1);
    });

    it('no se asigna en una orden cancelada', async () => {
      await mover(recepcion.token, 'CANCELAR', 0).expect(201);
      await asignar(admin.token, meca.id, 1).expect(409);
    });
  });

  it('las órdenes canceladas salen del tablero', async () => {
    await mover(recepcion.token, 'CANCELAR', 0).expect(201);
    expect((await http().get('/ordenes').set('Authorization', recepcion.token)).body).toEqual([]);
  });

  it('orden inexistente responde 404', async () => {
    await http()
      .post('/ordenes/00000000-0000-4000-8000-000000000000/transiciones')
      .set('Authorization', meca.token)
      .send({ accion: 'DIAGNOSTICAR', version: 0 })
      .expect(404);
  });
});
