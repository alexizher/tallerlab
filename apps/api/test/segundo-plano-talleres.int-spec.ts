import request from 'supertest';
import { plantillaCorreo } from '@tallerlab/contracts';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ENVIADOR_CORREO, type EnviadorCorreo } from '../src/shared/domain/index.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { CanalCorreo } from '../src/modules/notificaciones/infrastructure/canal-correo.js';
import { ProgramadorMantenimiento } from '../src/modules/mantenimiento/infrastructure/programador-mantenimiento.js';
import {
  type Canal,
  CANALES,
  type CanalNotificacion,
} from '../src/modules/notificaciones/domain/puertos.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { ContextoTaller } from '../src/shared/infrastructure/taller/contexto-taller.js';
import { OutboxDispatcher } from '../src/shared/outbox/outbox.dispatcher.js';
import { OutboxWriter } from '../src/shared/outbox/outbox.writer.js';
import { DomainEvent } from '../src/shared/domain/index.js';
import { crearTallerDePrueba, numeroOrden, type TallerDePrueba } from './apoyo/taller-de-prueba.js';

class OrdenEntregada extends DomainEvent<Record<string, unknown>> {
  readonly type = 'ordenes.orden_entregada';
}

// 7:00 a. m. en Colombia.
const HOY = new Date('2027-03-01T12:00:00Z');

