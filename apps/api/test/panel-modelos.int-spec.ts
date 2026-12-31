import { hash } from '@node-rs/argon2';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { ModeloSugerido, ModelosPanel } from '@tallerlab/contracts';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba, type TallerDePrueba } from './apoyo/taller-de-prueba.js';

const ruta = '/plataforma/admin/modelos';
const MARCA = 'Marcaprueba';
const CLAVE = 'Acceso-de-prueba-2026';
/** Lo que aprueba la plataforma no viene de los datos abiertos: sin conteo ni otros motores. */
const SIN_CONTEO = { otrosCilindrajes: [], frecuencia: 0 };
const OPERADORA = 'operadora@modelos.tallerlab.test';

describe('Modelos en el panel de plataforma (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let a: TallerDePrueba;
  let b: TallerDePrueba;
  let token: string;
  let placa = 100;
  const http = () => request(app.getHttpServer());

  async function registrar(t: TallerDePrueba, modelo: string, cilindraje = 1598, letra = '') {
    const correo = `dueno${placa}@${t.slug}.example`;
    const usuario = await prisma.usuario.create({ data: { email: correo } });
    const cliente = await prisma.cliente.create({
      data: {
        tallerId: t.tallerId,
        usuarioId: usuario.id,
        nombre: 'Persona Reservada',
        aceptaTratamientoDatosEn: new Date(),
      },
    });
    const numero = letra ? `${String(placa++).slice(1)}${letra}` : String(placa++);
    return prisma.moto.create({
      data: {
        tallerId: t.tallerId,
        clienteId: cliente.id,
        placa: `MPR${numero}`,
        marca: MARCA,
        modelo,
        cilindraje,
        kmActual: 1000,
        kmActualEn: new Date(),
      },
    });
  }

  const leer = async (): Promise<ModelosPanel> =>
    (await http().get(ruta).set('Authorization', token).expect(200)).body as ModelosPanel;
  const enviar = (cuerpo: object, camino = ruta) =>
    http().post(camino).set('Authorization', token).send(cuerpo);
  const pendientes = async () => (await leer()).pendientes.filter((m) => /prueba/i.test(m.marca));
  const sugeridos = async (t: TallerDePrueba) =>
    (
      (
        await conTaller(app.getHttpServer(), t.slug)
          .get('/motos/modelos')
          .set('Authorization', t.admin.token)
          .expect(200)
      ).body as ModeloSugerido[]
    ).filter((m) => m.marca === MARCA);

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
    const hashPassword = await hash(CLAVE);
    await prisma.usuario.upsert({
      where: { email: OPERADORA },
      create: { email: OPERADORA, superadmin: true, hashPassword },
      update: { activo: true, superadmin: true, hashPassword },
    });
    const { body } = await http()
      .post('/plataforma/admin/sesion')
      .send({ email: OPERADORA, password: CLAVE })
      .expect(200);
    token = `Bearer ${(body as { accessToken: string }).accessToken}`;
  });

  beforeEach(async () => {
    const marca = { equals: MARCA, mode: 'insensitive' } as const;
    await prisma.moto.deleteMany({ where: { marca } });
    await prisma.modeloMoto.deleteMany({ where: { marca } });
    await prisma.modeloRevisado.deleteMany({ where: { marca } });
    const n = `${Date.now()}`;
    a = await crearTallerDePrueba(prisma, `modelos-a-${n}`);
    b = await crearTallerDePrueba(prisma, `modelos-b-${n}`);
    placa = 100;
  });

  afterAll(async () => {
    await app.close();
  });

  it('solo entra quien administra la plataforma', async () => {
    await http().get(ruta).expect(401);
    await http().get(ruta).set('Authorization', a.admin.token).expect(401);
    await http().post(ruta).set('Authorization', a.admin.token).send({}).expect(401);
  });

  it('agrupa lo que escribieron los talleres sin mostrar placas, clientes ni talleres', async () => {
    await registrar(a, 'Symbol');
    await registrar(a, 'Symbol');
    await registrar(b, ' symbol ', 1600);
    await registrar(b, 'Symbol', 150, 'D');

    expect(await pendientes()).toEqual([
      {
        tipo: 'CARRO',
        marca: MARCA,
        modelo: 'Symbol',
        motor: null,
        cilindraje: 1598,
        talleres: 2,
        vehiculos: 3,
      },
      {
        tipo: 'MOTO',
        marca: MARCA,
        modelo: 'Symbol',
        motor: null,
        cilindraje: 150,
        talleres: 1,
        vehiculos: 1,
      },
    ]);
  });

  it('un eléctrico llega a pendientes sin cilindraje y se puede aprobar', async () => {
    const { id } = await registrar(a, 'Voltio');
    await prisma.moto.update({ where: { id }, data: { motor: 'ELECTRICO', cilindraje: null } });
    const electrico = {
      tipo: 'CARRO',
      marca: MARCA,
      modelo: 'Voltio',
      motor: 'ELECTRICO',
      cilindraje: null,
    };
    expect(await pendientes()).toEqual([{ ...electrico, talleres: 1, vehiculos: 1 }]);

    await enviar({ ...electrico, cilindraje: 1598 }).expect(400);
    await enviar(electrico).expect(201);
    expect(await pendientes()).toEqual([]);
    expect(await sugeridos(b)).toEqual([{ ...electrico, ...SIN_CONTEO }]);
  });

  it('al aprobar un pendiente corregido sale de la lista y se sugiere en los demás talleres', async () => {
    await registrar(a, 'Simbol', 1600);
    expect(await sugeridos(b)).toEqual([]);

    const corregido = {
      tipo: 'CARRO',
      marca: MARCA,
      modelo: 'Symbol',
      motor: null,
      cilindraje: 1598,
    };
    await enviar({
      ...corregido,
      origen: { tipo: 'CARRO', marca: MARCA, modelo: 'Simbol' },
    }).expect(201);

    expect(await pendientes()).toEqual([]);
    expect(await sugeridos(b)).toEqual([{ ...corregido, ...SIN_CONTEO }]);
    const registro = await prisma.auditoria.findFirst({
      where: { accion: 'PLATAFORMA_AGREGAR_MODELO' },
      orderBy: { creadoEn: 'desc' },
    });
    expect(registro?.datos).toMatchObject({ despues: corregido });
  });

  it('si la corrección ya está en el catálogo, retira el pendiente sin cambiar el modelo', async () => {
    const symbol = { tipo: 'CARRO', marca: MARCA, modelo: 'Symbol', motor: null, cilindraje: 1598 };
    await enviar(symbol).expect(201);
    await registrar(a, 'Simbol', 1600);

    await enviar({
      ...symbol,
      cilindraje: 1600,
      origen: { tipo: 'CARRO', marca: MARCA, modelo: 'Simbol' },
    }).expect(201);

    expect(await pendientes()).toEqual([]);
    expect(await sugeridos(b)).toEqual([{ ...symbol, ...SIN_CONTEO }]);
  });

  it('un pendiente descartado no vuelve ni se sugiere a otros; quien lo escribió lo conserva', async () => {
    await registrar(a, 'Nave espacial');
    await enviar(
      { tipo: 'CARRO', marca: MARCA, modelo: 'Nave espacial' },
      `${ruta}/descartar`,
    ).expect(201);
    await registrar(a, 'NAVE  ESPACIAL');

    expect(await pendientes()).toEqual([]);
    expect(await sugeridos(b)).toEqual([]);
    expect(await sugeridos(a)).toHaveLength(1);
  });

  it('corrige y quita modelos del catálogo sin devolverlos a pendientes', async () => {
    const symbol = { tipo: 'CARRO', marca: MARCA, modelo: 'Symbol', motor: null, cilindraje: 1000 };
    await enviar(symbol).expect(201);
    await registrar(a, 'Symbol');
    const id = (await leer()).catalogo.find((m) => m.marca === MARCA)?.id;

    const nuevo = { ...symbol, modelo: 'Symbol 1.6', motor: null, cilindraje: 1598 };
    await http().put(`${ruta}/${id}`).set('Authorization', token).send(nuevo).expect(200);
    expect(await sugeridos(b)).toEqual([{ ...nuevo, ...SIN_CONTEO }]);
    expect(await pendientes()).toEqual([]);

    await http().delete(`${ruta}/${id}`).set('Authorization', token).expect(200);
    expect(await sugeridos(b)).toEqual([]);
    expect(await pendientes()).toEqual([]);
    await http().delete(`${ruta}/${id}`).set('Authorization', token).expect(404);
    await http().put(`${ruta}/${id}`).set('Authorization', token).send(nuevo).expect(404);
  });

  it('no deja repetir un modelo aunque cambien mayúsculas y espacios', async () => {
    const symbol = { tipo: 'CARRO', marca: MARCA, modelo: 'Symbol', motor: null, cilindraje: 1598 };
    await enviar(symbol).expect(201);
    await enviar({ ...symbol, modelo: 'Lagos' }).expect(201);
    await enviar({ ...symbol, marca: MARCA.toUpperCase(), modelo: ' SYMBOL ' }).expect(409);
    const lagos = (await leer()).catalogo.find((m) => m.marca === MARCA && m.modelo === 'Lagos');
    await http().put(`${ruta}/${lagos?.id}`).set('Authorization', token).send(symbol).expect(409);
    await enviar({ ...symbol, modelo: 'Otro', cilindraje: 125 }).expect(400);
  });
});
