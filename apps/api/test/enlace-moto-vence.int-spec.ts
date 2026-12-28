import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { hashDeTokenEnlace } from '../src/shared/domain/index.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { enlaceDePrueba } from './apoyo/enlace-de-prueba.js';
import {
  conTaller,
  crearCliente,
  crearTallerDePrueba,
  firmarToken,
  numeroOrden,
  type TallerDePrueba,
} from './apoyo/taller-de-prueba.js';

const TOKEN = 'enlaceQueVenceDeLaMotoDeAna_1234';
const DIA_MS = 86_400_000;

describe('Vencimiento y revocación del enlace de la moto (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let a: TallerDePrueba;
  let b: TallerDePrueba;
  let motoId: string;
  let entregada: number;
  const enA = () => conTaller(app.getHttpServer(), a.slug);
  const enB = () => conTaller(app.getHttpServer(), b.slug);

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
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, repuesto, configuracion_taller, outbox, auditoria CASCADE`;
    a = await crearTallerDePrueba(prisma, 'vence-a');
    b = await crearTallerDePrueba(prisma, 'vence-b');
    await prisma.configuracionTaller.create({
      data: { tallerId: a.tallerId, nombre: 'Taller A', nit: '900123456-7' },
    });
    motoId = (
      await prisma.moto.create({
        data: {
          tallerId: a.tallerId,
          clienteId: a.cliente.clienteId,
          placa: 'ABC12D',
          marca: 'Kuntur',
          modelo: 'KMAX',
          anio: 2023,
          cilindraje: 155,
          kmActual: 12400,
          kmActualEn: new Date(),
          ...enlaceDePrueba(TOKEN),
        },
      })
    ).id;
    const crear = (estado: 'ENTREGADA' | 'LISTA_PARA_ENTREGA') =>
      prisma.orden.create({
        data: {
          tallerId: a.tallerId,
          numero: numeroOrden(),
          motoId,
          estado,
          kmIngreso: 12400,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
          total: 30000,
          entregadaEn: estado === 'ENTREGADA' ? new Date() : null,
          lineas: {
            create: {
              tallerId: a.tallerId,
              tipo: 'MANO_OBRA',
              descripcion: 'Cambio de aceite',
              cantidad: 1,
              precioUnitario: 30000,
              origen: 'PAQUETE',
            },
          },
        },
        select: { numero: true },
      });
    entregada = (await crear('ENTREGADA')).numero;
    await crear('LISTA_PARA_ENTREGA');
  });

  const rutas = (token: string) => ({
    vista: `/publico/motos/${token}`,
    pago: `/publico/motos/${token}/pago`,
    propuestas: `/publico/motos/${token}/propuestas`,
    recibo: `/publico/motos/${token}/ordenes/${entregada}/recibo`,
  });

  /** Las cuatro puertas públicas del enlace deben dar la misma respuesta de "no existe". */
  async function esperarSinAcceso(
    http: () => ReturnType<typeof conTaller>,
    token: string,
  ): Promise<void> {
    const inventadas = rutas('a'.repeat(32));
    for (const [puerta, ruta] of Object.entries(rutas(token))) {
      const res = await http().get(ruta).expect(404);
      const inventado = await http()
        .get(inventadas[puerta as keyof typeof inventadas])
        .expect(404);
      expect(res.body.message).toBe(inventado.body.message);
    }
  }

  it('un enlace válido da acceso a la vista, el pago, las propuestas y el recibo', async () => {
    for (const [puerta, ruta] of Object.entries(rutas(TOKEN))) {
      const res = await enA().get(ruta);
      expect([puerta, res.status]).toEqual([puerta, 200]);
    }
  });

  it('un enlace vencido da 404 en todas las puertas', async () => {
    await prisma.moto.update({
      where: { id: motoId },
      data: enlaceDePrueba(TOKEN, new Date(Date.now() - 1000)),
    });

    await esperarSinAcceso(enA, TOKEN);
  });

  it('un enlace vencido tampoco deja subir el comprobante de pago', async () => {
    await prisma.moto.update({
      where: { id: motoId },
      data: enlaceDePrueba(TOKEN, new Date(Date.now() - 1000)),
    });

    await enA()
      .put(`${rutas(TOKEN).pago}/comprobante`)
      .attach('comprobante', Buffer.from('x'), 'c.png')
      .expect(404);
  });

  it('un enlace revocado da 404 en todas las puertas', async () => {
    await prisma.moto.update({
      where: { id: motoId },
      data: { enlaceHash: null, enlaceVenceEn: null },
    });

    await esperarSinAcceso(enA, TOKEN);
  });

  it('el enlace de otro taller da 404 en el subdominio ajeno y sirve en el propio', async () => {
    await esperarSinAcceso(enB, TOKEN);
    await enA().get(rutas(TOKEN).vista).expect(200);
  });

  it('una moto sin vencimiento no sirve aunque tenga hash', async () => {
    await prisma.moto.update({ where: { id: motoId }, data: { enlaceVenceEn: null } });

    await esperarSinAcceso(enA, TOKEN);
  });

  it('generar un enlace nuevo invalida el anterior y vale 90 días', async () => {
    const res = await enA()
      .post(`/motos/${motoId}/enlace`)
      .set('Authorization', a.recepcion.token)
      .expect(200);

    expect(res.body.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    await esperarSinAcceso(enA, TOKEN);
    await enA().get(rutas(res.body.token).vista).expect(200);
    const moto = await prisma.moto.findUniqueOrThrow({ where: { id: motoId } });
    expect(moto.enlaceHash).toBe(hashDeTokenEnlace(res.body.token));
    const dias = (moto.enlaceVenceEn!.getTime() - Date.now()) / DIA_MS;
    expect(dias).toBeGreaterThan(89.9);
    expect(dias).toBeLessThanOrEqual(90);
  });

  it('la base no guarda el token en claro', async () => {
    const res = await enA()
      .post(`/motos/${motoId}/enlace`)
      .set('Authorization', a.admin.token)
      .expect(200);

    const columnas = await prisma.$queryRaw<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns WHERE table_name = 'moto'`;
    expect(columnas.map((c) => c.column_name)).not.toContain('enlace_token');
    const filas = await prisma.$queryRaw<{ fila: string }[]>`
      SELECT moto::text AS fila FROM moto WHERE id = ${motoId}::uuid`;
    expect(filas[0]?.fila).not.toContain(res.body.token);
  });

  it('solo el personal del taller genera el enlace', async () => {
    const ruta = `/motos/${motoId}/enlace`;
    await enA().post(ruta).set('Authorization', a.cliente.token).expect(403);
    await enA().post(ruta).set('Authorization', a.mecanico.token).expect(403);
    await enA().post(ruta).expect(401);
    // Personal de otro taller: el token trae su taller y el guard lo rechaza aquí.
    const rechazado = await enA().post(ruta).set('Authorization', b.admin.token);
    expect([401, 403]).toContain(rechazado.status);
    // Un cliente de otro taller con la misma moto en la mano tampoco.
    const otro = await crearCliente(prisma, b.tallerId, 'otro@vence-b.example');
    const tokenOtro = await firmarToken({
      id: otro.usuarioId,
      rol: 'CLIENTE',
      tallerId: b.tallerId,
    });
    expect([401, 403]).toContain((await enA().post(ruta).set('Authorization', tokenOtro)).status);
    const moto = await prisma.moto.findUniqueOrThrow({ where: { id: motoId } });
    expect(moto.enlaceHash).toBe(hashDeTokenEnlace(TOKEN));
  });

  it('el personal de otro taller no puede generar el enlace de una moto ajena desde su subdominio', async () => {
    await enB().post(`/motos/${motoId}/enlace`).set('Authorization', b.admin.token).expect(404);
    const moto = await prisma.moto.findUniqueOrThrow({ where: { id: motoId } });
    expect(moto.enlaceHash).toBe(hashDeTokenEnlace(TOKEN));
  });

  it('la ruta que mostraba el enlace ya existente no existe', async () => {
    await enA().get(`/motos/${motoId}/enlace`).set('Authorization', a.admin.token).expect(404);
  });

  it('los enlaces migrados (hash de SQL, 30 días de gracia) siguen sirviendo y luego vencen', async () => {
    // Misma expresión que usa la migración sobre los tokens en claro que había.
    await prisma.$executeRaw`
      UPDATE moto
      SET enlace_hash = encode(sha256(convert_to(${TOKEN}, 'UTF8')), 'hex'),
          enlace_vence_en = (now() AT TIME ZONE 'UTC') + interval '30 days'
      WHERE id = ${motoId}::uuid`;

    for (const [puerta, ruta] of Object.entries(rutas(TOKEN))) {
      const res = await enA().get(ruta);
      expect([puerta, res.status]).toEqual([puerta, 200]);
    }

    await prisma.$executeRaw`
      UPDATE moto SET enlace_vence_en = (now() AT TIME ZONE 'UTC') - interval '1 second' WHERE id = ${motoId}::uuid`;
    await esperarSinAcceso(enA, TOKEN);
  });
});
