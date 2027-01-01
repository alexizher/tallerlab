import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { hash } from '@node-rs/argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { crearTallerDePrueba } from './apoyo/taller-de-prueba.js';

const RUTA = '/plataforma/admin';
const COBROS = 12;
const dia = (n: number) => new Date(Date.UTC(2026, 10, n, 15));

describe('Historial de un taller en el panel (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let token: string;
  let tallerId: string;
  let ajeno: string;
  let tokenDelTaller: string;

  const pedir = (lista: string, consulta: object = {}, id = tallerId) =>
    request(app.getHttpServer())
      .get(`${RUTA}/talleres/${id}/historial/${lista}`)
      .query(consulta)
      .set('Authorization', token);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication<NestExpressApplication>({ logger: ['error'] });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);

    const taller = await crearTallerDePrueba(prisma, 'historial-a');
    const otro = await crearTallerDePrueba(prisma, 'historial-b');
    [tallerId, ajeno, tokenDelTaller] = [taller.tallerId, otro.tallerId, taller.admin.token];
    const password = 'Acceso-de-prueba-2026';
    const email = 'historial@panel.tallerlab.test';
    const hashPassword = await hash(password);
    const operadora = await prisma.usuario.upsert({
      where: { email },
      create: { email, superadmin: true, hashPassword },
      update: { activo: true, superadmin: true, hashPassword },
    });
    const sesion = await request(app.getHttpServer())
      .post(`${RUTA}/sesion`)
      .send({ email, password })
      .expect(200);
    token = `Bearer ${sesion.body.accessToken}`;

    for (const id of [tallerId, ajeno]) {
      await prisma.cobro.deleteMany({ where: { tallerId: id } });
      await prisma.avisoSuscripcion.deleteMany({ where: { tallerId: id } });
      await prisma.auditoria.deleteMany({ where: { tallerId: id } });
    }
    const cobro = (id: string, n: number) => ({
      tallerId: id,
      estado: 'RECHAZADO' as const,
      plan: 'TALLER' as const,
      valorCop: 5000,
      bill: `HISTORIAL-${id}-${n}`,
      intento: n,
      periodoInicio: dia(1),
      periodoFin: dia(30),
      creadoEn: dia(n),
    });
    await prisma.cobro.createMany({
      data: Array.from({ length: COBROS }, (_, i) => cobro(tallerId, i + 1)),
    });
    await prisma.cobro.create({ data: cobro(ajeno, 1) });
    await prisma.auditoria.createMany({
      data: Array.from({ length: COBROS }, (_, i) => ({
        tallerId,
        usuarioId: operadora.id,
        entidad: 'taller',
        entidadId: tallerId,
        accion: 'PLATAFORMA_CAMBIAR_PRECIO',
        datos: { motivo: `Cambio ${i + 1}` },
        creadoEn: dia(i + 1),
      })),
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('reparte los cobros en páginas, del más reciente al más antiguo y solo los del taller', async () => {
    const { body: primera } = await pedir('cobros').expect(200);
    expect(primera).toMatchObject({ pagina: 1, total: COBROS, porPagina: 10 });
    expect(primera.filas).toHaveLength(10);
    expect(primera.filas[0].bill).toBe(`HISTORIAL-${tallerId}-12`);

    const { body: segunda } = await pedir('cobros', { pagina: 2 }).expect(200);
    expect(segunda.filas.map((c: { bill: string }) => c.bill)).toEqual([
      `HISTORIAL-${tallerId}-2`,
      `HISTORIAL-${tallerId}-1`,
    ]);
    const { body: vacia } = await pedir('cobros', { pagina: 9 }).expect(200);
    expect(vacia).toMatchObject({ total: COBROS, filas: [] });
  });

  it('junta en una fila los canales de un mismo aviso y conserva el total entre páginas', async () => {
    const cobros = await prisma.cobro.findMany({
      where: { tallerId },
      orderBy: { creadoEn: 'asc' },
    });
    await prisma.avisoCobro.createMany({
      data: cobros.flatMap(({ id }, i) =>
        ['TALLER', 'TELEGRAM'].map((canal) => ({
          cobroId: id,
          tipo: 'FALLO',
          canal,
          enviadoEn: dia(i + 1),
        })),
      ),
    });
    await prisma.avisoSuscripcion.createMany({
      data: [
        { tallerId, tipo: 'PRUEBA_1_DIA', enviadoEn: dia(20) },
        { tallerId, tipo: 'TELEGRAM:PRUEBA_1_DIA', enviadoEn: dia(20) },
        { tallerId, tipo: 'SOLO_LECTURA', enviadoEn: dia(21) },
      ],
    });

    const { body: primera } = await pedir('avisos').expect(200);
    expect(primera.total).toBe(COBROS + 2);
    expect(primera.filas).toHaveLength(10);
    expect(primera.filas.slice(0, 3)).toEqual([
      {
        tipo: 'SOLO_LECTURA',
        bill: null,
        canales: ['TALLER'],
        enviadoEn: dia(21).toISOString(),
      },
      {
        tipo: 'PRUEBA_1_DIA',
        bill: null,
        canales: ['TALLER', 'TELEGRAM'],
        enviadoEn: dia(20).toISOString(),
      },
      {
        tipo: 'FALLO',
        bill: `HISTORIAL-${tallerId}-12`,
        canales: ['TALLER', 'TELEGRAM'],
        enviadoEn: dia(12).toISOString(),
      },
    ]);
    const { body: segunda } = await pedir('avisos', { pagina: 2 }).expect(200);
    expect(segunda.filas).toHaveLength(4);
    const { body: sinAvisos } = await pedir('avisos', {}, ajeno).expect(200);
    expect(sinAvisos).toMatchObject({ total: 0, filas: [] });
  });

  it('reparte en páginas los cambios hechos desde el panel', async () => {
    const { body } = await pedir('cambios', { pagina: 2 }).expect(200);
    expect(body).toMatchObject({ total: COBROS, pagina: 2 });
    expect(body.filas.map((c: { motivo: string }) => c.motivo)).toEqual(['Cambio 2', 'Cambio 1']);
    expect(body.filas[0]).toMatchObject({ actor: 'historial@panel.tallerlab.test' });
  });

  it.each(['cobros', 'avisos', 'cambios'])(
    'protege %s: exige sesión del panel, un taller existente y una página válida',
    async (lista) => {
      const ruta = `${RUTA}/talleres/${tallerId}/historial/${lista}`;
      await request(app.getHttpServer()).get(ruta).expect(401);
      await request(app.getHttpServer()).get(ruta).set('Authorization', tokenDelTaller).expect(401);
      await pedir(lista, {}, '00000000-0000-4000-8000-000000000000').expect(404);
      await pedir(lista, { pagina: 0 }).expect(400);
      await pedir(lista, { otro: 'x' }).expect(400);
    },
  );
});
