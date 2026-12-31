import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Rol } from '@tallerlab/contracts';
import type { RolMembresia } from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba, numeroOrden, tallerId } from './apoyo/taller-de-prueba.js';
import { enlaceDePrueba } from './apoyo/enlace-de-prueba.js';

describe('Clientes en el taller (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  const token: Partial<Record<Rol, string>> = {};
  let anaId: string;
  let luisId: string;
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
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, pago, auditoria, outbox CASCADE`;
    const tokens = app.get(TokenAcceso);
    for (const rol of ['ADMIN', 'RECEPCION', 'MECANICO', 'CLIENTE'] as const) {
      const u = await prisma.usuario.create({
        data: {
          email: `${rol}@t.example`,
          ...(rol === 'CLIENTE'
            ? {}
            : { membresias: { create: { tallerId, rol: rol as RolMembresia } } }),
        },
      });
      token[rol] = `Bearer ${await tokens.firmar({ id: u.id, rol, tallerId })}`;
    }
    const crear = (email: string, nombre: string, telefono: string) =>
      http()
        .post('/clientes')
        .set('Authorization', token.RECEPCION!)
        .send({ email, nombre, telefono, documento: '1037000111', aceptaTratamientoDatos: true })
        .expect(201);
    anaId = (await crear('ana@t.example', 'Ana Gómez', '3001234567')).body.id;
    luisId = (await crear('luis@t.example', 'Luis 100%', '3109998888')).body.id;

    const moto = await prisma.moto.create({
      data: {
        tallerId,
        clienteId: anaId,
        placa: 'ABC12D',
        marca: 'Kuntur',
        modelo: 'KMAX',
        anio: 2023,
        cilindraje: 155,
        kmActual: 1,
        kmActualEn: new Date(),
      },
    });
    const admin = await prisma.usuario.findFirstOrThrow({
      where: { membresias: { some: { rol: 'ADMIN' } } },
    });
    for (const [creadaEn, valor] of [
      ['2026-01-10T15:00:00Z', 120000],
      ['2026-03-02T15:00:00Z', 80000.5],
    ] as const) {
      await prisma.orden.create({
        data: {
          tallerId,
          numero: numeroOrden(),
          motoId: moto.id,
          estado: 'ENTREGADA',
          kmIngreso: 1,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
          creadaEn: new Date(creadaEn),
          total: valor,
          pagos: { create: { tallerId, valor, metodo: 'EFECTIVO', registradoPor: admin.id } },
        },
      });
    }
  });

  it('busca por nombre, placa y celular, con última visita y total gastado', async () => {
    for (const q of ['gómez', 'abc 12d', '+57 300 123 4567']) {
      const { body } = await http()
        .get(`/clientes?q=${encodeURIComponent(q)}`)
        .set('Authorization', token.RECEPCION!)
        .expect(200);
      expect(body).toEqual([
        {
          id: anaId,
          nombre: 'Ana Gómez',
          telefono: '3001234567',
          placas: ['ABC12D'],
          ultimaVisita: '2026-03-02T15:00:00.000Z',
          totalGastado: 200000.5,
          archivado: false,
        },
      ]);
    }
    const todos = await http().get('/clientes').set('Authorization', token.ADMIN!).expect(200);
    expect(todos.body).toHaveLength(2);
    // El % se busca literal, no como comodín.
    const pct = await http().get('/clientes?q=%25').set('Authorization', token.ADMIN!).expect(200);
    expect(pct.body.map((c: { nombre: string }) => c.nombre)).toEqual(['Luis 100%']);
  });

  it('la ficha trae motos e historial; el mecánico no entra', async () => {
    const recep = await http()
      .get(`/clientes/${anaId}`)
      .set('Authorization', token.RECEPCION!)
      .expect(200);
    expect(recep.body).toMatchObject({
      telefono: '3001234567',
      documento: '1037000111',
      email: 'ana@t.example',
      totalGastado: 200000.5,
    });
    expect(recep.body.motos).toHaveLength(1);
    expect(recep.body.ordenes).toHaveLength(2);

    await http().get(`/clientes/${anaId}`).set('Authorization', token.MECANICO!).expect(403);
    await http().get('/clientes?q=ana').set('Authorization', token.MECANICO!).expect(403);
  });

  it('el cliente no entra al directorio y una ficha inexistente da 404', async () => {
    await http().get('/clientes').set('Authorization', token.CLIENTE!).expect(403);
    await http()
      .get('/clientes/00000000-0000-4000-8000-000000000000')
      .set('Authorization', token.ADMIN!)
      .expect(404);
  });

  it('archiva y restaura solo la ficha del taller y conserva su historial', async () => {
    const otro = await crearTallerDePrueba(prisma, 'archivo-clientes-b');
    const ana = await prisma.cliente.findUniqueOrThrow({ where: { id: anaId } });
    const fichaB = await prisma.cliente.create({
      data: {
        tallerId: otro.tallerId,
        usuarioId: ana.usuarioId,
        nombre: 'Ana en B',
        aceptaTratamientoDatosEn: new Date(),
      },
    });
    const admin = token.ADMIN!;
    const desdeOtro = () => conTaller(app.getHttpServer(), otro.slug);
    await desdeOtro()
      .post(`/clientes/${anaId}/archivar`)
      .set('Authorization', otro.admin.token)
      .expect(404);
    await http()
      .post(`/clientes/${anaId}/archivar`)
      .set('Authorization', token.RECEPCION!)
      .expect(403);
    await http().post(`/clientes/${anaId}/archivar`).set('Authorization', admin).expect(204);

    const lista = await http().get('/clientes?q=ABC12D').set('Authorization', admin).expect(200);
    expect(lista.body).toEqual([]);
    const guardados = await http()
      .get('/clientes?archivados=1')
      .set('Authorization', admin)
      .expect(200);
    expect(guardados.body).toMatchObject([{ id: anaId, archivado: true }]);
    await http().get('/clientes?archivados=1').set('Authorization', token.RECEPCION!).expect(403);
    const ficha = await http().get(`/clientes/${anaId}`).set('Authorization', admin).expect(200);
    expect(ficha.body).toMatchObject({
      archivado: true,
      sePuedeEliminar: false,
      totalGastado: 200000.5,
    });
    expect(ficha.body.ordenes).toHaveLength(2);
    const listaB = await desdeOtro()
      .get('/clientes?q=Ana')
      .set('Authorization', otro.admin.token)
      .expect(200);
    expect(listaB.body).toMatchObject([{ id: fichaB.id, archivado: false }]);
    await http().delete(`/clientes/${anaId}`).set('Authorization', admin).expect(409);
    await http().post(`/clientes/${anaId}/mostrar`).set('Authorization', admin).expect(204);

    const auditoria = await prisma.auditoria.findMany({
      where: {
        entidadId: anaId,
        tallerId,
        accion: { in: ['ARCHIVAR_CLIENTE', 'MOSTRAR_CLIENTE'] },
      },
      orderBy: { creadoEn: 'asc' },
    });
    expect(auditoria.map(({ accion }) => accion)).toEqual(['ARCHIVAR_CLIENTE', 'MOSTRAR_CLIENTE']);
  });

  it('elimina una ficha de prueba y las credenciales de una cuenta exclusiva', async () => {
    const { usuarioId } = await prisma.cliente.findUniqueOrThrow({ where: { id: luisId } });
    await prisma.codigoOtp.create({
      data: { usuarioId, hash: 'otp-prueba', expiraEn: new Date() },
    });
    await prisma.suscripcionPush.create({
      data: { usuarioId, endpoint: 'https://ejemplo.example/push', auth: 'a', p256dh: 'b' },
    });
    await prisma.notificacion.create({
      data: { usuarioId, tallerId, tipo: 'prueba', canal: 'CORREO', payload: {} },
    });
    await http().delete(`/clientes/${luisId}`).set('Authorization', token.RECEPCION!).expect(403);
    await http().delete(`/clientes/${luisId}`).set('Authorization', token.ADMIN!).expect(204);
    expect(await prisma.usuario.findUnique({ where: { id: usuarioId } })).toBeNull();
    expect(await prisma.cliente.findUnique({ where: { id: luisId } })).toBeNull();
    expect(await prisma.codigoOtp.count({ where: { usuarioId } })).toBe(0);
    expect(await prisma.suscripcionPush.count({ where: { usuarioId } })).toBe(0);
    expect(await prisma.notificacion.count({ where: { usuarioId } })).toBe(0);
    expect(
      await prisma.auditoria.count({
        where: { entidadId: luisId, tallerId, accion: 'ELIMINAR_CLIENTE' },
      }),
    ).toBe(1);
  });

  it('conserva la cuenta y la sesión del otro taller al eliminar una ficha compartida', async () => {
    const otro = await crearTallerDePrueba(prisma, 'archivo-clientes-b');
    const { usuarioId } = await prisma.cliente.findUniqueOrThrow({ where: { id: luisId } });
    const fichaB = await prisma.cliente.create({
      data: {
        tallerId: otro.tallerId,
        usuarioId,
        nombre: 'Luis en B',
        aceptaTratamientoDatosEn: new Date(),
      },
    });
    const sesion = await prisma.refreshToken.create({
      data: {
        usuarioId,
        tallerId: otro.tallerId,
        familia: fichaB.id,
        hash: 'refresh-del-otro-taller',
        expiraEn: new Date(),
      },
    });
    await http().delete(`/clientes/${fichaB.id}`).set('Authorization', token.ADMIN!).expect(404);
    await http().delete(`/clientes/${luisId}`).set('Authorization', token.ADMIN!).expect(204);
    expect(await prisma.cliente.findUnique({ where: { id: luisId } })).toBeNull();
    expect(await prisma.cliente.findUnique({ where: { id: fichaB.id } })).not.toBeNull();
    expect(await prisma.usuario.findUnique({ where: { id: usuarioId } })).toMatchObject({
      email: 'luis@t.example',
    });
    expect(await prisma.refreshToken.findUnique({ where: { id: sesion.id } })).toEqual(sesion);
  });

  it('el admin puede quitar su propia ficha de la lista y conserva su acceso', async () => {
    const admin = await prisma.usuario.findUniqueOrThrow({ where: { email: 'ADMIN@t.example' } });
    const ficha = await prisma.cliente.create({
      data: {
        tallerId,
        usuarioId: admin.id,
        nombre: 'Dueño',
        aceptaTratamientoDatosEn: new Date(),
      },
    });
    await http()
      .post(`/clientes/${ficha.id}/archivar`)
      .set('Authorization', token.ADMIN!)
      .expect(204);
    await http().delete(`/clientes/${ficha.id}`).set('Authorization', token.ADMIN!).expect(409);
    const res = await http()
      .get(`/clientes/${ficha.id}`)
      .set('Authorization', token.ADMIN!)
      .expect(200);
    expect(res.body).toMatchObject({ archivado: true, sePuedeEliminar: false });
    expect(
      await prisma.membresia.count({ where: { usuarioId: admin.id, tallerId, rol: 'ADMIN' } }),
    ).toBe(1);
  });

  it('sugiere los modelos conocidos y los que ya tienen las motos, a cualquier usuario', async () => {
    const res = await http().get('/motos/modelos').set('Authorization', token.CLIENTE!).expect(200);
    const nombres = (res.body as { marca: string; modelo: string }[]).map(
      (m) => `${m.marca} ${m.modelo}`,
    );

    expect(nombres).toContain('MXT BRS 125');
    // "KMAX" no está en los conocidos: sale porque Ana ya la tiene registrada.
    expect(nombres).toContain('Kuntur KMAX');
    expect(res.body).toContainEqual({
      tipo: 'MOTO',
      marca: 'Kuntur',
      modelo: 'KMAX 155',
      motor: 'GASOLINA',
      cilindraje: 155,
      otrosCilindrajes: [],
      frecuencia: 0,
    });
  });

  it('pasa una moto a otro cliente con su historial y le cambia el enlace', async () => {
    const moto = await prisma.moto.update({
      where: { tallerId_placa: { tallerId, placa: 'ABC12D' } },
      data: enlaceDePrueba('enlace-viejo'),
    });

    await http()
      .post(`/motos/${moto.id}/dueno`)
      .set('Authorization', token.MECANICO!)
      .send({ clienteId: luisId })
      .expect(403);
    await http()
      .post(`/motos/${moto.id}/dueno`)
      .set('Authorization', token.RECEPCION!)
      .send({ clienteId: luisId })
      .expect(200);

    const guardada = await prisma.moto.findUniqueOrThrow({ where: { id: moto.id } });
    expect(guardada.clienteId).toBe(luisId);
    expect(guardada.enlaceHash).toBeNull();
    expect(guardada.enlaceVenceEn).toBeNull();
    expect(await prisma.orden.count({ where: { motoId: moto.id } })).toBe(2);
    const luis = await http()
      .get(`/clientes/${luisId}`)
      .set('Authorization', token.ADMIN!)
      .expect(200);
    expect(luis.body.motos.map((m: { placa: string }) => m.placa)).toEqual(['ABC12D']);
    const registro = await prisma.auditoria.findFirstOrThrow({
      where: { accion: 'MOTO_CAMBIO_DUENO', entidadId: moto.id },
    });
    expect(registro.datos).toMatchObject({ clienteAnterior: moto.clienteId, clienteNuevo: luisId });
  });

  it('corregir los datos de un cliente queda auditado sin guardar los valores', async () => {
    await http()
      .patch(`/clientes/${luisId}`)
      .set('Authorization', token.RECEPCION!)
      .send({ telefono: '3112223344', nombre: 'Luis Pérez' })
      .expect(200);

    const registro = await prisma.auditoria.findFirstOrThrow({
      where: { accion: 'CLIENTE_EDITADO', entidadId: luisId },
    });
    expect((registro.datos as { campos: string[] }).campos.sort()).toEqual(['nombre', 'telefono']);
    expect(JSON.stringify(registro.datos)).not.toContain('3112223344');
  });

  it('no pasa la moto a un cliente que no existe ni al mismo dueño', async () => {
    const moto = await prisma.moto.findFirstOrThrow({ where: { placa: 'ABC12D' } });
    const pasar = (clienteId: string) =>
      http().post(`/motos/${moto.id}/dueno`).set('Authorization', token.ADMIN!).send({ clienteId });

    await pasar('00000000-0000-4000-8000-000000000000').expect(404);
    await pasar(anaId).expect(409);
  });
});
