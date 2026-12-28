import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Rol } from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba, numeroOrden, tallerId } from './apoyo/taller-de-prueba.js';

describe('Enlace de la moto sin cuenta (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  const token: Partial<Record<Rol, string>> = {};
  let motoId: string;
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
    for (const rol of ['ADMIN', 'RECEPCION', 'MECANICO'] as const) {
      const u = await prisma.usuario.create({
        data: {
          email: `${rol}@t.example`,
          membresias: { create: { tallerId, rol } },
        },
      });
      token[rol] = `Bearer ${await tokens.firmar({ id: u.id, rol, tallerId })}`;
    }
    const cliente = await http()
      .post('/clientes')
      .set('Authorization', token.RECEPCION!)
      .send({ nombre: 'Don Jorge', telefono: '3104445566', aceptaTratamientoDatos: true })
      .expect(201);
    const moto = await http()
      .post(`/clientes/${cliente.body.id}/motos`)
      .set('Authorization', token.RECEPCION!)
      .send({
        placa: 'xyz 98',
        marca: 'Nativa',
        modelo: 'NB 110',
        anio: 2004,
        cilindraje: 110,
        kmActual: 80000,
      })
      .expect(201);
    motoId = moto.body.id;
    await prisma.orden.create({
      data: {
        tallerId,
        numero: numeroOrden(),
        motoId,
        estado: 'EN_REPARACION',
        kmIngreso: 80000,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'f',
        total: 450000,
        lineas: {
          create: {
            tallerId,
            tipo: 'MANO_OBRA',
            descripcion: 'Bajar y reparar motor',
            cantidad: 1,
            precioUnitario: 450000,
            origen: 'ADICIONAL',
          },
        },
        historial: {
          create: [
            { tallerId, a: 'RECIBIDA' },
            { tallerId, de: 'RECIBIDA', a: 'EN_REPARACION' },
          ],
        },
      },
    });
  });

  const generar = (rol: Rol = 'RECEPCION') =>
    http().post(`/motos/${motoId}/enlace`).set('Authorization', token[rol]!);

  it('recepción genera el enlace y el dueño ve la moto sin iniciar sesión', async () => {
    const primero = await generar().expect(200);

    const vista = await http().get(`/publico/motos/${primero.body.token}`).expect(200);
    expect(vista.body).toMatchObject({ placa: 'XYZ98', marca: 'Nativa', kmActual: 80000 });
    expect(vista.body.ordenes[0]).toMatchObject({
      estado: 'EN_REPARACION',
      total: 450000,
      lineas: [{ descripcion: 'Bajar y reparar motor', cantidad: 1, precioUnitario: 450000 }],
    });
    expect(vista.body.ordenes[0].historial.map((h: { estado: string }) => h.estado)).toEqual([
      'RECIBIDA',
      'EN_REPARACION',
    ]);
    expect(JSON.stringify(vista.body)).not.toContain('3104445566');
    expect(JSON.stringify(vista.body)).not.toContain('Don Jorge');
  });

  it('el mecánico no genera enlaces y un token inventado da 404', async () => {
    await generar('MECANICO').expect(403);
    await http()
      .get(`/publico/motos/${'a'.repeat(32)}`)
      .expect(404);
    await http().get('/publico/motos/corto').expect(404);
  });

  it('el enlace de una moto del taller A abierto en el subdominio de B da 404', async () => {
    const enlace = await generar().expect(200);
    await crearTallerDePrueba(prisma, 'taller-b');
    const enB = conTaller(app.getHttpServer(), 'taller-b');
    const ruta = `/publico/motos/${enlace.body.token}`;
    const inventado = await enB.get(`/publico/motos/${'a'.repeat(32)}`).expect(404);

    const vista = await enB.get(ruta).expect(404);
    expect(vista.body.message).toBe(inventado.body.message);
    await enB.get(`${ruta}/pago`).expect(404);
    const subir = (http: ReturnType<typeof conTaller>) =>
      http.put(`${ruta}/pago/comprobante`).attach('comprobante', Buffer.from('x'), 'c.png');
    await subir(enB).expect(404);
    // En su propio taller el enlace sí existe: la orden no está lista, pero no es 404.
    expect((await subir(http())).status).not.toBe(404);
    await enB.get(`${ruta}/propuestas`).expect(404);
    await http().get(ruta).expect(200);
  });

  it('la vitrina de cada subdominio trae su propio nombre', async () => {
    const b = await crearTallerDePrueba(prisma, 'taller-b');
    await prisma.configuracionTaller.upsert({
      where: { tallerId },
      create: { tallerId, nombre: 'Taller Uno' },
      update: { nombre: 'Taller Uno' },
    });
    await prisma.configuracionTaller.upsert({
      where: { tallerId: b.tallerId },
      create: { tallerId: b.tallerId, nombre: 'Taller Dos' },
      update: { nombre: 'Taller Dos' },
    });

    const uno = await http().get('/configuracion/vitrina').expect(200);
    const dos = await conTaller(app.getHttpServer(), 'taller-b')
      .get('/configuracion/vitrina')
      .expect(200);
    expect(uno.body.nombre).toBe('Taller Uno');
    expect(dos.body.nombre).toBe('Taller Dos');
  });
});
