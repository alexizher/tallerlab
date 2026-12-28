import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, numeroOrden, tallerId } from './apoyo/taller-de-prueba.js';

describe('Perfil del cliente (integración)', () => {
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

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, repuesto, orden, auditoria CASCADE`;
  });

  const http = () => conTaller(app.getHttpServer());

  /** Cliente con una moto, una orden entregada y un repuesto con garantía vigente. */
  async function clienteConOrden(email: string, placa: string, repuesto: string) {
    const usuario = await prisma.usuario.create({
      data: {
        email,
        clientes: { create: { tallerId, nombre: email, aceptaTratamientoDatosEn: new Date() } },
      },
      select: { id: true, clientes: { select: { id: true } } },
    });
    const moto = await prisma.moto.create({
      data: {
        tallerId,
        clienteId: usuario.clientes[0]!.id,
        placa,
        marca: 'Kuntur',
        modelo: 'KMAX',
        anio: 2024,
        cilindraje: 155,
        kmActual: 1000,
        kmActualEn: new Date(),
      },
    });
    const orden = await prisma.orden.create({
      data: {
        tallerId,
        numero: numeroOrden(),
        motoId: moto.id,
        estado: 'ENTREGADA',
        kmIngreso: 1000,
        gasolinaIngreso: 50,
        firmaIngresoKey: `${placa}-firma`,
        total: 80000,
        lineas: {
          create: {
            tallerId,
            tipo: 'REPUESTO',
            descripcion: repuesto,
            cantidad: 1,
            precioUnitario: 80000,
            origen: 'PAQUETE',
          },
        },
      },
    });
    const pieza = await prisma.repuesto.create({
      data: { tallerId, sku: placa, nombre: repuesto, precioVenta: 80000 },
    });
    await prisma.repuestoInstalado.create({
      data: {
        tallerId,
        motoId: moto.id,
        repuestoId: pieza.id,
        ordenId: orden.id,
        kmInstalacion: 1000,
        instaladoEn: new Date(),
        garantiaHasta: new Date(Date.now() + 30 * 86_400_000),
      },
    });
    return {
      id: usuario.id,
      token: `Bearer ${await tokens.firmar({ id: usuario.id, rol: 'CLIENTE', tallerId })}`,
    };
  }

  it('el historial trae órdenes, repuestos y garantías del cliente', async () => {
    const ana = await clienteConOrden('ana@correo.example', 'ABC12D', 'Pastillas');

    const res = await http()
      .get('/clientes/yo/historial')
      .set('Authorization', ana.token)
      .expect(200);

    expect(res.body.ordenes).toHaveLength(1);
    expect(res.body.ordenes[0]).toMatchObject({ placa: 'ABC12D', total: 80000 });
    expect(res.body.repuestosInstalados[0]).toMatchObject({ nombre: 'Pastillas' });
    expect(res.body.garantiasVigentes[0].diasRestantes).toBeGreaterThanOrEqual(29);
  });

  it('la exportación incluye sus datos y ninguno de otro cliente', async () => {
    const ana = await clienteConOrden('ana@correo.example', 'ABC12D', 'Pastillas');
    await clienteConOrden('beto@correo.example', 'XYZ98E', 'Cadena');

    const res = await http()
      .get('/clientes/yo/exportar')
      .set('Authorization', ana.token)
      .expect(200);

    expect(res.headers['content-disposition']).toContain('attachment');
    const texto = Buffer.isBuffer(res.body) ? res.body.toString() : JSON.stringify(res.body);
    const datos = JSON.parse(texto);
    expect(datos.cliente.email).toBe('ana@correo.example');
    expect(datos.motos).toHaveLength(1);
    expect(datos.ordenes[0].lineas[0].descripcion).toBe('Pastillas');
    expect(datos.repuestosInstalados).toHaveLength(1);
    for (const ajeno of ['beto@correo.example', 'XYZ98E', 'Cadena'])
      expect(texto).not.toContain(ajeno);
  });

  it('guarda las preferencias de avisos y rechaza campos desconocidos', async () => {
    const ana = await clienteConOrden('ana@correo.example', 'ABC12D', 'Pastillas');
    const avisos = { push: false, correo: true, whatsapp: false };

    await http()
      .patch('/clientes/yo/avisos')
      .set('Authorization', ana.token)
      .send(avisos)
      .expect(200);

    const perfil = await http().get('/clientes/yo').set('Authorization', ana.token).expect(200);
    expect(perfil.body.avisos).toEqual(avisos);
    await http()
      .patch('/clientes/yo/avisos')
      .set('Authorization', ana.token)
      .send({ ...avisos, sms: true })
      .expect(400);
  });

  it('la solicitud de borrado queda registrada una sola vez y auditada', async () => {
    const ana = await clienteConOrden('ana@correo.example', 'ABC12D', 'Pastillas');
    const pedir = () =>
      http().post('/clientes/yo/solicitar-borrado').set('Authorization', ana.token).expect(200);

    const primera = await pedir();
    const segunda = await pedir();

    expect(primera.body.borradoSolicitadoEn).toEqual(expect.any(String));
    expect(segunda.body.borradoSolicitadoEn).toBe(primera.body.borradoSolicitadoEn);
    const auditoria = await prisma.auditoria.count({
      where: { usuarioId: ana.id, accion: 'SOLICITAR_BORRADO_DATOS' },
    });
    expect(auditoria).toBe(1);
  });

  it('el admin ve la solicitud y borra los datos conservando motos y órdenes', async () => {
    const ana = await clienteConOrden('ana@correo.example', 'ABC12D', 'Pastillas');
    const otro = await clienteConOrden('beto@correo.example', 'XYZ98K', 'Cadena');
    await http().post('/clientes/yo/solicitar-borrado').set('Authorization', ana.token).expect(200);
    const admin = await prisma.usuario.create({
      data: { email: 'a@taller.example', membresias: { create: { tallerId, rol: 'ADMIN' } } },
    });
    const tokenAdmin = `Bearer ${await tokens.firmar({ id: admin.id, rol: 'ADMIN', tallerId })}`;

    const lista = await http()
      .get('/clientes/solicitudes-borrado')
      .set('Authorization', tokenAdmin)
      .expect(200);
    expect(lista.body).toHaveLength(1);
    expect(lista.body[0]).toMatchObject({ email: 'ana@correo.example', placas: ['ABC12D'] });
    const clienteId = lista.body[0].clienteId as string;
    const avisos = (usuarioId: string) => prisma.notificacion.count({ where: { usuarioId } });
    for (const u of [ana.id, otro.id]) {
      await prisma.notificacion.create({
        data: {
          tallerId,
          usuarioId: u,
          canal: 'CORREO',
          tipo: 'orden.lista',
          payload: { titulo: 'ABC12D' },
        },
      });
    }

    await http()
      .post(`/clientes/${clienteId}/borrar-datos`)
      .set('Authorization', tokenAdmin)
      .expect(204);

    const cliente = await prisma.cliente.findUniqueOrThrow({
      where: { id: clienteId },
      include: { usuario: true, motos: { include: { ordenes: true } } },
    });
    expect(cliente.nombre).toBe('Cliente con datos borrados');
    expect(cliente.telefonoCifrado).toBeNull();
    expect(cliente.borradoAtendidoEn).not.toBeNull();
    expect(cliente.usuario).toMatchObject({ email: null, activo: false });
    expect(cliente.motos[0]?.ordenes).toHaveLength(1);
    // El token de 15 minutos caduca solo; las sesiones para renovarlo se borran ya.
    expect(await prisma.refreshToken.count({ where: { usuarioId: ana.id } })).toBe(0);
    expect(await avisos(ana.id)).toBe(0);
    expect(await avisos(otro.id)).toBe(1);
    await http().get('/clientes/yo').set('Authorization', otro.token).expect(200);
    await http()
      .get('/clientes/solicitudes-borrado')
      .set('Authorization', tokenAdmin)
      .expect(200)
      .expect([]);
    await http()
      .post(`/clientes/${clienteId}/borrar-datos`)
      .set('Authorization', tokenAdmin)
      .expect(409);
  });

  it('solo el admin ve y atiende las solicitudes de borrado', async () => {
    const recepcion = await prisma.usuario.create({
      data: { email: 'r@taller.example', membresias: { create: { tallerId, rol: 'RECEPCION' } } },
    });
    const token = `Bearer ${await tokens.firmar({ id: recepcion.id, rol: 'RECEPCION', tallerId })}`;
    await http().get('/clientes/solicitudes-borrado').set('Authorization', token).expect(403);
  });

  it('el personal no usa los endpoints del cliente', async () => {
    const meca = await prisma.usuario.create({
      data: { email: 'm@taller.example', membresias: { create: { tallerId, rol: 'MECANICO' } } },
    });
    const token = `Bearer ${await tokens.firmar({ id: meca.id, rol: 'MECANICO', tallerId })}`;

    await http().get('/clientes/yo/exportar').set('Authorization', token).expect(403);
    await http().post('/clientes/yo/solicitar-borrado').set('Authorization', token).expect(403);
  });
});
