import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  type ModeloSugerido,
  motorizacionValida,
  type VehiculosAtendidos,
} from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba, type TallerDePrueba } from './apoyo/taller-de-prueba.js';

const LAGOS = { marca: 'Ribera', modelo: 'Lagos', anio: 2020, cilindraje: 1598, kmActual: 50_000 };
const KMAX = { marca: 'Kuntur', modelo: 'KMAX', anio: 2024, cilindraje: 155, kmActual: 1000 };

describe('Carros y motos según el taller (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let taller: TallerDePrueba;
  let otro: TallerDePrueba;
  const en = (t: TallerDePrueba) => conTaller(app.getHttpServer(), t.slug);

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
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, configuracion_taller, catalogo_partes CASCADE`;
    taller = await crearTallerDePrueba(prisma, 'taller-vehiculos-a');
    otro = await crearTallerDePrueba(prisma, 'taller-vehiculos-b');
  });

  const configurar = (vehiculos: string, t = taller) =>
    en(t).patch('/configuracion').set('Authorization', t.admin.token).send({ vehiculos });
  const registrar = (placa: string, datos: object, t = taller) =>
    en(t)
      .post(`/clientes/${t.cliente.clienteId}/motos`)
      .set('Authorization', t.recepcion.token)
      .send({ placa, ...datos });

  it('sin configurar, el taller recibe motos y rechaza carros', async () => {
    await registrar('ABC12D', KMAX).expect(201);
    const r = await registrar('ABC123', LAGOS).expect(400);

    expect(r.body.message).toMatch(/no atiende ese tipo de vehículo/);
    expect(await prisma.moto.count()).toBe(1);
  });

  it.each<[VehiculosAtendidos, number, number]>([
    ['MOTOS', 201, 400],
    ['CARROS', 400, 201],
    ['AMBOS', 201, 201],
  ])('un taller de %s responde %i a la moto y %i al carro', async (vehiculos, moto, carro) => {
    const guardada = await configurar(vehiculos).expect(200);
    expect(guardada.body.vehiculos).toBe(vehiculos);

    await registrar('ABC12D', KMAX).expect(moto);
    await registrar('abc 123', LAGOS).expect(carro);
  });

  it('la elección es de cada taller y la página pública la muestra', async () => {
    await configurar('CARROS').expect(200);

    const propia = await en(taller).get('/configuracion/vitrina').expect(200);
    const ajena = await en(otro).get('/configuracion/vitrina').expect(200);
    expect(propia.body.vehiculos).toBe('CARROS');
    expect(ajena.body.vehiculos).toBe('MOTOS');
    await registrar('ABC123', LAGOS, otro).expect(400);
  });

  it('rechaza una opción que no existe y a quien no administra', async () => {
    await configurar('CAMIONES').expect(400);
    await en(taller)
      .patch('/configuracion')
      .set('Authorization', taller.recepcion.token)
      .send({ vehiculos: 'AMBOS' })
      .expect(403);
  });

  it('el cilindraje se valida según el tipo, también al editar', async () => {
    await configurar('AMBOS').expect(200);
    await registrar('ABC12D', { ...KMAX, cilindraje: 4000 }).expect(400);
    await registrar('ABC123', { ...LAGOS, cilindraje: 155 }).expect(400);
    const { body } = await registrar('ABC123', { ...LAGOS, cilindraje: 4000 }).expect(201);

    const editar = (cilindraje: number) =>
      en(taller)
        .patch(`/motos/${body.id}`)
        .set('Authorization', taller.recepcion.token)
        .send({ cilindraje });
    await editar(4600).expect(200);
    await editar(155).expect(400);
  });

  it('un eléctrico se registra sin cilindraje; los demás lo necesitan', async () => {
    await configurar('AMBOS').expect(200);
    const delfin = { ...LAGOS, marca: 'BXD', modelo: 'Delfin', motor: 'ELECTRICO' };
    await registrar('ABC123', delfin).expect(400);
    const { body } = await registrar('ABC123', { ...delfin, cilindraje: null }).expect(201);
    expect(body).toMatchObject({ motor: 'ELECTRICO', cilindraje: null });

    await registrar('ABC124', { ...LAGOS, cilindraje: null }).expect(400);
    await registrar('ABC125', { ...LAGOS, motor: 'HIBRIDO', cilindraje: null }).expect(400);
    await registrar('ABC126', { ...LAGOS, motor: 'HIBRIDO', cilindraje: 1798 }).expect(201);
    await registrar('ABC12D', { ...KMAX, motor: 'ELECTRICO', cilindraje: null }).expect(201);
  });

  it('al editar, motor y cilindraje se validan juntos aunque llegue solo uno', async () => {
    const { body } = await registrar('ABC12D', KMAX).expect(201);
    expect(body.motor).toBeNull();
    const editar = (cambios: object) =>
      en(taller)
        .patch(`/motos/${body.id}`)
        .set('Authorization', taller.recepcion.token)
        .send(cambios);

    await editar({ motor: 'GASOLINA' }).expect(200);
    await editar({ motor: 'ELECTRICO' }).expect(400);
    const electrica = await editar({ motor: 'ELECTRICO', cilindraje: null }).expect(200);
    expect(electrica.body).toMatchObject({ motor: 'ELECTRICO', cilindraje: null });
    await editar({ kmActual: 2000 }).expect(200);
    await editar({ cilindraje: 155 }).expect(400);
  });

  it('un carro ya registrado se busca y se edita aunque el taller vuelva a solo motos', async () => {
    await configurar('AMBOS').expect(200);
    const { body } = await registrar('ABC123', LAGOS).expect(201);
    await configurar('MOTOS').expect(200);

    const buscado = await en(taller)
      .get('/motos/buscar?placa=abc-123')
      .set('Authorization', taller.recepcion.token)
      .expect(200);
    expect(buscado.body.id).toBe(body.id);
    await en(taller)
      .patch(`/motos/${body.id}`)
      .set('Authorization', taller.recepcion.token)
      .send({ kmActual: 51_000 })
      .expect(200);
  });

  it('los modelos sugeridos dicen de qué tipo son, incluidos los que registró el taller', async () => {
    await configurar('AMBOS').expect(200);
    await registrar('ABC123', { ...LAGOS, modelo: 'Prototipo' }).expect(201);

    const { body } = await en(taller)
      .get('/motos/modelos')
      .set('Authorization', taller.recepcion.token)
      .expect(200);
    const modelos = body as ModeloSugerido[];
    expect(modelos).toContainEqual({
      tipo: 'CARRO',
      marca: 'Ribera',
      modelo: 'Prototipo',
      motor: null,
      cilindraje: 1598,
      otrosCilindrajes: [],
      frecuencia: 0,
    });
    expect(modelos).toContainEqual({
      tipo: 'MOTO',
      marca: 'Kuntur',
      modelo: 'KMAX 155',
      motor: 'GASOLINA',
      cilindraje: 155,
      otrosCilindrajes: [],
      frecuencia: 0,
    });
    expect(modelos.filter((m) => m.tipo === 'CARRO').length).toBeGreaterThan(20);
  });

  it('sin cuenta se ven los carros comunes con sus versiones, pero no lo que registró el taller', async () => {
    await configurar('AMBOS').expect(200);
    await registrar('ABC123', { ...LAGOS, modelo: 'Prototipo Privado' }).expect(201);

    const { body } = await en(taller).get('/motos/modelos/publicos').expect(200);
    const modelos = body as ModeloSugerido[];
    expect(modelos).toContainEqual(
      expect.objectContaining({
        tipo: 'CARRO',
        marca: 'Kora',
        modelo: 'Pica Vibrant',
        motor: 'GASOLINA',
        cilindraje: 1248,
      }),
    );
    expect(modelos.find((m) => m.marca === 'Kora' && m.modelo === 'Pica')).toMatchObject({
      cilindraje: 1248,
      otrosCilindrajes: [998],
    });
    expect(modelos.some((m) => m.modelo === 'Prototipo Privado')).toBe(false);
    for (const m of modelos.filter(({ tipo }) => tipo === 'CARRO'))
      expect(motorizacionValida(m.tipo, m), `${m.marca} ${m.modelo}`).toBe(true);
  });

  it('un carro no recibe fichas ni catálogos de motos de su misma marca', async () => {
    await configurar('AMBOS').expect(200);
    await prisma.catalogoPartes.create({
      data: { marca: 'MXT', modelo: 'BRS 125', archivo: 'brs.pdf' },
    });
    const datos = { ...LAGOS, marca: 'MXT', modelo: 'BRS 125' };
    const carro = await registrar('ABC123', datos).expect(201);
    const moto = await registrar('ABC12D', { ...datos, cilindraje: 125 }).expect(201);

    const pedir = async (ruta: string, motoId: string) =>
      (
        await en(taller)
          .get(`${ruta}?motoId=${motoId}`)
          .set('Authorization', taller.mecanico.token)
          .expect(200)
      ).body as unknown[];
    expect(await pedir('/catalogos/fichas/moto', carro.body.id)).toEqual([]);
    expect(await pedir('/catalogos', carro.body.id)).toEqual([]);
    expect(await pedir('/catalogos/fichas/moto', moto.body.id)).not.toHaveLength(0);
    expect(await pedir('/catalogos', moto.body.id)).toHaveLength(1);
  });

  it('un carro recibe su ficha con las piezas para cotizar y no admite kit de arrastre', async () => {
    await configurar('CARROS').expect(200);
    const datos = { ...LAGOS, marca: 'Kora', modelo: 'Pica Vibrant', anio: 2022 };
    const carro = await registrar('ABC123', { ...datos, cilindraje: 1248 }).expect(201);

    const { body } = await en(taller)
      .get(`/catalogos/fichas/moto?motoId=${carro.body.id}`)
      .set('Authorization', taller.mecanico.token)
      .expect(200);
    expect(body).toEqual([expect.objectContaining({ tipo: 'CARRO', modelo: 'Pica 1.2' })]);

    await en(taller)
      .put('/catalogos/fichas/kora-pica-1-2/kit')
      .set('Authorization', taller.mecanico.token)
      .send({ paso: '520', eslabones: 120, pinon: 15, corona: 40 })
      .expect(404);
    await en(taller)
      .get('/catalogos/fichas/kora-pica-1-2')
      .set('Authorization', taller.mecanico.token)
      .expect(200);
  });
});
