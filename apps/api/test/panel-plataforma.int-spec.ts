import { hash } from '@node-rs/argon2';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { RELOJ } from '../src/shared/domain/index.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba, firmarToken } from './apoyo/taller-de-prueba.js';

const ahora = new Date('2026-12-21T17:00:00Z');
const ruta = '/plataforma/admin';

describe('Panel de plataforma (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RELOJ)
      .useValue({ ahora: () => ahora })
      .compile();
    app = mod.createNestApplication<NestExpressApplication>({ logger: ['error'] });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('separa la sesión de plataforma e informa sobre los talleres sin exponer datos de la tarjeta', async () => {
    const a = await crearTallerDePrueba(prisma, 'panel-taller-a');
    const b = await crearTallerDePrueba(prisma, 'panel-taller-b');
    await prisma.auditoria.deleteMany({
      where: { tallerId: a.tallerId, accion: { startsWith: 'PLATAFORMA_' } },
    });
    const password = 'Acceso-de-prueba-2026';
    const hashPassword = await hash(password);
    const email = 'operadora@panel.tallerlab.test';
    const operadora = await prisma.usuario.upsert({
      where: { email },
      create: { email, superadmin: true, hashPassword },
      update: { activo: true, superadmin: true, hashPassword },
    });
    await prisma.usuario.update({ where: { id: a.admin.id }, data: { hashPassword } });
    const pruebaHasta = new Date('2026-12-28T17:00:00Z');
    await prisma.taller.update({
      where: { id: a.tallerId },
      data: {
        estado: 'PRUEBA',
        exentoCobro: false,
        gratisHasta: null,
        precioMensualEspecialCop: null,
        pruebaHasta,
        modoAcceso: 'AUTOMATICO',
      },
    });
    await prisma.taller.update({
      where: { id: b.tallerId },
      data: { estado: 'ACTIVO', exentoCobro: false, pruebaHasta: null, modoAcceso: 'AUTOMATICO' },
    });
    await prisma.cobro.deleteMany({ where: { tallerId: b.tallerId } });
    await prisma.avisoSuscripcion.deleteMany({ where: { tallerId: b.tallerId } });
    const cobro = await prisma.cobro.create({
      data: {
        tallerId: b.tallerId,
        estado: 'APROBADO',
        plan: 'PRO',
        valorCop: 199000,
        bill: 'PANEL-B-DICIEMBRE',
        refPagoSim: 'ref-interna-panel',
        intento: 1,
        aplicadoEn: ahora,
        periodoInicio: new Date('2026-12-18T17:00:00Z'),
        periodoFin: new Date('2027-01-18T17:00:00Z'),
      },
    });
    await prisma.periodoPagado.create({
      data: {
        tallerId: b.tallerId,
        cobroId: cobro.id,
        inicio: cobro.periodoInicio,
        fin: cobro.periodoFin,
        plan: cobro.plan,
      },
    });
    await prisma.avisoSuscripcion.create({
      data: { tallerId: b.tallerId, tipo: 'PRUEBA_1_DIA', enviadoEn: ahora },
    });

    await http().get(`${ruta}/talleres`).expect(401);
    await http().get(`${ruta}/talleres`).set('Authorization', a.admin.token).expect(401);
    const soporteEnTaller = await firmarToken({
      id: operadora.id,
      rol: 'SUPERADMIN',
      tallerId: a.tallerId,
    });
    await http().get(`${ruta}/talleres`).set('Authorization', soporteEnTaller).expect(401);
    await http()
      .post(`${ruta}/sesion`)
      .send({ email: 'admin@panel-taller-a.example', password })
      .expect(401);

    const { body: sesion } = await http()
      .post(`${ruta}/sesion`)
      .send({ email, password })
      .expect(200);
    expect(sesion.rol).toBe('ADMIN_PLATAFORMA');
    const token = `Bearer ${sesion.accessToken}`;
    await conTaller(app.getHttpServer(), a.slug)
      .get('/usuarios/personal')
      .set('Authorization', token)
      .expect(401);
    const { body: lista } = await http()
      .get(`${ruta}/talleres`)
      .query({ buscar: 'panel-taller', estado: 'PRUEBA' })
      .set('Authorization', token)
      .expect(200);
    expect(lista.talleres).toEqual([
      expect.objectContaining({
        slug: a.slug,
        estado: 'PRUEBA',
        pruebaHasta: pruebaHasta.toISOString(),
      }),
    ]);
    expect(lista.resumen.ingresosMesCop).toBeGreaterThanOrEqual(199000);
    const { body: detalle } = await http()
      .get(`${ruta}/talleres/${b.tallerId}`)
      .set('Authorization', token)
      .expect(200);
    expect(detalle).toMatchObject({
      taller: { slug: b.slug, estado: 'ACTIVO', ultimoPago: ahora.toISOString() },
    });
    const historial = `${ruta}/talleres/${b.tallerId}/historial`;
    const { body: cobros } = await http()
      .get(`${historial}/cobros`)
      .set('Authorization', token)
      .expect(200);
    expect(cobros).toMatchObject({
      total: 1,
      filas: [{ bill: cobro.bill, valorCop: cobro.valorCop }],
    });
    expect(cobros.filas[0]).not.toHaveProperty('refPagoSim');
    expect(
      await prisma.auditoria.count({
        where: { usuarioId: operadora.id, accion: 'LOGIN_PLATAFORMA' },
      }),
    ).toBeGreaterThan(0);
    const acciones = `${ruta}/talleres/${a.tallerId}/acciones`;
    const motivo = 'Solicitud de soporte';
    await http()
      .post(acciones)
      .set('Authorization', a.admin.token)
      .send({ tipo: 'AMPLIAR_PRUEBA', dias: 4, motivo })
      .expect(401);
    const { body: efecto } = await http()
      .post(acciones)
      .set('Authorization', token)
      .send({ tipo: 'AMPLIAR_PRUEBA', dias: 4, motivo })
      .expect(200);
    expect(efecto.taller.pruebaHasta).toBe('2027-01-01T17:00:00.000Z');
    await prisma.taller.update({
      where: { id: a.tallerId },
      data: { pruebaHasta: new Date('2026-12-20T17:00:00Z') },
    });
    const { body: reactivada } = await http()
      .post(acciones)
      .set('Authorization', token)
      .send({ tipo: 'REACTIVAR_PRUEBA', dias: 2, motivo })
      .expect(200);
    expect(reactivada.taller.pruebaHasta).toBe('2026-12-23T17:00:00.000Z');
    await http()
      .post(acciones)
      .set('Authorization', token)
      .send({ tipo: 'CAMBIAR_ACCESO', modo: 'SOLO_LECTURA', motivo })
      .expect(200)
      .expect(({ body }) => expect(body.taller.estado).toBe('SOLO_LECTURA'));
    await conTaller(app.getHttpServer(), a.slug)
      .post('/bahias')
      .set('Authorization', a.admin.token)
      .send({ nombre: 'Bahía Panel' })
      .expect(403);
    await http()
      .post(acciones)
      .set('Authorization', token)
      .send({ tipo: 'CAMBIAR_ACCESO', modo: 'AUTOMATICO', motivo })
      .expect(200)
      .expect(({ body }) => expect(body.taller.estado).toBe('PRUEBA'));
    expect(
      await prisma.auditoria.count({
        where: {
          tallerId: a.tallerId,
          usuarioId: operadora.id,
          entidad: 'taller',
          accion: { startsWith: 'PLATAFORMA_' },
        },
      }),
    ).toBe(4);
    const plan = 'PRO';
    await http()
      .post(acciones)
      .set('Authorization', token)
      .send({ tipo: 'TERMINAR_PRUEBA', motivo })
      .expect(200)
      .expect(({ body }) => expect(body.taller.estado).toBe('SOLO_LECTURA'));
    await http()
      .post(acciones)
      .set('Authorization', token)
      .send({ tipo: 'INICIAR_PRUEBA', dias: 7, plan, motivo })
      .expect(200)
      .expect(({ body }) =>
        expect(body.taller).toMatchObject({
          estado: 'PRUEBA',
          plan,
          pruebaHasta: '2026-12-28T17:00:00.000Z',
        }),
      );
    await http()
      .post(acciones)
      .set('Authorization', token)
      .send({ tipo: 'CAMBIAR_PRECIO', valorCop: 159_000, motivo })
      .expect(200)
      .expect(({ body }) => expect(body.precioMensualEspecialCop).toBe(159_000));
    await http()
      .post(acciones)
      .set('Authorization', token)
      .send({ tipo: 'CONCEDER_GRATUIDAD', hasta: null, motivo })
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          exentoCobro: true,
          taller: { estado: 'ACTIVO', proximoCobro: null },
        }),
      );
    await http()
      .post(acciones)
      .set('Authorization', token)
      .send({ tipo: 'RETIRAR_GRATUIDAD', motivo })
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          exentoCobro: false,
          taller: { estado: 'PRUEBA' },
          intervenciones: expect.arrayContaining([
            expect.objectContaining({ accion: 'RETIRAR_GRATUIDAD', motivo }),
            expect.objectContaining({ accion: 'CONCEDER_GRATUIDAD', motivo }),
          ]),
        }),
      );
    await prisma.usuario.update({ where: { id: operadora.id }, data: { superadmin: false } });
    await http().get(`${ruta}/talleres`).set('Authorization', token).expect(401);
  });

  describe('sesión que sobrevive a una recarga', () => {
    const password = 'Acceso-de-prueba-2026';
    const email = 'recarga@panel.tallerlab.test';
    let id: string;

    beforeEach(async () => {
      const datos = { activo: true, superadmin: true, hashPassword: await hash(password) };
      const cuenta = await prisma.usuario.upsert({
        where: { email },
        create: { email, ...datos },
        update: datos,
      });
      id = cuenta.id;
    });

    // Una dirección por ingreso: el límite de intentos cuenta por IP.
    let ingresos = 0;
    async function entrar() {
      const respuesta = await http()
        .post(`${ruta}/sesion`)
        .set('X-Forwarded-For', `10.0.9.${++ingresos}`)
        .send({ email, password })
        .expect(200);
      const galleta = String(respuesta.headers['set-cookie']?.[0]);
      return { galleta, cookie: galleta.split(';')[0]!, cuerpo: respuesta.body };
    }
    const renovar = (cookie: string) => http().post(`${ruta}/sesion/renovar`).set('Cookie', cookie);

    it('la cookie da un acceso nuevo, y solo la lee el servidor', async () => {
      const { galleta, cookie, cuerpo } = await entrar();

      expect(galleta).toMatch(/HttpOnly/);
      expect(galleta).toMatch(/SameSite=Strict/);
      expect(galleta).toMatch(/Max-Age=43200/);
      expect(Object.keys(cuerpo).sort()).toEqual(['accessToken', 'rol']);

      const { body } = await renovar(cookie).expect(200);
      await http()
        .get(`${ruta}/talleres`)
        .set('Authorization', `Bearer ${body.accessToken}`)
        .expect(200);
    });

    it('la cookie no sirve como acceso ni el acceso como cookie', async () => {
      const { cookie, cuerpo } = await entrar();
      const [nombre, recuerdo] = cookie.split('=');

      await http().get(`${ruta}/talleres`).set('Authorization', `Bearer ${recuerdo}`).expect(401);
      await renovar(`${nombre}=${cuerpo.accessToken}`).expect(401);
      await http().post(`${ruta}/sesion/renovar`).expect(401);
    });

    it.each([
      ['cambia la contraseña', async () => ({ hashPassword: await hash('Otra-clave-2026') })],
      ['se desactiva la cuenta', async () => ({ activo: false })],
      ['deja de ser superadministración', async () => ({ superadmin: false })],
    ])('no renueva si %s, y borra la cookie', async (_caso, cambio) => {
      const { cookie } = await entrar();
      await prisma.usuario.update({ where: { id }, data: await cambio() });

      const { headers } = await renovar(cookie).expect(401);

      expect(String(headers['set-cookie'])).toMatch(/Expires=Thu, 01 Jan 1970/);
    });

    it('salir cierra la sesión en el servidor: una copia de la cookie ya no sirve', async () => {
      const { cookie } = await entrar();
      const otra = await entrar();

      const { headers } = await http()
        .post(`${ruta}/sesion/salir`)
        .set('Cookie', cookie)
        .expect(204);

      expect(String(headers['set-cookie'])).toMatch(/Expires=Thu, 01 Jan 1970/);
      await renovar(cookie).expect(401);
      await renovar(otra.cookie).expect(200);
    });

    it('no renueva una sesión vencida', async () => {
      const { cookie } = await entrar();
      await prisma.sesionPlataforma.updateMany({
        where: { usuarioId: id },
        data: { expiraEn: ahora },
      });
      await renovar(cookie).expect(401);
    });
  });
});
