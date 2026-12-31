import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { AccionPanelTaller } from '@tallerlab/contracts';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import {
  SESIONES_PLATAFORMA,
  type SesionesPlataforma,
} from '../src/modules/plataforma/domain/panel-plataforma.js';
import { ENVIADOR_CORREO, RELOJ } from '../src/shared/domain/index.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { PLANES_INICIALES } from './apoyo/planes.js';
import {
  conTaller,
  crearPersonal,
  crearTallerDePrueba,
  type TallerDePrueba,
} from './apoyo/taller-de-prueba.js';

const AHORA = new Date('2026-12-21T17:00:00Z');
const FIN = new Date('2027-01-10T17:00:00Z');
const RUTA = '/plataforma/admin';
const motivo = 'Solicitud de soporte';

describe('Catálogo y soporte desde el panel (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let taller: TallerDePrueba;
  let operadora: string;
  let token: string;
  const correos: { para: string; asunto: string }[] = [];
  const http = () => request(app.getHttpServer());
  const get = (ruta: string) => http().get(`${RUTA}${ruta}`).set('Authorization', token);
  const put = (ruta: string, cuerpo: object) =>
    http().put(`${RUTA}${ruta}`).set('Authorization', token).send(cuerpo);
  const accion = (cuerpo: AccionPanelTaller) =>
    http()
      .post(`${RUTA}/talleres/${taller.tallerId}/acciones`)
      .set('Authorization', token)
      .send(cuerpo);
  const enTaller = () => conTaller(app.getHttpServer(), taller.slug);

  async function restaurarCatalogo() {
    for (const plan of ['BASICO', 'TALLER', 'PRO'] as const) {
      const { funciones, ...datos } = PLANES_INICIALES[plan];
      await prisma.catalogoPlan.update({
        where: { plan },
        data: { ...datos, funciones: [...funciones] },
      });
    }
    await prisma.condicionesPrueba.updateMany({ data: { plan: 'TALLER', dias: null } });
  }

  async function periodoVigente() {
    const cobro = await prisma.cobro.create({
      data: {
        tallerId: taller.tallerId,
        estado: 'APROBADO',
        plan: 'BASICO',
        valorCop: 69_000,
        intento: 1,
        bill: `CATALOGO-${taller.tallerId}`,
        periodoInicio: new Date('2026-12-10T17:00:00Z'),
        periodoFin: FIN,
      },
    });
    const { funciones, nombre, usuarios, bahias, whatsappMes } = PLANES_INICIALES.BASICO;
    await prisma.periodoPagado.create({
      data: {
        tallerId: taller.tallerId,
        cobroId: cobro.id,
        inicio: cobro.periodoInicio,
        fin: FIN,
        plan: 'BASICO',
        condiciones: {
          plan: 'BASICO',
          nombre,
          usuarios,
          bahias,
          whatsappMes,
          funciones: [...funciones],
        },
      },
    });
  }

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RELOJ)
      .useValue({ ahora: () => AHORA })
      .overrideProvider(ENVIADOR_CORREO)
      .useValue({
        enviar: async (correo: { para: string; asunto: string }) => void correos.push(correo),
      })
      .compile();
    app = modulo.createNestApplication<NestExpressApplication>({ logger: ['error'] });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  beforeEach(async () => {
    correos.length = 0;
    await restaurarCatalogo();
    taller = await crearTallerDePrueba(prisma, 'panel-catalogo');
    const { tallerId } = taller;
    await prisma.cobro.deleteMany({ where: { tallerId } });
    await prisma.auditoria.deleteMany({
      where: { OR: [{ tallerId }, { entidad: { in: ['catalogo_plan', 'condiciones_prueba'] } }] },
    });
    await prisma.bahia.deleteMany({ where: { tallerId } });
    await prisma.configuracionTaller.updateMany({ where: { tallerId }, data: { direccion: null } });
    await prisma.taller.update({
      where: { id: tallerId },
      data: {
        plan: 'BASICO',
        planSiguiente: null,
        ajustesPlan: {},
        estado: 'ACTIVO',
        exentoCobro: false,
        gratisHasta: null,
        pruebaHasta: null,
        modoAcceso: 'AUTOMATICO',
        precioMensualEspecialCop: null,
      },
    });
    const usuario = await prisma.usuario.upsert({
      where: { email: 'operadora-catalogo@panel.tallerlab.test' },
      create: { email: 'operadora-catalogo@panel.tallerlab.test', superadmin: true },
      update: { superadmin: true, activo: true },
    });
    operadora = usuario.id;
    token = `Bearer ${await app.get<SesionesPlataforma>(SESIONES_PLATAFORMA).emitir(operadora)}`;
  });

  afterAll(async () => {
    await restaurarCatalogo();
    await prisma.usuario.update({ where: { id: operadora }, data: { superadmin: false } });
    await app.close();
  });

  it('solo la sesión de plataforma ve y edita el catálogo', async () => {
    await http().get(`${RUTA}/catalogo`).expect(401);
    await http().get(`${RUTA}/catalogo`).set('Authorization', taller.admin.token).expect(401);
    const datos = { ...PLANES_INICIALES.PRO, motivo };
    await http()
      .put(`${RUTA}/catalogo/planes/PRO`)
      .set('Authorization', taller.admin.token)
      .send(datos)
      .expect(401);
    await put('/catalogo/planes/OTRO', datos).expect(400);
    await put('/catalogo/planes/PRO', { ...datos, precioMensualCop: 0 }).expect(400);
    await put('/catalogo/planes/PRO', { ...datos, motivo: '' }).expect(400);
  });

  it('un cambio de catálogo llega a la web pública y deja los valores anteriores y nuevos', async () => {
    const nuevo = {
      ...PLANES_INICIALES.TALLER,
      nombre: 'Taller Plus',
      precioMensualCop: 129_000,
      usuarios: 8,
    };
    const { body } = await put('/catalogo/planes/TALLER', { ...nuevo, motivo }).expect(200);
    expect(body.planes.find((p: { plan: string }) => p.plan === 'TALLER')).toEqual({
      plan: 'TALLER',
      ...nuevo,
    });
    expect(body.cambios[0]).toMatchObject({
      accion: 'CAMBIAR_CATALOGO',
      motivo,
      actor: 'operadora-catalogo@panel.tallerlab.test',
      cambios: expect.arrayContaining([
        { campo: 'precioMensualCop', antes: '119000', despues: '129000' },
        { campo: 'usuarios', antes: '6', despues: '8' },
      ]),
    });
    const { body: publico } = await http().get('/plataforma/catalogo').expect(200);
    expect(publico.planes.map((p: { plan: string }) => p.plan)).toEqual([
      'BASICO',
      'TALLER',
      'PRO',
    ]);
    expect(publico.planes[1]).toMatchObject({ nombre: 'Taller Plus', precioMensualCop: 129_000 });
    expect(publico).not.toHaveProperty('cambios');
  });

  it('las condiciones de prueba se editan y las publica la web', async () => {
    await put('/catalogo/prueba', { plan: 'PRO', dias: 400, motivo }).expect(400);
    await put('/catalogo/prueba', { plan: 'PRO', dias: 21, motivo }).expect(200);
    const { body } = await http().get('/plataforma/catalogo').expect(200);
    expect(body.prueba).toEqual({ plan: 'PRO', dias: 21 });
  });

  it('el periodo pagado conserva sus límites aunque el catálogo cambie', async () => {
    await periodoVigente();
    await put('/catalogo/planes/BASICO', {
      ...PLANES_INICIALES.BASICO,
      precioMensualCop: 79_000,
      bahias: 1,
      motivo,
    }).expect(200);
    for (const nombre of ['Uno', 'Dos'])
      await enTaller()
        .post('/bahias')
        .set('Authorization', taller.admin.token)
        .send({ nombre })
        .expect(201);
    const { body } = await get(`/talleres/${taller.tallerId}`).expect(200);
    expect(body.limites.efectivos.bahias).toBe(2);
    expect(body.cobroSiguiente).toMatchObject({ plan: 'BASICO', valorCop: 79_000 });
  });

  it('programa un plan para el siguiente periodo y permite cancelarlo', async () => {
    await periodoVigente();
    const { body } = await accion({
      tipo: 'CAMBIAR_PLAN',
      plan: 'PRO',
      cuando: 'PROXIMO_PERIODO',
      motivo,
    }).expect(200);
    expect(body).toMatchObject({
      taller: { plan: 'BASICO' },
      planSiguiente: 'PRO',
      limites: { efectivos: { bahias: 2 } },
      cobroSiguiente: { plan: 'PRO', valorCop: 199_000 },
    });
    expect(body.intervenciones[0]).toMatchObject({
      accion: 'CAMBIAR_PLAN',
      cambios: [{ campo: 'planSiguiente', antes: null, despues: 'PRO' }],
    });
    const { body: suscripcion } = await enTaller()
      .get('/cobros/configuracion')
      .set('Authorization', taller.admin.token)
      .expect(200);
    expect(suscripcion).toMatchObject({
      plan: 'PRO',
      planNombre: 'Pro',
      planActual: 'BASICO',
      planActualNombre: 'Básico',
      valorCop: 199_000,
    });
    await accion({ tipo: 'CAMBIAR_PLAN', plan: 'BASICO', cuando: 'PROXIMO_PERIODO', motivo })
      .expect(200)
      .expect(({ body: ficha }) => expect(ficha.planSiguiente).toBeNull());
  });

  it('asignar un plan ahora cambia los límites del periodo en curso', async () => {
    await periodoVigente();
    await accion({ tipo: 'CAMBIAR_PLAN', plan: 'TALLER', cuando: 'AHORA', motivo })
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          taller: { plan: 'TALLER' },
          planSiguiente: null,
          limites: { efectivos: { bahias: 5 } },
        }),
      );
    await expect(
      prisma.periodoPagado.findFirst({ where: { tallerId: taller.tallerId } }),
    ).resolves.toMatchObject({ plan: 'BASICO', fin: FIN });
  });

  it('un cobro en curso conserva su plan, su importe y su nombre tras asignar otro plan ahora', async () => {
    await periodoVigente();
    await prisma.cobro.create({
      data: {
        tallerId: taller.tallerId,
        estado: 'PENDIENTE',
        plan: 'BASICO',
        valorCop: 69_000,
        intento: 1,
        bill: `EN-CURSO-${taller.tallerId}`,
        periodoInicio: FIN,
        periodoFin: new Date(FIN.getTime() + 30 * 86_400_000),
      },
    });
    const { body } = await accion({
      tipo: 'CAMBIAR_PLAN',
      plan: 'PRO',
      cuando: 'AHORA',
      motivo,
    }).expect(200);
    expect(body).toMatchObject({
      planAsignado: 'PRO',
      cobroSiguiente: { plan: 'BASICO', valorCop: 69_000, enCurso: true },
    });
    const { body: historial } = await conTaller(app.getHttpServer(), taller.slug)
      .get('/cobros/historial')
      .set('Authorization', taller.admin.token)
      .expect(200);
    expect(historial.cobros.map((c: { planNombre: string }) => c.planNombre)).toEqual([
      'Básico',
      'Básico',
    ]);
  });

  it('sin un periodo pagado no hay cambio que programar', async () => {
    await accion({
      tipo: 'CAMBIAR_PLAN',
      plan: 'PRO',
      cuando: 'PROXIMO_PERIODO',
      motivo,
    }).expect(409);
  });

  it('ajusta los límites de un taller y los devuelve al plan', async () => {
    await periodoVigente();
    const ajustes = { bahias: 1, usuarios: null, funciones: { CAJA_COMPLETA: true } };
    const { body } = await accion({ tipo: 'AJUSTAR_LIMITES', ajustes, motivo }).expect(200);
    expect(body.limites).toMatchObject({
      delPlan: { usuarios: 2, bahias: 2, funciones: [] },
      ajustes,
      efectivos: { usuarios: null, bahias: 1, funciones: ['CAJA_COMPLETA'] },
    });
    const crear = (nombre: string) =>
      enTaller().post('/bahias').set('Authorization', taller.admin.token).send({ nombre });
    await crear('Uno').expect(201);
    await crear('Dos').expect(403);
    await accion({ tipo: 'AJUSTAR_LIMITES', ajustes: {}, motivo }).expect(200);
    await crear('Dos').expect(201);
  });

  it('un plan personalizado fija valor, topes y funciones, y se puede quitar', async () => {
    const limites = { usuarios: 4, bahias: null, whatsappMes: 10, funciones: ['CAJA_COMPLETA'] };
    const listar = async () =>
      (await get('/talleres').query({ buscar: taller.slug, personalizados: 'true' }).expect(200))
        .body.talleres;
    await accion({ tipo: 'QUITAR_PERSONALIZADO', motivo }).expect(200);
    expect(await listar()).toEqual([]);

    const personalizar = { tipo: 'PERSONALIZAR_PLAN', valorCop: 5_000, limites, motivo } as const;
    const { body } = await accion(personalizar as AccionPanelTaller).expect(200);
    expect(body).toMatchObject({
      taller: { personalizado: true, precioMensualCop: 5_000 },
      cobroSiguiente: { valorCop: 5_000 },
      limites: { efectivos: limites, ajustes: { funciones: { INVENTARIO: false } } },
    });
    expect(await listar()).toEqual([
      expect.objectContaining({ slug: taller.slug, precioMensualCop: 5_000 }),
    ]);

    // Con otro plan debajo sigue teniendo solo lo acordado.
    const conPro = await accion({
      tipo: 'CAMBIAR_PLAN',
      plan: 'PRO',
      cuando: 'AHORA',
      motivo,
    }).expect(200);
    expect(conPro.body.limites.efectivos).toEqual(limites);

    const quitado = await accion({ tipo: 'QUITAR_PERSONALIZADO', motivo }).expect(200);
    expect(quitado.body).toMatchObject({
      taller: { personalizado: false },
      precioMensualEspecialCop: null,
      limites: { ajustes: {} },
    });
  });

  it('rechaza un plan personalizado sin valor o con límites incompletos', async () => {
    const limites = { usuarios: 1, bahias: 1, whatsappMes: 0, funciones: [] };
    for (const malo of [
      { valorCop: 0, limites },
      { valorCop: null, limites },
      { valorCop: 5_000, limites: { usuarios: 1 } },
    ]) {
      await accion({
        tipo: 'PERSONALIZAR_PLAN',
        motivo,
        ...malo,
      } as unknown as AccionPanelTaller).expect(400);
    }
  });

  it('explica la restricción y reenvía la invitación solo a personal del taller', async () => {
    const otro = await crearTallerDePrueba(prisma, 'panel-catalogo-otro');
    const pendiente = await crearPersonal(
      prisma,
      taller.tallerId,
      'pendiente@panel-catalogo.example',
      'ADMIN',
      { nombre: 'Persona pendiente' },
    );
    const { body } = await get(`/talleres/${taller.tallerId}`).expect(200);
    expect(body.restriccion).toBe('SIN_PAGO');
    expect(body.personal).toContainEqual({
      id: pendiente,
      nombre: 'Persona pendiente',
      email: 'pendiente@panel-catalogo.example',
      rol: 'ADMIN',
      activo: true,
      claveDefinida: false,
    });
    const invitar = (usuarioId: string) =>
      http()
        .post(`${RUTA}/talleres/${taller.tallerId}/invitaciones`)
        .set('Authorization', token)
        .send({ usuarioId, motivo });
    await invitar(otro.admin.id).expect(404);
    expect(correos).toHaveLength(0);
    const { body: ficha } = await invitar(pendiente).expect(200);
    expect(correos).toEqual([
      expect.objectContaining({ para: 'pendiente@panel-catalogo.example' }),
    ]);
    expect(ficha.intervenciones[0]).toMatchObject({ accion: 'REENVIAR_INVITACION', motivo });
  });

  it('edita la configuración del taller con las mismas validaciones y deja auditoría', async () => {
    const otro = await crearTallerDePrueba(prisma, 'panel-catalogo-otro');
    const ruta = `/talleres/${taller.tallerId}/configuracion`;
    const patch = (cuerpo: object, porQue = motivo) =>
      http()
        .patch(`${RUTA}${ruta}`)
        .query({ motivo: porQue })
        .set('Authorization', token)
        .send(cuerpo);
    await http().get(`${RUTA}${ruta}`).set('Authorization', taller.admin.token).expect(401);
    await patch({ whatsapp: '123' }).expect(400);
    await patch({ direccion: 'Calle 10 # 20-30' }, '').expect(400);
    await patch({ direccion: 'Calle 10 # 20-30' }).expect(200);
    const vitrina = async (slug: string) =>
      (await conTaller(app.getHttpServer(), slug).get('/configuracion/vitrina').expect(200)).body;
    expect((await vitrina(taller.slug)).direccion).toBe('Calle 10 # 20-30');
    expect((await vitrina(otro.slug)).direccion).not.toBe('Calle 10 # 20-30');

    const plantilla = { asunto: 'Asunto de soporte', cuerpo: 'Hola {{nombreCliente}}' };
    await http()
      .put(`${RUTA}${ruta}/plantillas-correo/soat`)
      .query({ motivo })
      .set('Authorization', token)
      .send(plantilla)
      .expect(204);
    const { body: plantillas } = await get(`${ruta}/plantillas-correo`).expect(200);
    expect(plantillas.find((p: { clave: string }) => p.clave === 'soat').personalizada).toEqual(
      plantilla,
    );
    const { body } = await get(`/talleres/${taller.tallerId}`).expect(200);
    expect(
      body.intervenciones.map((i: { accion: string; motivo: string }) => [i.accion, i.motivo]),
    ).toEqual([
      ['CAMBIAR_PLANTILLA', motivo],
      ['CAMBIAR_CONFIGURACION', motivo],
    ]);
    expect(body.intervenciones[1].cambios).toEqual([
      { campo: 'direccion', antes: null, despues: 'Calle 10 # 20-30' },
    ]);
  });

  it('gestiona las bahías de un taller con el tope de su plan y sin tocar las de otro', async () => {
    const otro = await crearTallerDePrueba(prisma, 'panel-catalogo-otro');
    const ruta = `${RUTA}/talleres/${taller.tallerId}/bahias`;
    const crear = (nombre: string, porQue = motivo) =>
      http().post(ruta).query({ motivo: porQue }).set('Authorization', token).send({ nombre });
    await http().get(ruta).set('Authorization', taller.admin.token).expect(401);
    await crear('Elevador 1', '').expect(400);
    const { body: primera } = await crear('Elevador 1').expect(201);
    const { body: creada } = await get(`/talleres/${taller.tallerId}`).expect(200);
    expect(creada.intervenciones[0].cambios).toEqual([
      { campo: 'activa', antes: null, despues: 'Sí' },
      { campo: 'nombre', antes: null, despues: 'Elevador 1' },
    ]);
    await crear('Elevador 2').expect(201);
    await crear('Elevador 3').expect(403);
    const cambiar = (id: string) =>
      http()
        .patch(`${RUTA}/talleres/${id}/bahias/${primera.id}`)
        .query({ motivo })
        .set('Authorization', token)
        .send({ activa: false });
    await cambiar(otro.tallerId).expect(404);
    await cambiar(taller.tallerId).expect(200);

    const { body: bahias } = await get(`/talleres/${taller.tallerId}/bahias`).expect(200);
    expect(bahias.map((b: { nombre: string; activa: boolean }) => [b.nombre, b.activa])).toEqual([
      ['Elevador 1', false],
      ['Elevador 2', true],
    ]);
    const { body } = await get(`/talleres/${taller.tallerId}`).expect(200);
    expect(body.intervenciones[0]).toMatchObject({
      accion: 'CAMBIAR_BAHIA',
      motivo,
      cambios: [{ campo: 'activa', antes: 'Sí', despues: 'No' }],
    });
  });

  it('gestiona los paquetes de un taller y rechaza los de otro', async () => {
    const otro = await crearTallerDePrueba(prisma, 'panel-catalogo-otro');
    const ruta = (id: string) => `${RUTA}/talleres/${id}/paquetes`;
    const nombre = `Sincronización ${Date.now()}`;
    const paquete = { nombre, precioManoObra: 80_000, minutosEstimados: 60 };
    const crear = (porQue: string) =>
      http()
        .post(ruta(taller.tallerId))
        .query({ motivo: porQue })
        .set('Authorization', token)
        .send(paquete);
    await http().get(ruta(taller.tallerId)).set('Authorization', taller.admin.token).expect(401);
    await crear('').expect(400);
    const { body: creado } = await crear(motivo).expect(201);
    const cambiar = (id: string) =>
      http()
        .patch(`${ruta(id)}/${creado.id}`)
        .query({ motivo })
        .set('Authorization', token)
        .send({ precioManoObra: 90_000 });
    await cambiar(otro.tallerId).expect(404);
    await cambiar(taller.tallerId).expect(200);
    const { body: lista } = await get(`/talleres/${taller.tallerId}/paquetes`).expect(200);
    expect(lista).toContainEqual(expect.objectContaining({ nombre, precioManoObra: 90_000 }));
    const { body } = await get(`/talleres/${taller.tallerId}`).expect(200);
    expect(body.intervenciones[0]).toMatchObject({
      accion: 'CAMBIAR_PAQUETE',
      cambios: [{ campo: 'precioManoObra', antes: '80000', despues: '90000' }],
    });
  });

  it('gestiona el personal con el tope del plan y sin alcanzar al de otro taller', async () => {
    const otro = await crearTallerDePrueba(prisma, 'panel-catalogo-otro');
    const ruta = (id: string) => `${RUTA}/talleres/${id}/usuarios`;
    const email = `mecanico-${Date.now()}@panel.tallerlab.test`;
    const crear = (correo: string) =>
      http()
        .post(`${ruta(taller.tallerId)}/personal`)
        .query({ motivo })
        .set('Authorization', token)
        .send({ nombre: 'Luis Mora', email: correo, rol: 'MECANICO' });
    const patch = (id: string, usuario: string, campo: string, cuerpo: object) =>
      http()
        .patch(`${ruta(id)}/${usuario}/${campo}`)
        .query({ motivo })
        .set('Authorization', token)
        .send(cuerpo);
    await http()
      .get(`${ruta(taller.tallerId)}/personal`)
      .set('Authorization', taller.admin.token)
      .expect(401);
    const activos = await prisma.membresia.count({
      where: { tallerId: taller.tallerId, activo: true, usuario: { superadmin: false } },
    });
    const tope = (usuarios: number) =>
      accion({ tipo: 'AJUSTAR_LIMITES', ajustes: { usuarios }, motivo }).expect(200);
    await tope(activos);
    await crear(email).expect(403);
    await tope(activos + 1);
    const { body: creado } = await crear(email).expect(201);
    expect(correos.some(({ para }) => para === email)).toBe(true);

    await patch(otro.tallerId, creado.id, 'activo', { activo: false }).expect(404);
    await patch(otro.tallerId, creado.id, 'rol', { rol: 'ADMIN' }).expect(404);
    await patch(taller.tallerId, creado.id, 'rol', { rol: 'RECEPCION' }).expect(204);
    await patch(taller.tallerId, creado.id, 'activo', { activo: false }).expect(204);
    const { body } = await get(`/talleres/${taller.tallerId}`).expect(200);
    expect(body.personal.find((p: { email: string }) => p.email === email)).toMatchObject({
      rol: 'RECEPCION',
      activo: false,
    });
    expect(
      body.intervenciones
        .filter((i: { accion: string }) => i.accion === 'CAMBIAR_PERSONAL')
        .map((i: { cambios: unknown }) => i.cambios),
    ).toEqual([
      [{ campo: 'acceso', antes: 'Sí', despues: 'No' }],
      [{ campo: 'rol', antes: 'MECANICO', despues: 'RECEPCION' }],
      [{ campo: 'rol', antes: null, despues: 'MECANICO' }],
    ]);
  });
});
