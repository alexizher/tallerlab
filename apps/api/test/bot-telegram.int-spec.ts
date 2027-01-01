import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import {
  RESERVA_REPOSITORIO,
  type ReservaRepositorio,
} from '../src/modules/agenda/domain/puertos.js';
import { ProgramadorCitas } from '../src/modules/agenda/infrastructure/programador-citas.js';
import {
  CLIENTE_TELEGRAM,
  type ClienteTelegram,
} from '../src/modules/notificaciones/domain/telegram.js';
import { ENVIADOR_CORREO, type MensajeCorreo } from '../src/shared/domain/index.js';
import { ENV, loadEnv } from '../src/shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { ContextoTaller } from '../src/shared/infrastructure/taller/contexto-taller.js';
import { OutboxDispatcher } from '../src/shared/outbox/outbox.dispatcher.js';
import {
  conTaller,
  crearCliente,
  crearTallerDePrueba,
  numeroOrden,
  type TallerDePrueba,
} from './apoyo/taller-de-prueba.js';

const SECRETO = 'telegram-webhook-para-pruebas';
const CHAT = 370001;
const OTRO_CHAT = 370002;
const A = 'bot-completo-a';
const B = 'bot-completo-b';
const HORA_MS = 3_600_000;
const DIA_MS = 24 * HORA_MS;

interface Boton {
  text: string;
  url?: string;
  web_app?: { url: string };
  callback_data?: string;
}