describe('Segundo plano por taller (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let a: TallerDePrueba;
  let b: TallerDePrueba;
  let motoA: string;
  let motoB: string;
  const enviados: { email: string | null; titulo: string; cuerpo: string }[] = [];
  const correos: Parameters<EnviadorCorreo['enviar']>[0][] = [];
  const canalFalso = (canal: Canal): CanalNotificacion => ({
    canal,
    enviar: async (d, m) => {
      enviados.push({ email: d.email, titulo: m.titulo, cuerpo: m.cuerpo });
      return 'ENVIADO';
    },
  });

  beforeAll(async () => {
    vi.stubEnv('APP_URL', 'https://tallerlab.example');
    vi.stubEnv('APP_URL_POR_TALLER', 'true');
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENVIADOR_CORREO)
      .useValue({
        enviar: async (mensaje: Parameters<EnviadorCorreo['enviar']>[0]) =>
          void correos.push(mensaje),
      })
      .overrideProvider(CANALES)
      .useFactory({
        inject: [CanalCorreo],
        factory: (correo: CanalCorreo) => [canalFalso('PUSH'), correo, canalFalso('WHATSAPP')],
      })
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  async function motoDe(taller: TallerDePrueba, nombreTaller: string, placa: string) {
    await prisma.configuracionTaller.upsert({
      where: { tallerId: taller.tallerId },
      create: { tallerId: taller.tallerId, nombre: nombreTaller },
      update: { nombre: nombreTaller },
    });
    const moto = await prisma.moto.create({
      data: {
        tallerId: taller.tallerId,
        clienteId: taller.cliente.clienteId,
        placa,
        marca: 'MXT',
        modelo: 'BRS 125',
        anio: 2024,
        cilindraje: 125,
        kmActual: 10_000,
        kmActualEn: new Date('2027-02-20T12:00:00Z'),
        venceSoat: new Date('2027-03-31'),
      },
    });
    return moto.id;
  }

  beforeEach(async () => {
    enviados.length = 0;
    correos.length = 0;
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, configuracion_taller, plantilla_correo, outbox, evento_procesado, notificacion, tarea_diaria CASCADE`;
    a = await crearTallerDePrueba(prisma, 'taller-a');
    b = await crearTallerDePrueba(prisma, 'taller-b');
    await prisma.taller.updateMany({ data: { estado: 'ACTIVO' } });
    motoA = await motoDe(a, 'Taller Uno', 'AAA11A');
    motoB = await motoDe(b, 'Taller Dos', 'BBB22B');
  });

  it('un evento del taller A se procesa con el contexto de A y su aviso usa el nombre de A', async () => {
    const orden = await prisma.orden.create({
      data: {
        tallerId: a.tallerId,
        numero: numeroOrden(),
        motoId: motoA,
        estado: 'ENTREGADA',
        kmIngreso: 1,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'f',
      },
    });
    const repuesto = await prisma.repuesto.create({
      data: { tallerId: a.tallerId, sku: 'VIDA', nombre: 'Aceite sintético', precioVenta: 1 },
    });
    await prisma.repuestoInstalado.create({
      data: {
        tallerId: a.tallerId,
        ordenId: orden.id,
        motoId: motoA,
        repuestoId: repuesto.id,
        kmInstalacion: 18000,
        instaladoEn: new Date(),
        vidaKm: 3000,
        vidaTiempo: 4,
        vidaUnidad: 'MESES',
        vidaDias: 120,
      },
    });
    await ContextoTaller.ejecutar(a.tallerId, () =>
      prisma.$transaction((tx) =>
        app.get(OutboxWriter).append(tx, [new OrdenEntregada(orden.id, { ordenId: orden.id })]),
      ),
    );

    await app.get(OutboxDispatcher).dispatchBatch();

    const avisos = enviados.filter((e) => e.email === 'cliente@taller-a.example');
    expect(avisos.length).toBeGreaterThan(0);
    expect(avisos[0]?.titulo).toBe('Gracias por confiar en Taller Uno');
    expect(enviados.some((e) => e.titulo.includes('Taller Dos'))).toBe(false);
    expect(correos.find((c) => c.para === 'cliente@taller-a.example')?.texto).toContain(
      'Aceite sintético (Inventario del taller): Próximo cambio a los 21.000 km o en 4 meses',
    );
  });

  it('el programador de mantenimiento avisa a los clientes de cada taller con el nombre de su taller', async () => {
    expect(await app.get(ProgramadorMantenimiento).correrSiToca(HOY)).toBe(true);
    const eventos = await prisma.outbox.findMany({
      where: { tipo: 'mantenimiento.aviso_programado' },
    });
    expect(eventos.map((e) => e.tallerId).sort()).toEqual([a.tallerId, b.tallerId].sort());
    expect(eventos.map((e) => (e.payload as { motoId: string }).motoId).sort()).toEqual(
      [motoA, motoB].sort(),
    );

    await app.get(OutboxDispatcher).dispatchBatch();

    const porCorreo = (email: string) => enviados.filter((e) => e.email === email);
    expect(porCorreo('cliente@taller-a.example').length).toBeGreaterThan(0);
    expect(porCorreo('cliente@taller-b.example').length).toBeGreaterThan(0);
    // Cada aviso lleva el nombre de su propio taller.
    for (const [email, nombre, otro] of [
      ['cliente@taller-a.example', 'Taller Uno', 'Taller Dos'],
      ['cliente@taller-b.example', 'Taller Dos', 'Taller Uno'],
    ] as const) {
      for (const aviso of porCorreo(email)) {
        expect(aviso.cuerpo).toContain(nombre);
        expect(aviso.cuerpo).not.toContain(otro);
      }
    }
    for (const taller of [a, b]) {
      const correosDelTaller = correos.filter(
        (correo) => correo.para === `cliente@${taller.slug}.example`,
      );
      expect(correosDelTaller.length).toBeGreaterThan(0);
      for (const correo of correosDelTaller) {
        expect(correo.texto).toContain(`https://${taller.slug}.tallerlab.example/mi-moto`);
      }
    }
    const notificaciones = await prisma.notificacion.findMany({
      select: { tallerId: true, usuarioId: true },
    });
    for (const n of notificaciones) {
      const dueno = n.tallerId === a.tallerId ? a : b;
      expect(n.usuarioId).toBe(dueno.cliente.id);
    }
  });

  it('personaliza, previsualiza y restaura el correo por taller con los avisos reales', async () => {
    const api = () => request(app.getHttpServer());
    const ruta = '/configuracion/plantillas-correo';
    const plantilla = {
      asunto: 'Hola {{nombreCliente}}, aviso de {{placa}}',
      cuerpo: '<img src=x> Vence el {{fechaVencimiento}}. Abre {{enlace}}.',
    };
    const aAdmin = { ...a.cabecera, Authorization: a.admin.token };
    const bAdmin = { ...b.cabecera, Authorization: b.admin.token };
    const mecanico = { ...a.cabecera, Authorization: a.mecanico.token };
    await api().get(ruta).set(mecanico).expect(403);
    await api().put(`${ruta}/soat`).set(mecanico).send(plantilla).expect(403);
    await api()
      .put(`${ruta}/soat`)
      .set(aAdmin)
      .send({ ...plantilla, cuerpo: '{{desconocida}}' })
      .expect(400);
    await api()
      .post(`${ruta}/soat/vista-previa`)
      .set(aAdmin)
      .send({ ...plantilla, cuerpo: '{{placa' })
      .expect(400);
    await api().put(`${ruta}/inexistente`).set(aAdmin).send(plantilla).expect(400);
    await api().put(`${ruta}/soat`).set(aAdmin).send(plantilla).expect(204);
    await prisma.configuracionTaller.update({
      where: { tallerId: a.tallerId },
      data: {
        colorPrimario: '#112233',
        colorSecundario: '#445566',
        logoKey: 'logo-del-taller.webp',
      },
    });
    const previa = await api()
      .post(`${ruta}/soat/vista-previa`)
      .set(aAdmin)
      .send(plantilla)
      .expect(200);
    expect(previa.body.asunto).toBe('Hola Ana, aviso de ABC12D');
    expect(previa.body.texto).toContain('<img src=x> Vence el 31 de marzo.');
    expect(previa.body.html).toContain('&lt;img src=x&gt;');
    expect(previa.body.html).not.toContain('<img src=x>');
    expect(previa.body.html).toContain('https://taller-a.tallerlab.example/api/configuracion/logo');
    expect(previa.body.html).toContain('#112233');
    expect(previa.body.html).toContain('#445566');

    const listar = async (cabecera: Record<string, string>) => {
      const lista = await api().get(ruta).set(cabecera).expect(200);
      return (lista.body as unknown[]).map((p) => plantillaCorreo.parse(p));
    };
    expect((await listar(aAdmin)).find((p) => p.clave === 'soat')?.personalizada).toEqual(
      plantilla,
    );
    expect((await listar(bAdmin)).find((p) => p.clave === 'soat')?.personalizada).toBeNull();
    await api().delete(`${ruta}/soat`).set(bAdmin).expect(204);
    await prisma.moto.update({
      where: { id: motoB },
      data: { venceTecnomecanica: new Date('2027-03-04') },
    });

    await app.get(ProgramadorMantenimiento).correrSiToca(HOY);
    await app.get(OutboxDispatcher).dispatchBatch();

    const aCorreo = correos.find(
      (m) => m.para === 'cliente@taller-a.example' && m.asunto.includes('AAA11A'),
    );
    expect(aCorreo?.asunto).toMatch(/^Hola .+, aviso de AAA11A$/);
    expect(aCorreo?.texto).toContain(
      'Vence el 31 de marzo. Abre https://taller-a.tallerlab.example/mi-moto.',
    );
    expect(aCorreo?.html).toContain('&lt;img src=x&gt;');
    const bCorreos = correos.filter((m) => m.para === 'cliente@taller-b.example');
    expect(bCorreos.find((m) => m.asunto === 'Tu SOAT vence pronto')?.texto).toContain(
      'El SOAT de tu BBB22B vence el 31 de marzo. Renuévalo antes de esa fecha con la aseguradora que prefieras',
    );
    expect(
      bCorreos.find((m) => m.asunto === 'Tu revisión técnico-mecánica vence pronto')?.texto,
    ).toContain(
      'La revisión técnico-mecánica de tu BBB22B vence el 4 de marzo. En el CDA revisan frenos, llantas, luces y gases.',
    );
    expect(bCorreos.every((m) => !m.html?.includes('#112233'))).toBe(true);

    await api().delete(`${ruta}/soat`).set(aAdmin).expect(204);
    expect((await listar(aAdmin)).find((p) => p.clave === 'soat')?.personalizada).toBeNull();
  });

  it('el programador salta los talleres suspendidos', async () => {
    await prisma.taller.update({ where: { id: b.tallerId }, data: { estado: 'SUSPENDIDO' } });

    await app.get(ProgramadorMantenimiento).correrSiToca(HOY);

    const eventos = await prisma.outbox.findMany({
      where: { tipo: 'mantenimiento.aviso_programado' },
    });
    expect(eventos.map((e) => e.tallerId)).toEqual([a.tallerId]);
  });
});
