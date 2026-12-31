import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, tallerId } from './apoyo/taller-de-prueba.js';

describe('Catálogos de partes (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let mecanico: string;
  let cliente: string;
  let motoId: string;
  let ktz150: string;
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
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, repuesto, catalogo_partes, kit_arrastre_taller CASCADE`;
    const tokens = app.get(TokenAcceso);
    const m = await prisma.usuario.create({
      data: { email: 'm@t.example', membresias: { create: { tallerId, rol: 'MECANICO' } } },
    });
    mecanico = `Bearer ${await tokens.firmar({ id: m.id, rol: 'MECANICO', tallerId })}`;
    const u = await prisma.usuario.create({
      data: {
        email: 'c@t.example',
        clientes: { create: { tallerId, nombre: 'Ana', aceptaTratamientoDatosEn: new Date() } },
      },
      include: { clientes: true },
    });
    cliente = `Bearer ${await tokens.firmar({ id: u.id, rol: 'CLIENTE', tallerId })}`;
    motoId = (
      await prisma.moto.create({
        data: {
          tallerId,
          clienteId: u.clientes[0]!.id,
          placa: 'ABC12D',
          marca: 'Kuntur',
          modelo: 'KTZ 150',
          anio: 2020,
          cilindraje: 150,
          kmActual: 1,
          kmActualEn: new Date(),
        },
      })
    ).id;
    await prisma.catalogoPartes.create({
      data: { marca: 'Kuntur', modelo: 'KMAX 2016', archivo: 'kmax.pdf' },
    });
    ktz150 = (
      await prisma.catalogoPartes.create({
        data: {
          marca: 'Kuntur',
          modelo: 'KTZ150 2019',
          archivo: 'ktz.pdf',
          piezas: {
            createMany: {
              data: [
                ['CULATA', '1', '1S7-E2111-00', 'VALVULA DE ADMISION', 2],
                ['CULATA', '2', '93306-906Y0', 'COJINETE', 1],
                ['RUEDA TRASERA', '1', '94111-17809', 'NEUMATICO', 1],
              ].map(([sistema, ref, codigo, descripcion, cantidad], orden) => ({
                sistema: String(sistema),
                ref: String(ref),
                codigo: String(codigo),
                codigoNormal: String(codigo).replace(/-/g, ''),
                descripcion: String(descripcion),
                cantidad: Number(cantidad),
                orden,
              })),
            },
          },
        },
      })
    ).id;
    await prisma.repuesto.create({
      data: {
        tallerId,
        sku: '1s7 e2111 00',
        nombre: 'Válvula admisión KTZ',
        precioVenta: 38000,
        stock: 4,
        vidaKm: 6000,
        vidaDias: 180,
      },
    });
  });

  it('lista los catálogos de la marca, primero el del modelo de la moto', async () => {
    const res = await http()
      .get(`/catalogos?motoId=${motoId}`)
      .set('Authorization', mecanico)
      .expect(200);

    expect(res.body.map((c: { modelo: string }) => c.modelo)).toEqual(['KTZ150 2019', 'KMAX 2016']);
    expect(res.body[0]).toMatchObject({ piezas: 3, parecido: 2 });
  });

  it('agrupa las piezas por sistema en el orden del PDF y cruza el inventario por código', async () => {
    const res = await http()
      .get(`/catalogos/${ktz150}/sistemas`)
      .set('Authorization', mecanico)
      .expect(200);

    expect(res.body.map((s: { sistema: string }) => s.sistema)).toEqual([
      'CULATA',
      'RUEDA TRASERA',
    ]);
    expect(res.body[0].piezas[0]).toEqual({
      ref: '1',
      codigo: '1S7-E2111-00',
      descripcion: 'VALVULA DE ADMISION',
      cantidad: 2,
      repuesto: {
        id: expect.any(String),
        nombre: 'Válvula admisión KTZ',
        precioVenta: 38000,
        stock: 4,
        vidaKm: 6000,
        vidaDias: 180,
      },
    });
    expect(res.body[0].piezas[1].repuesto).toBeNull();
  });

  it('da la ficha técnica del modelo de la moto y deja buscar las demás', async () => {
    const centella = await prisma.moto.update({
      where: { id: motoId },
      data: { marca: 'Centella', modelo: 'NS200 FI' },
    });

    const deLaMoto = await http()
      .get(`/catalogos/fichas/moto?motoId=${centella.id}`)
      .set('Authorization', mecanico)
      .expect(200);
    expect(deLaMoto.body[0]).toMatchObject({ marca: 'Rodar', modelo: 'Centella NS 200 FI' });
    expect(deLaMoto.body[0].datos.length).toBeGreaterThan(0);

    const piezas = await http()
      .get(`/catalogos/fichas/moto/piezas?motoId=${centella.id}`)
      .set('Authorization', mecanico)
      .expect(200);
    expect(piezas.body).toHaveLength(1);
    expect(piezas.body[0].repuestos.map((r: { nombre: string }) => r.nombre)).toContain(
      'Aceite de motor SAE 20W50',
    );
    await http()
      .get(`/catalogos/fichas/moto/piezas?motoId=${centella.id}`)
      .set('Authorization', cliente)
      .expect(403);

    const lista = await http().get('/catalogos/fichas').set('Authorization', mecanico).expect(200);
    const ns160 = lista.body.find((f: { modelo: string }) => f.modelo === 'Centella NS 160');
    expect(ns160).toEqual(expect.not.objectContaining({ datos: expect.anything() }));

    const detalle = await http()
      .get(`/catalogos/fichas/${ns160.id}`)
      .set('Authorization', mecanico)
      .expect(200);
    expect(detalle.body.modelo).toBe('Centella NS 160');
    await http().get('/catalogos/fichas/no-existe').set('Authorization', mecanico).expect(404);
  });

  it('el mecánico completa el kit de arrastre sin borrar lo que traía el manual', async () => {
    const vacio = { paso: null, eslabones: null, pinon: null, corona: null };
    const res = await http()
      .put('/catalogos/fichas/mxt-qtr-125/kit')
      .set('Authorization', mecanico)
      .send({ ...vacio, eslabones: 112 })
      .expect(200);
    expect(res.body.kitArrastre).toMatchObject({
      paso: '520',
      eslabones: 112,
      pinon: 13,
      corona: 42,
      corregidoPorTaller: true,
    });

    const ficha = await http()
      .get('/catalogos/fichas/mxt-qtr-125')
      .set('Authorization', mecanico)
      .expect(200);
    expect(ficha.body.kitArrastre.eslabones).toBe(112);

    await http()
      .put('/catalogos/fichas/mxt-qtr-125/kit')
      .set('Authorization', mecanico)
      .send({ ...vacio, paso: 'cadena' })
      .expect(400);
    await http()
      .put('/catalogos/fichas/no-existe/kit')
      .set('Authorization', mecanico)
      .send(vacio)
      .expect(404);
    await http()
      .put('/catalogos/fichas/mxt-qtr-125/kit')
      .set('Authorization', cliente)
      .send(vacio)
      .expect(403);
  });

  it('da el plan por kilometraje de un modelo escogido', async () => {
    const lista = await http().get('/catalogos/fichas').set('Authorization', mecanico).expect(200);
    const conPlan = (id: string) => lista.body.find((f: { id: string }) => f.id === id).conPlan;
    expect(conPlan('kuntur-ktz-125')).toBe(true);
    expect(conPlan('rodar-centella-ns-200')).toBe(false);

    const res = await http()
      .get('/catalogos/fichas/kuntur-ktz-125/piezas')
      .set('Authorization', mecanico)
      .expect(200);
    expect(res.body.plan[0]).toMatchObject({ km: 1000 });
    await http()
      .get('/catalogos/fichas/no-existe/piezas')
      .set('Authorization', mecanico)
      .expect(404);
  });

  it('propone para el inventario lo que usan los modelos del taller y no tiene', async () => {
    // La KTZ 150 no tiene ficha; la KTZ 125 sí.
    await prisma.moto.update({ where: { id: motoId }, data: { modelo: 'KTZ 125' } });
    const jefe = await prisma.usuario.create({
      data: { email: 'a@t.example', membresias: { create: { tallerId, rol: 'ADMIN' } } },
    });
    const admin = `Bearer ${await app.get(TokenAcceso).firmar({ id: jefe.id, rol: 'ADMIN', tallerId })}`;
    const nombres = async () => {
      const res = await http()
        .get('/catalogos/fichas/taller/piezas')
        .set('Authorization', admin)
        .expect(200);
      return res.body.map((p: { nombre: string }) => p.nombre);
    };
    expect(await nombres()).toContain('Filtro de aire');
    await prisma.repuesto.create({
      data: { tallerId, sku: 'FA', nombre: 'filtro de aire', precioVenta: 1, stock: 0 },
    });
    expect(await nombres()).not.toContain('Filtro de aire');
    await http().get('/catalogos/fichas/taller/piezas').set('Authorization', mecanico).expect(403);
  });

  it('el cliente no ve los catálogos', async () => {
    await http().get('/catalogos/fichas').set('Authorization', cliente).expect(403);
    await http().get(`/catalogos?motoId=${motoId}`).set('Authorization', cliente).expect(403);
  });
});
