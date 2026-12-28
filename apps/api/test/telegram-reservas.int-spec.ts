import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ENV, loadEnv } from '../src/shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import {
  conTaller,
  crearCliente,
  crearTallerDePrueba,
  type TallerDePrueba,
} from './apoyo/taller-de-prueba.js';

const SECRETO = 'telegram-webhook-para-pruebas';
const CHAT = 360001;
const A = 'taller-bot-a';
const B = 'taller-bot-b';
const paginaDe = (slug: string) => `https://${slug}.tallerlab.test/reservar?origen=telegram`;

describe('Reservar desde Telegram (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let a: TallerDePrueba;
  let b: TallerDePrueba;
  let actualizacion = 1_000;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue({
        ...loadEnv(process.env),
        APP_URL: 'https://tallerlab.test',
        APP_URL_POR_TALLER: true,
        TELEGRAM_BOT_TOKEN: '123:pruebas',
        TELEGRAM_BOT_USUARIO: 'tallerlab_test_bot',
        TELEGRAM_WEBHOOK_SECRET: SECRETO,
      })
      .compile();
    app = mod.createNestApplication<NestExpressApplication>({ logger: ['error'] });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => app.close());

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, reserva, solicitud_invitado, configuracion_taller CASCADE`;
    a = await crearTallerDePrueba(prisma, A);
    b = await crearTallerDePrueba(prisma, B);
    await prisma.configuracionTaller.create({
      data: { tallerId: a.tallerId, nombre: 'Motos Ana', direccion: 'Calle 10 # 5-20' },
    });
  });

  afterEach(async () => {
    await prisma.taller.updateMany({
      where: { slug: { in: [A, B] } },
      data: { modoAcceso: 'AUTOMATICO' },
    });
  });

  async function escribir(text: string, update_id = ++actualizacion) {
    const { body } = await request(app.getHttpServer())
      .post('/notificaciones/telegram/webhook')
      .set('X-Telegram-Bot-Api-Secret-Token', SECRETO)
      .send({
        update_id,
        message: {
          text,
          date: Math.floor(Date.now() / 1_000),
          chat: { id: CHAT, type: 'private' },
        },
      })
      .expect(200);
    const filas = (body.reply_markup?.inline_keyboard ?? []) as {
      text: string;
      url?: string;
      web_app?: { url: string };
    }[][];
    return { texto: body.text as string, botones: filas.flat() };
  }

  /** Deja el chat vinculado al cliente del taller A. */
  const vincular = () =>
    prisma.usuario.update({ where: { id: a.cliente.id }, data: { telegramChatId: String(CHAT) } });

  const urls = (botones: { url?: string; web_app?: { url: string } }[]) =>
    botones.map((boton) => boton.web_app?.url ?? boton.url);

  it('el enlace de un taller abre solo ese taller, aunque la cuenta también esté en otro', async () => {
    await vincular();
    await crearCliente(prisma, b.tallerId, `cliente@${A}.example`);

    const { texto, botones } = await escribir(`/start reservar-${A}`);

    expect(texto).toContain('Motos Ana');
    expect(texto).toContain('Calle 10 # 5-20');
    expect(botones[0]).toEqual({
      text: 'Reservar en Motos Ana',
      web_app: { url: paginaDe(A) },
    });
    expect(new Set(urls(botones))).toEqual(new Set([paginaDe(A)]));
  });

  it('sin enlace y con varios talleres, pregunta en cuál', async () => {
    await vincular();
    await crearCliente(prisma, b.tallerId, `cliente@${A}.example`);

    const { texto, botones } = await escribir('/reservar');

    expect(texto).toMatch(/en cuál/i);
    expect(botones.map((boton) => boton.text)).toEqual(['Motos Ana', `Taller ${B}`]);
    expect(urls(botones)).toEqual([paginaDe(A), paginaDe(B)]);
  });

  it('sin enlace y con un solo taller, propone ese por su nombre', async () => {
    await vincular();

    const { texto, botones } = await escribir('/reservar');

    expect(texto).toContain('Motos Ana');
    expect(urls(botones)).toEqual([paginaDe(A), paginaDe(A)]);
  });

  describe('sin cuenta', () => {
    it('pregunta en qué taller y dice que no hace falta registrarse', async () => {
      const { texto, botones } = await escribir('/reservar');

      expect(texto).toMatch(/escribe aquí el nombre del taller/i);
      expect(texto).toMatch(/no necesitas cuenta/i);
      expect(botones.map((x) => x.text)).toEqual(['Buscar talleres cerca', 'Ya soy cliente']);
    });

    it('con el nombre del taller abre su página y explica la reserva de invitado', async () => {
      for (const nombre of ['Motos Ana', 'motos  ANA', 'ána', 'taller motos ana']) {
        const { texto, botones } = await escribir(nombre);
        expect(texto).toMatch(/Vas a reservar en Motos Ana[^]*Reservar como invitado[^]*correo/);
        expect(urls(botones)).toEqual([paginaDe(A), paginaDe(A)]);
      }
    });

    it('el enlace del taller también explica la reserva de invitado', async () => {
      expect((await escribir(`/start reservar-${A}`)).texto).toMatch(/Reservar como invitado/);
      await vincular();
      expect((await escribir(`/start reservar-${A}`)).texto).not.toMatch(/invitado/);
    });

    it('si varios coinciden, pregunta en cuál y muestra la dirección', async () => {
      await prisma.configuracionTaller.create({
        data: { tallerId: b.tallerId, nombre: 'Motos Ana del Sur', direccion: 'Carrera 7 # 1-2' },
      });

      const { texto, botones } = await escribir('motos ana');

      expect(texto).toMatch(/en cuál/i);
      expect(texto).toContain('Calle 10 # 5-20');
      expect(texto).toContain('Carrera 7 # 1-2');
      expect(urls(botones).slice(0, 2)).toEqual([paginaDe(A), paginaDe(B)]);
    });

    it('un texto muy largo o de letras sueltas no llega a buscar en la base', async () => {
      const consulta = vi.spyOn(prisma, '$queryRaw');
      for (const texto of [
        'a '.repeat(2_000),
        'motos '.repeat(600),
        'a n a',
        'uno dos tres cuatro cinco seis siete',
      ]) {
        const respuesta = await escribir(texto);
        expect(respuesta.texto).toMatch(/no encontré un taller/i);
      }
      const busquedas = consulta.mock.calls.filter(([sql]) => String(sql).includes('translate'));
      consulta.mockRestore();
      expect(busquedas).toHaveLength(0);
    });

    it('no ofrece un taller que no recibe reservas ni busca con comodines o textos cortos', async () => {
      for (const texto of ['%%%', '___', 'an', 'Motos Pepe']) {
        const respuesta = await escribir(texto);
        expect(respuesta.texto).toMatch(/no encontré un taller/i);
        expect(urls(respuesta.botones)).toEqual([undefined, undefined]);
      }
      await prisma.taller.update({
        where: { id: a.tallerId },
        data: { modoAcceso: 'SOLO_LECTURA' },
      });
      expect((await escribir('Motos Ana')).texto).toMatch(/no encontré un taller/i);
    });
  });

  it('el personal puede reservar en su propio taller, y solo en ese', async () => {
    const { id } = a.admin;
    await prisma.usuario.update({ where: { id }, data: { telegramChatId: String(CHAT) } });

    expect(urls((await escribir('/reservar')).botones)).toEqual([paginaDe(A), paginaDe(A)]);

    // Quien también es cliente de su taller lo ve una sola vez.
    await crearCliente(prisma, a.tallerId, `admin@${A}.example`);
    expect(urls((await escribir('/reservar')).botones)).toEqual([paginaDe(A), paginaDe(A)]);
  });

  it('quien ya no trabaja en el taller no queda dando vueltas en "Ya soy cliente"', async () => {
    await prisma.usuario.update({
      where: { id: a.admin.id },
      data: {
        telegramChatId: String(CHAT),
        membresias: { updateMany: { where: {}, data: { activo: false } } },
      },
    });

    const { texto, botones } = await escribir('/reservar');

    expect(texto).toMatch(/nombre del taller/);
    expect(botones.map((b) => b.text)).toEqual(['Buscar talleres cerca', 'Ver el menú']);
  });

  it('una ficha archivada o un taller que no recibe reservas no se ofrece', async () => {
    await vincular();
    await crearCliente(prisma, b.tallerId, `cliente@${A}.example`);
    await prisma.cliente.update({
      where: { id: a.cliente.clienteId },
      data: { archivadoEn: new Date() },
    });
    await prisma.taller.update({
      where: { id: b.tallerId },
      data: { modoAcceso: 'SOLO_LECTURA' },
    });

    expect(urls((await escribir('/reservar')).botones).filter(Boolean)).toEqual([]);
  });

  it('un taller inexistente, suspendido o en solo lectura se explica igual y no abre nada', async () => {
    const inexistente = await escribir('/start reservar-no-existe');
    const invalido = await escribir('/start reservar-_');
    await prisma.taller.update({ where: { id: a.tallerId }, data: { modoAcceso: 'SOLO_LECTURA' } });
    const soloLectura = await escribir(`/start reservar-${A}`);
    await prisma.taller.update({ where: { id: a.tallerId }, data: { estado: 'SUSPENDIDO' } });
    const suspendido = await escribir(`/start reservar-${A}`);

    expect(inexistente.texto).toMatch(/no existe o no recibe reservas/);
    for (const respuesta of [inexistente, invalido, soloLectura, suspendido]) {
      expect(respuesta).toEqual({ texto: inexistente.texto, botones: [] });
    }
  });

  it('no convierte en enlace lo que el taller escribió en su nombre o dirección', async () => {
    await prisma.configuracionTaller.update({
      where: { tallerId: a.tallerId },
      data: { nombre: 'Gana en t.me/estafa', direccion: 'https://estafa.example @estafador' },
    });

    const { texto } = await escribir(`/start reservar-${A}`);

    expect(texto).not.toMatch(/:\/\/|@|\.[\p{L}\d]/u);
    expect(texto).toContain('Gana en t. me/estafa');
  });

  it('una actualización repetida no crea ninguna reserva', async () => {
    const primera = await escribir(`/start reservar-${A}`, 77);
    const repetida = await escribir(`/start reservar-${A}`, 77);

    expect(repetida).toEqual(primera);
    expect(await prisma.reserva.count()).toBe(0);
    expect(await prisma.solicitudInvitado.count()).toBe(0);
  });

  describe('enlace para el panel', () => {
    const enlace = (slug: string, token: string) =>
      conTaller(app.getHttpServer(), slug)
        .get('/notificaciones/telegram/reservas')
        .set('Authorization', token);

    it('el personal recibe el de su propio taller', async () => {
      await enlace(B, b.recepcion.token).expect(200, {
        disponible: true,
        url: `http://127.0.0.1:4010/telegram/chat?bot=tallerlab_test_bot&start=reservar-${B}`,
      });
    });

    it('un cliente no lo consulta', async () => {
      await enlace(A, a.cliente.token).expect(403);
    });

    it('si el subdominio no cabe en el enlace, lo dice', async () => {
      const largo = await crearTallerDePrueba(prisma, 'x'.repeat(56));

      await enlace(largo.slug, largo.admin.token).expect(200, { disponible: true, url: null });
    });
  });
});