describe('Bot de Telegram (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let a: TallerDePrueba;
  let b: TallerDePrueba;
  let actualizacion = 5_000;
  const enviar = vi.fn<ClienteTelegram['enviar']>();
  const contestarToque = vi.fn<ClienteTelegram['contestarToque']>();
  const correos: MensajeCorreo[] = [];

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
      .overrideProvider(CLIENTE_TELEGRAM)
      .useValue({ enviar, contestarToque })
      .overrideProvider(ENVIADOR_CORREO)
      .useValue({ enviar: async (m: MensajeCorreo) => void correos.push(m) })
      .compile();
    app = mod.createNestApplication<NestExpressApplication>({ logger: ['error'] });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => app.close());

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, reserva, orden, bahia, configuracion_taller, telegram_intento, tarea_diaria, outbox, evento_procesado, notificacion CASCADE`;
    correos.length = 0;
    vi.resetAllMocks();
    enviar.mockResolvedValue({ tipo: 'ENVIADO' });
    contestarToque.mockResolvedValue();
    a = await crearTallerDePrueba(prisma, A);
    b = await crearTallerDePrueba(prisma, B);
    await prisma.configuracionTaller.create({
      data: { tallerId: a.tallerId, nombre: 'Motos Ana', direccion: 'Calle 10 # 5-20' },
    });
  });

  afterEach(async () => {
    await prisma.taller.updateMany({
      where: { slug: { in: [A, B] } },
      data: { modoAcceso: 'AUTOMATICO', estado: 'ACTIVO' },
    });
  });

  async function mandar(cuerpo: object) {
    const { body } = await request(app.getHttpServer())
      .post('/notificaciones/telegram/webhook')
      .set('X-Telegram-Bot-Api-Secret-Token', SECRETO)
      .send({ update_id: ++actualizacion, ...cuerpo })
      .expect(200);
    const botones = ((body.reply_markup?.inline_keyboard ?? []) as Boton[][]).flat();
    return { cuerpo: body, texto: body.text as string, botones };
  }
  const mensaje = (chat: number, datos: object) =>
    mandar({
      message: {
        ...datos,
        date: Math.floor(Date.now() / 1_000),
        chat: { id: chat, type: 'private' },
      },
    });
  const escribir = (text: string, chat = CHAT) => mensaje(chat, { text });
  const tocar = (data: string, chat = CHAT, from = chat) =>
    mandar({
      callback_query: {
        id: 'toque-1',
        from: { id: from },
        message: { message_id: 88, chat: { id: chat, type: 'private' } },
        data,
      },
    });
  const boton = (botones: Boton[], texto: RegExp): string => {
    const dato = botones.find((x) => texto.test(x.text))?.callback_data;
    if (!dato) throw new Error(`No hay botón ${texto}: ${botones.map((x) => x.text).join(', ')}`);
    return dato;
  };
  const vincular = (usuarioId = a.cliente.id, chat = CHAT) =>
    prisma.usuario.update({
      where: { id: usuarioId },
      data: { telegramChatId: String(chat), telegramActualizacion: 1 },
    });

  const crearMoto = (t: TallerDePrueba, placa: string, clienteId = t.cliente.clienteId) =>
    prisma.moto.create({
      data: {
        tallerId: t.tallerId,
        clienteId,
        placa,
        marca: 'MXT',
        modelo: 'QTR',
        cilindraje: 125,
        kmActual: 1,
        kmActualEn: new Date(),
      },
    });

  async function crearOrden(t: TallerDePrueba, placa: string, clienteId?: string) {
    const moto = await crearMoto(t, placa, clienteId);
    return prisma.orden.create({
      data: {
        tallerId: t.tallerId,
        numero: numeroOrden(),
        motoId: moto.id,
        mecanicoId: t.mecanico.id,
        estado: 'ESPERANDO_APROBACION',
        kmIngreso: 1,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'firma',
        total: 80_000,
      },
    });
  }

  const proponer = (ordenId: string, datos: object = {}) =>
    prisma.propuestaRepuesto.create({
      data: {
        tallerId: a.tallerId,
        ordenId,
        descripcion: 'Pastillas de freno',
        cantidad: 1,
        precioUnitario: 50_000,
        motivo: 'Están gastadas',
        ...datos,
      },
    });
  const estadoDe = async (id: string) =>
    (await prisma.propuestaRepuesto.findUniqueOrThrow({ where: { id } })).estado;

  describe('menú', () => {
    it('sin cuenta ofrece vincularla; con cuenta, todas las opciones', async () => {
      const antes = await escribir('/start');
      expect(antes.botones.map((x) => x.text)).toEqual([
        'Reservar cita',
        'Ya soy cliente',
        'Buscar talleres cerca',
      ]);

      await vincular();
      const { botones } = await escribir('/menu');
      expect(botones.map((x) => x.text)).toEqual([
        'Reservar cita',
        'Estado de mi vehículo',
        'Repuestos por aprobar',
        'Mis citas',
        'Buscar talleres cerca',
      ]);
    });

    it('un botón cambia el mensaje donde está y se contesta el toque', async () => {
      const { cuerpo } = await tocar('menu');
      expect(cuerpo).toMatchObject({
        method: 'editMessageText',
        message_id: 88,
        chat_id: String(CHAT),
      });
      expect(contestarToque).toHaveBeenCalledWith('toque-1');
    });

    it('un botón desconocido o de otra persona no hace nada', async () => {
      expect((await tocar('zz:1')).texto).toMatch(/bot de TallerLab/);
      expect((await tocar('menu', CHAT, OTRO_CHAT)).cuerpo).toEqual({});
    });

    it('sin cuenta, los comandos piden vincularla', async () => {
      for (const comando of ['/estado', '/repuestos', '/citas'])
        expect((await escribir(comando)).texto).toMatch(/vincula tu cuenta/);
    });
  });

  it('a una cuenta sin ficha de cliente le explica por qué y cómo cambiarla', async () => {
    await vincular(a.admin.id);
    for (const texto of ['/cliente', '/estado', '/repuestos', '/citas', 'PLA66F']) {
      const respuesta = await escribir(texto);
      expect(respuesta.texto).toMatch(
        /no es cliente de ningún taller[^]*\/stop y después \/cliente/,
      );
      expect(respuesta.botones.map((x) => x.text)).toEqual([
        'Reservar cita',
        'Buscar talleres cerca',
        'Ver el menú',
      ]);
    }
    expect(correos).toHaveLength(0);
  });

  describe('ya soy cliente', () => {
    const codigoDelCorreo = () => /&start=([\w-]{43})/.exec(correos[0]?.texto ?? '')?.[1];

    it('pide el correo, manda el enlace y al abrirlo vincula el chat', async () => {
      const pide = await tocar('cliente');
      expect(pide.cuerpo).toMatchObject({
        method: 'sendMessage',
        reply_markup: { force_reply: true },
      });
      expect(pide.texto).toMatch(/tu correo o la placa/);

      await escribir(` CLIENTE@${A}.example `);
      await vi.waitFor(() => expect(correos).toHaveLength(1));
      expect(correos[0]?.para).toBe(`cliente@${A}.example`);

      const listo = await escribir(`/start ${codigoDelCorreo()}`);
      expect(listo.texto).toMatch(/^Listo/);
      const { telegramChatId } = await prisma.usuario.findUniqueOrThrow({
        where: { id: a.cliente.id },
      });
      expect(telegramChatId).toBe(String(CHAT));
      expect((await escribir('/cliente')).texto).toMatch(/ya está vinculado/);
    });

    it('dice qué escribir a quien lo pide con sus palabras o escribe mal el dato', async () => {
      for (const texto of ['Ya soy cliente', 'ya soy cliente.', '/cliente', 'hola', '/estado'])
        expect((await escribir(texto)).texto).toMatch(/tu correo o la placa/);
      for (const texto of ['cliente@gmail', 'AB12', '3001234567'])
        expect((await escribir(texto)).texto).toMatch(/no parece un correo ni una placa/);
      expect(correos).toHaveLength(0);
    });

    it('con la placa manda el enlace al correo del dueño, sin mostrarlo', async () => {
      await crearMoto(a, 'PLA11A');
      const respuesta = await escribir(' pla-11a ');
      await vi.waitFor(() => expect(correos).toHaveLength(1));
      expect(correos[0]?.para).toBe(`cliente@${A}.example`);
      expect(JSON.stringify(respuesta.cuerpo)).not.toContain(A);
      expect((await escribir('ZZZ99Z')).cuerpo).toEqual(respuesta.cuerpo);
      expect(respuesta.texto).toMatch(/puedes reservar sin cuenta/);
      expect(respuesta.botones.map((x) => x.text)).toEqual(['Reservar cita']);

      expect((await escribir(`/start ${codigoDelCorreo()}`)).texto).toMatch(/^Listo/);
    });

    it('una placa con dueños distintos en dos talleres le escribe a cada uno', async () => {
      await crearMoto(a, 'PLA22B');
      await crearMoto(b, 'PLA22B');
      await escribir('PLA22B');
      await vi.waitFor(() => expect(correos).toHaveLength(2));
      expect(correos.map((c) => c.para).sort()).toEqual([
        `cliente@${A}.example`,
        `cliente@${B}.example`,
      ]);
      const codigos = correos.map((c) => /&start=([\w-]{43})/.exec(c.texto)?.[1]);
      expect(new Set(codigos).size).toBe(2);
    });

    it('una placa solo se puede pedir 3 veces por hora', async () => {
      await crearMoto(a, 'PLA33C');
      for (let i = 0; i < 4; i++) await escribir('PLA33C', CHAT + 20 + i);
      await escribir(`cliente@${B}.example`);
      await vi.waitFor(() => expect(correos.at(-1)?.para).toBe(`cliente@${B}.example`));
      expect(correos).toHaveLength(4);
    });

    it('una persona recibe máximo 3 enlaces por hora, sumando su correo y sus placas', async () => {
      await crearMoto(a, 'PLA44D');
      await crearMoto(a, 'PLA55E');
      const datos = [`cliente@${A}.example`, 'PLA44D', 'PLA55E', 'PLA44D', 'PLA55E'];
      for (const [i, dato] of datos.entries()) {
        const antes = await prisma.telegramIntento.count();
        expect((await escribir(dato, CHAT + 30 + i)).texto).toMatch(/Si ese dato/);
        // Cada solicitud anota dos intentos: el del chat y el del destinatario.
        await vi.waitFor(async () => expect(await prisma.telegramIntento.count()).toBe(antes + 2));
      }
      await escribir(`cliente@${B}.example`);
      await vi.waitFor(() => expect(correos.at(-1)?.para).toBe(`cliente@${B}.example`));
      expect(correos.filter((c) => c.para === `cliente@${A}.example`)).toHaveLength(3);
    });

    it('responde igual con un correo que no existe, y no guarda ni el correo ni el chat', async () => {
      const existe = await escribir(`cliente@${A}.example`);
      const noExiste = await escribir('nadie@example.com');
      await vi.waitFor(() => expect(correos).toHaveLength(1));

      expect(noExiste.cuerpo).toEqual(existe.cuerpo);
      const guardado = JSON.stringify(await prisma.telegramIntento.findMany());
      expect(guardado).not.toContain('nadie');
      expect(guardado).not.toContain(String(CHAT));
    });

    it('el personal sin ficha de cliente y las fichas archivadas no reciben enlace', async () => {
      await prisma.cliente.update({
        where: { id: a.cliente.clienteId },
        data: { archivadoEn: new Date() },
      });
      await escribir(`mecanico@${A}.example`);
      await escribir(`cliente@${A}.example`);
      // El tercero sí recibe: cuando llega el suyo, los anteriores ya se decidieron.
      await escribir(`cliente@${B}.example`);
      await vi.waitFor(() => expect(correos).toHaveLength(1));
      expect(correos[0]?.para).toBe(`cliente@${B}.example`);
    });

    it('limita las solicitudes por correo y por chat', async () => {
      for (let i = 0; i < 4; i++) await escribir(`cliente@${A}.example`, CHAT + 10 + i);
      await vi.waitFor(() => expect(correos).toHaveLength(3));

      for (let i = 0; i < 5; i++)
        expect((await escribir(`x${i}@example.com`)).texto).toMatch(/Si ese dato/);
      expect((await escribir('x6@example.com')).texto).toMatch(/Espera una hora/);
      expect(correos).toHaveLength(3);
    });
  });

  it('un chat que ya pasó su límite no gasta el cupo de un correo ajeno', async () => {
    for (let i = 0; i < 5; i++) await escribir(`x${i}@example.com`, OTRO_CHAT);
    for (let i = 0; i < 3; i++)
      expect((await escribir(`cliente@${A}.example`, OTRO_CHAT)).texto).toMatch(/Espera una hora/);

    await escribir(`cliente@${A}.example`);
    await vi.waitFor(() => expect(correos).toHaveLength(1));
  });

  describe('estado', () => {
    it('muestra las órdenes propias en cada taller, con su cuenta', async () => {
      await vincular();
      const { clienteId } = await crearCliente(prisma, b.tallerId, `cliente@${A}.example`);
      const orden = await crearOrden(a, 'AAA11A');
      await crearOrden(b, 'BBB22B', clienteId);
      await crearOrden(b, 'CCC33C');

      const { texto, botones } = await escribir('/estado');

      expect(texto).toContain('AAA11A');
      expect(texto).toContain('Motos Ana');
      expect(texto).toMatch(/80\.000/);
      expect(texto).toContain('BBB22B');
      expect(texto).not.toContain('CCC33C');
      expect(botones.map((x) => x.url)).toContain(
        `https://${A}.tallerlab.test/mi-moto/orden/${orden.id}`,
      );
    });

    it('un taller suspendido no se consulta', async () => {
      await vincular();
      await crearOrden(a, 'AAA11A');
      await prisma.taller.update({ where: { id: a.tallerId }, data: { estado: 'SUSPENDIDO' } });
      expect((await escribir('/estado')).texto).toMatch(/No tienes vehículos/);
    });
  });

  describe('repuestos', () => {
    it('muestra el valor, pide confirmar y aprueba', async () => {
      await vincular();
      const orden = await crearOrden(a, 'AAA11A');
      const propuesta = await proponer(orden.id);

      const lista = await escribir('/repuestos');
      const detalle = await tocar(boton(lista.botones, /Pastillas/));
      expect(detalle.texto).toMatch(/50\.000/);
      expect(await estadoDe(propuesta.id)).toBe('PENDIENTE');

      const aprobar = boton(detalle.botones, /Sí, aprobar/);
      expect((await tocar(aprobar)).texto).toMatch(/^Aprobaste/);
      expect(await estadoDe(propuesta.id)).toBe('APROBADA');
      expect((await tocar(aprobar)).texto).toMatch(/ya se decidió/);
    });

    it('si la pieza la trae el cliente, pide confirmarlo en vez de aprobar un valor', async () => {
      await vincular();
      const propuesta = await proponer((await crearOrden(a, 'AAA11A')).id, {
        procedencia: 'TRAIDO_POR_CLIENTE',
        precioUnitario: 0,
      });

      const detalle = await tocar(boton((await escribir('/repuestos')).botones, /Pastillas/));
      const respuesta = await tocar(boton(detalle.botones, /Confirmo que lo traigo/));

      expect(respuesta.texto).toMatch(/Entrégalo en el taller/);
      expect(await estadoDe(propuesta.id)).toBe('APROBADA');
    });

    it('rechazar también pide confirmar', async () => {
      await vincular();
      const propuesta = await proponer((await crearOrden(a, 'AAA11A')).id);
      const lista = await escribir('/repuestos');
      const detalle = await tocar(boton(lista.botones, /Pastillas/));
      const pregunta = await tocar(boton(detalle.botones, /^Rechazar/));
      expect(await estadoDe(propuesta.id)).toBe('PENDIENTE');
      await tocar(boton(pregunta.botones, /Sí, rechazar/));
      expect(await estadoDe(propuesta.id)).toBe('RECHAZADA');
    });

    it('otra persona no ve ni decide el repuesto, aunque copie el botón', async () => {
      await vincular();
      await vincular(b.cliente.id, OTRO_CHAT);
      const propuesta = await proponer((await crearOrden(a, 'AAA11A')).id);
      const detalle = await tocar(boton((await escribir('/repuestos')).botones, /Pastillas/));
      const aprobar = boton(detalle.botones, /Sí, aprobar/);

      expect((await tocar(aprobar, OTRO_CHAT)).texto).not.toContain('Pastillas');
      expect((await tocar(aprobar, CHAT + 50)).texto).toMatch(/vincula tu cuenta/);
      expect(await estadoDe(propuesta.id)).toBe('PENDIENTE');
    });

    it('si el taller cambió el precio, el botón viejo muestra el valor nuevo sin aprobar', async () => {
      await vincular();
      const propuesta = await proponer((await crearOrden(a, 'AAA11A')).id);
      const detalle = await tocar(boton((await escribir('/repuestos')).botones, /Pastillas/));
      await prisma.propuestaRepuesto.update({
        where: { id: propuesta.id },
        data: { precioUnitario: 90_000 },
      });

      const respuesta = await tocar(boton(detalle.botones, /Sí, aprobar/));

      expect(respuesta.texto).toMatch(/cambió este repuesto/);
      expect(respuesta.texto).toMatch(/90\.000/);
      expect(await estadoDe(propuesta.id)).toBe('PENDIENTE');
    });

    it('con el taller en solo lectura no guarda la decisión', async () => {
      await vincular();
      const propuesta = await proponer((await crearOrden(a, 'AAA11A')).id);
      const detalle = await tocar(boton((await escribir('/repuestos')).botones, /Pastillas/));
      await prisma.taller.update({
        where: { id: a.tallerId },
        data: { modoAcceso: 'SOLO_LECTURA' },
      });
      const respuesta = await tocar(boton(detalle.botones, /Sí, aprobar/));
      expect(respuesta.texto).toMatch(/No se guardó nada/);
      expect(await estadoDe(propuesta.id)).toBe('PENDIENTE');
    });

    it('con pago anticipado manda a la página de la orden', async () => {
      await vincular();
      const orden = await crearOrden(a, 'AAA11A');
      await proponer(orden.id, { requierePagoAnticipado: true });
      const { botones } = await tocar(boton((await escribir('/repuestos')).botones, /Pastillas/));
      expect(botones[0]).toEqual({
        text: 'Aprobar y pagar',
        url: `https://${A}.tallerlab.test/mi-moto/orden/${orden.id}`,
      });
      expect(botones.some((x) => /Sí, aprobar/.test(x.text))).toBe(false);
    });

    it('el aviso del repuesto trae los botones y sirven tal cual', async () => {
      await vincular();
      const propuesta = await proponer((await crearOrden(a, 'AAA11A')).id);
      await prisma.telegramLimite.update({ where: { id: 1 }, data: { proximoEnvio: new Date(0) } });
      await prisma.outbox.create({
        data: {
          id: randomUUID(),
          tallerId: a.tallerId,
          tipo: 'ordenes.repuesto_propuesto',
          agregadoId: propuesta.ordenId,
          payload: { propuestaId: propuesta.id, descripcion: 'Pastillas de freno', total: 50_000 },
          ocurridoEn: new Date(),
        },
      });
      await app.get(OutboxDispatcher).dispatchBatch();

      const botones = enviar.mock.calls[0]?.[2] ?? [];
      expect(botones.map((x) => x.texto)).toEqual(['Aprobar', 'Rechazar']);
      const [aprobar] = botones;
      if (!aprobar || !('accion' in aprobar)) throw new Error('El botón no es una acción');
      expect((await tocar(aprobar.accion)).texto).toMatch(/¿Lo apruebas\?/);
    });
  });

  describe('citas', () => {
    const semana = Array.from({ length: 7 }, (_, dia) => ({ dia, abre: '08:00', cierra: '18:00' }));

    async function citaEn(ms: number, t = a) {
      const bahia = await prisma.bahia.create({
        data: { tallerId: t.tallerId, nombre: `B-${randomUUID().slice(0, 6)}` },
      });
      await prisma.configuracionTaller.upsert({
        where: { tallerId: t.tallerId },
        create: { tallerId: t.tallerId, nombre: 'B', horario: semana },
        update: { horario: semana },
      });
      const moto = await crearMoto(t, `CIT${10 + Math.floor(Math.random() * 89)}A`);
      const inicio = new Date(Math.floor((Date.now() + ms) / 60_000) * 60_000);
      return prisma.reserva.create({
        data: {
          tallerId: t.tallerId,
          motoId: moto.id,
          bahiaId: bahia.id,
          inicio,
          fin: new Date(inicio.getTime() + HORA_MS),
        },
      });
    }
    const leer = (id: string) => prisma.reserva.findUniqueOrThrow({ where: { id } });
    const abrir = async () => tocar(boton((await escribir('/citas')).botones, /CIT/));

    it('confirma, cambia la hora y borra la confirmación anterior', async () => {
      await vincular();
      const cita = await citaEn(3 * DIA_MS);

      await tocar(boton((await abrir()).botones, /^Voy/));
      expect((await leer(cita.id)).confirmadaEn).not.toBeNull();

      const vieja = await abrir();
      const dias = await tocar(boton(vieja.botones, /Cambiar hora/));
      const horas = await tocar(dias.botones.at(-1)!.callback_data!);
      const listo = await tocar(horas.botones[0]!.callback_data!);
      expect(listo.texto).toMatch(/tu cita quedó para/);

      const movida = await leer(cita.id);
      expect(movida.inicio).not.toEqual(cita.inicio);
      expect(movida.confirmadaEn).toBeNull();
      // Los botones de la hora anterior ya no cancelan la cita nueva.
      const vencido = await tocar(boton(vieja.botones, /Cancelar/));
      expect(vencido.texto).toMatch(/cambió de hora/);
    });

    it('cancela tras confirmar y libera el cupo', async () => {
      await vincular();
      const cita = await citaEn(3 * DIA_MS);
      const pregunta = await tocar(boton((await abrir()).botones, /Cancelar/));
      expect((await leer(cita.id)).estado).toBe('ACTIVA');
      await tocar(boton(pregunta.botones, /Sí, cancelar/));
      expect((await leer(cita.id)).estado).toBe('CANCELADA');
    });

    it('confirmar no revive una cita que el taller canceló o movió al mismo tiempo', async () => {
      const cita = await citaEn(3 * DIA_MS);
      const confirmar = (inicio: Date) =>
        ContextoTaller.ejecutar(a.tallerId, () =>
          app
            .get<ReservaRepositorio>(RESERVA_REPOSITORIO, { strict: false })
            .confirmar(cita.id, inicio, new Date()),
        );
      expect(await confirmar(new Date(cita.inicio.getTime() - HORA_MS))).toBe(false);
      await prisma.reserva.update({ where: { id: cita.id }, data: { estado: 'CANCELADA' } });
      expect(await confirmar(cita.inicio)).toBe(false);
      expect(await leer(cita.id)).toMatchObject({ estado: 'CANCELADA', confirmadaEn: null });
    });

    it('una fecha falsificada en el botón no rompe el bot', async () => {
      await vincular();
      const cita = await citaEn(3 * DIA_MS);
      for (const codigo of ['cd', 'ch'])
        expect((await tocar(`${codigo}:${cita.id}:zzzzzzzzzzzz`)).texto).toMatch(/Esa cita/);
      expect((await leer(cita.id)).inicio).toEqual(cita.inicio);
    });

    it('a menos de 2 horas no cancela', async () => {
      await vincular();
      const cita = await citaEn(HORA_MS);
      const pregunta = await tocar(boton((await abrir()).botones, /Cancelar/));
      expect((await tocar(boton(pregunta.botones, /Sí, cancelar/))).texto).toMatch(/2 horas/);
      expect((await leer(cita.id)).estado).toBe('ACTIVA');
    });

    it('con el taller en solo lectura no cambia nada', async () => {
      await vincular();
      const cita = await citaEn(3 * DIA_MS);
      const { botones } = await abrir();
      await prisma.taller.update({
        where: { id: a.tallerId },
        data: { modoAcceso: 'SOLO_LECTURA' },
      });
      expect((await tocar(boton(botones, /^Voy/))).texto).toMatch(/no recibe cambios/);
      expect((await leer(cita.id)).confirmadaEn).toBeNull();
    });

    it('la cita de otra persona no aparece ni se cancela', async () => {
      await vincular();
      await vincular(b.cliente.id, OTRO_CHAT);
      const cita = await citaEn(3 * DIA_MS);
      const pregunta = await tocar(boton((await abrir()).botones, /Cancelar/));
      expect((await escribir('/citas', OTRO_CHAT)).texto).toMatch(/No tienes citas/);
      await tocar(boton(pregunta.botones, /Sí, cancelar/), OTRO_CHAT);
      expect((await leer(cita.id)).estado).toBe('ACTIVA');
    });

    it('el día antes manda un solo recordatorio con botones que sirven', async () => {
      await vincular();
      const cita = await citaEn(3 * DIA_MS);
      const diaAntes = new Date(cita.inicio.getTime() - DIA_MS);
      const nueve = new Date(
        `${new Date(diaAntes.getTime() - 5 * HORA_MS).toISOString().slice(0, 10)}T09:05:00-05:00`,
      );
      const programador = app.get(ProgramadorCitas);
      await prisma.telegramLimite.update({ where: { id: 1 }, data: { proximoEnvio: new Date(0) } });

      expect(await programador.correrSiToca(new Date(nueve.getTime() - HORA_MS))).toBe(false);
      expect(await programador.correrSiToca(nueve)).toBe(true);
      expect(await programador.correrSiToca(nueve)).toBe(false);
      await app.get(OutboxDispatcher).dispatchBatch();

      expect(enviar).toHaveBeenCalledTimes(1);
      const [chat, texto, botones = []] = enviar.mock.calls[0]!;
      expect(chat).toBe(String(CHAT));
      expect(texto).toMatch(/Mañana tienes cita/);
      const [voy] = botones;
      if (!voy || !('accion' in voy)) throw new Error('El botón no es una acción');
      await tocar(voy.accion);
      expect((await leer(cita.id)).confirmadaEn).not.toBeNull();
    });
  });

  describe('avisos al mecánico', () => {
    it('le avisa la orden asignada y la decisión del cliente', async () => {
      await vincular(a.mecanico.id, OTRO_CHAT);
      const orden = await crearOrden(a, 'AAA11A');
      await prisma.orden.update({ where: { id: orden.id }, data: { mecanicoId: null } });
      await conTaller(app.getHttpServer(), A)
        .patch(`/ordenes/${orden.id}/mecanico`)
        .set('Authorization', a.admin.token)
        .send({ mecanicoId: a.mecanico.id, version: 0 })
        .expect((r) => expect([200, 204]).toContain(r.status));
      await prisma.telegramLimite.update({ where: { id: 1 }, data: { proximoEnvio: new Date(0) } });
      await app.get(OutboxDispatcher).dispatchBatch();
      expect(enviar.mock.calls.map(([chat, texto]) => [chat, texto.split('\n')[1]])).toEqual([
        [String(OTRO_CHAT), 'Te asignaron esta orden.'],
      ]);
    });
  });

  describe('talleres cercanos', () => {
    const ubicar = (t: TallerDePrueba, latitud: number, longitud: number) =>
      prisma.configuracionTaller.upsert({
        where: { tallerId: t.tallerId },
        create: { tallerId: t.tallerId, nombre: 'Motos Beto', latitud, longitud },
        update: { latitud, longitud },
      });
    const buscar = () => mensaje(CHAT, { location: { latitude: 6.2442, longitude: -75.5812 } });

    it('pide la ubicación con el botón de Telegram', async () => {
      const { cuerpo } = await tocar('cerca');
      expect(cuerpo.method).toBe('sendMessage');
      expect(cuerpo.reply_markup.keyboard[0][0]).toMatchObject({ request_location: true });
    });

    it('ordena por distancia y deja por fuera a los lejanos y a los que no aparecen', async () => {
      expect((await buscar()).texto).toMatch(/No encontramos/);
      await ubicar(a, 6.3, -75.56);
      await ubicar(b, 6.25, -75.58);
      const { texto, botones } = await buscar();
      expect(texto.indexOf('Motos Beto')).toBeLessThan(texto.indexOf('Motos Ana'));
      expect(botones[0]?.web_app?.url).toBe(`https://${B}.tallerlab.test/reservar?origen=telegram`);
      await ubicar(b, 4.711, -74.0721);
      await prisma.taller.update({
        where: { id: a.tallerId },
        data: { modoAcceso: 'SOLO_LECTURA' },
      });
      expect((await buscar()).texto).toMatch(/No encontramos/);
    });

    it('el administrador guarda y quita la ubicación de su taller; otros no', async () => {
      const ubicacion = { latitud: 6.25, longitud: -75.58 };
      const cambiar = (token: string, valor: object | null) =>
        conTaller(app.getHttpServer(), A)
          .patch('/configuracion')
          .set('Authorization', token)
          .send({ ubicacion: valor });
      expect((await cambiar(a.admin.token, ubicacion).expect(200)).body.ubicacion).toEqual(
        ubicacion,
      );
      await cambiar(a.recepcion.token, null).expect(403);
      await cambiar(a.admin.token, { latitud: 91, longitud: 0 }).expect(400);
      expect((await cambiar(a.admin.token, null).expect(200)).body.ubicacion).toBeNull();
    });
  });
});
