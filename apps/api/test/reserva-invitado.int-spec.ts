import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage, type ThrottlerStorageService } from '@nestjs/throttler';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ENVIADOR_CORREO, type EnviadorCorreo } from '../src/shared/domain/index.js';
import { instanteColombia, RELOJ } from '../src/shared/domain/index.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba, type TallerDePrueba } from './apoyo/taller-de-prueba.js';

type Mensaje = Parameters<EnviadorCorreo['enviar']>[0];

const LUNES = '2030-01-14';
const semana = [
  { dia: 0, cerrado: true },
  ...[1, 2, 3, 4, 5, 6].map((dia) => ({ dia, abre: '08:00', cierra: '12:00' })),
];
const a = (hora: string) => instanteColombia(LUNES, hora).toISOString();

describe('Reservar como invitado, con confirmación por correo (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let taller: TallerDePrueba;
  let otro: TallerDePrueba;
  let paqueteId: string;
  let paqueteOtro: string;
  const correos: Mensaje[] = [];
  const reloj = { ahora: () => instanteColombia('2030-01-06', '12:00') };
  const enTaller = () => conTaller(app.getHttpServer(), 'taller-invitado-a');
  const enOtro = () => conTaller(app.getHttpServer(), 'taller-invitado-b');

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RELOJ)
      .useValue(reloj)
      .overrideProvider(ENVIADOR_CORREO)
      .useValue({ enviar: async (m: Mensaje) => void correos.push(m) })
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  /** El límite de 5 por minuto se prueba aparte; en el resto no debe interferir. */
  function limpiarLimite(): void {
    const limite = app.get<ThrottlerStorageService>(ThrottlerStorage, { strict: false });
    limite.storage.clear();
    (limite as unknown as { hitExpirations: Map<string, unknown> }).hitExpirations.clear();
  }

  /** Un taller con horario, una bahía y un paquete de una hora. */
  async function prepararAgenda(tallerId: string): Promise<string> {
    await prisma.configuracionTaller.create({
      data: { tallerId, nombre: 'Taller Ejemplo', horario: semana },
    });
    await prisma.bahia.create({ data: { tallerId, nombre: 'Bahía 1' } });
    const paquete = await prisma.paqueteServicio.create({
      data: { tallerId, nombre: 'General', precioManoObra: 80000, minutosEstimados: 60 },
    });
    return paquete.id;
  }

  beforeEach(async () => {
    correos.length = 0;
    reloj.ahora = () => instanteColombia('2030-01-06', '12:00');
    limpiarLimite();
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, reserva, solicitud_invitado, paquete_servicio, bahia, configuracion_taller, dia_cerrado, codigo_otp, refresh_token, auditoria, outbox CASCADE`;
    taller = await crearTallerDePrueba(prisma, 'taller-invitado-a');
    otro = await crearTallerDePrueba(prisma, 'taller-invitado-b');
    paqueteId = await prepararAgenda(taller.tallerId);
    paqueteOtro = await prepararAgenda(otro.tallerId);
  });

  const datos = (extra: Record<string, unknown> = {}) => ({
    nombre: 'Zoe Sentinela',
    email: 'ana@correo.example',
    placa: 'ABC12D',
    marca: 'Kuntur',
    modelo: 'KMAX',
    cilindraje: 155,
    kmActual: 12000,
    paqueteId,
    inicio: a('09:00'),
    aceptaTratamientoDatos: true,
    ...extra,
  });

  const fichas = (email: string) =>
    prisma.cliente.findMany({ where: { usuario: { email } }, include: { motos: true } });

  const pedir = (extra: Record<string, unknown> = {}, en = enTaller) =>
    en().post('/reservas/invitado').send(datos(extra));

  /** Token del enlace del último correo de confirmación a ese buzón. */
  function tokenDelCorreo(para: string): string {
    const correo = correos
      .filter((c) => c.para === para && c.texto.includes('/reservar/confirmar#'))
      .at(-1);
    return /\/reservar\/confirmar#([A-Za-z0-9_-]{32})/.exec(correo?.texto ?? '')?.[1] ?? '';
  }

  const confirmar = (token: string, en = enTaller) =>
    en().post('/reservas/invitado/confirmar').send({ token });

  /** Pide y confirma de una vez. */
  async function reservar(extra: Record<string, unknown> = {}, en = enTaller) {
    const email = String(extra['email'] ?? 'ana@correo.example');
    await pedir(extra, en).expect(202);
    return confirmar(tokenDelCorreo(email), en);
  }

  const conteos = async () => ({
    usuarios: await prisma.usuario.count(),
    clientes: await prisma.cliente.count(),
    motos: await prisma.moto.count(),
    reservas: await prisma.reserva.count(),
  });

  it('un eléctrico se reserva sin cilindraje y queda registrado así', async () => {
    await pedir({ motor: 'ELECTRICO' }).expect(400);
    const r = await reservar({ motor: 'ELECTRICO', cilindraje: null });
    expect(r.status).toBe(201);
    const [ficha] = await fichas('ana@correo.example');
    expect(ficha?.motos[0]).toMatchObject({ motor: 'ELECTRICO', cilindraje: null });
  });

  it('confirma una solicitud guardada antes de que existiera el tipo de motor', async () => {
    await pedir().expect(202);
    await prisma.$executeRaw`UPDATE solicitud_invitado SET datos = datos - 'motor'`;
    expect((await confirmar(tokenDelCorreo('ana@correo.example'))).status).toBe(201);
  });

  it('la cita pedida desde Telegram queda marcada en la agenda de ese taller y en ninguna otra', async () => {
    const res = await reservar({ origen: 'TELEGRAM' });
    expect(res.status).toBe(201);
    const agenda = (en: typeof enTaller, token: string) =>
      en().get(`/reservas?desde=${LUNES}&hasta=${LUNES}`).set('Authorization', token).expect(200);

    const enA = await agenda(enTaller, taller.recepcion.token);
    const enB = await agenda(enOtro, otro.recepcion.token);

    expect(enA.body).toEqual([expect.objectContaining({ placa: 'ABC12D', origen: 'TELEGRAM' })]);
    expect(enB.body).toEqual([]);
  });

  it('sin origen es una reserva de la web, también si la solicitud es anterior a ese dato', async () => {
    await pedir().expect(202);
    await prisma.$executeRaw`UPDATE solicitud_invitado SET datos = datos - 'origen'`;
    expect((await confirmar(tokenDelCorreo('ana@correo.example'))).status).toBe(201);
    expect((await prisma.reserva.findFirstOrThrow()).origen).toBe('WEB');
  });

  describe('la solicitud', () => {
    it('no crea usuario, cliente, moto ni reserva: solo guarda la solicitud y manda el correo', async () => {
      const antes = await conteos();

      const res = await pedir({ telefono: '300 123 4567' }).expect(202);

      expect(res.body).toEqual({ mensaje: 'Te enviamos un correo para confirmar la cita' });
      expect(await conteos()).toEqual(antes);
      expect(correos).toHaveLength(1);
      const fila = await prisma.solicitudInvitado.findFirstOrThrow();
      const token = tokenDelCorreo('ana@correo.example');
      expect(fila.hashToken).not.toBe(token);
      expect(JSON.stringify(fila)).not.toContain(token);
      expect(JSON.stringify(fila.datos)).not.toContain('3001234567');
      expect(fila.expiraEn.getTime() - fila.creadaEn.getTime()).toBe(30 * 60_000);
    });

    it('responde exactamente igual con correo nuevo, de un cliente, del personal o con placa ajena', async () => {
      await prisma.moto.create({
        data: {
          tallerId: taller.tallerId,
          clienteId: taller.cliente.clienteId,
          placa: 'ZZZ99Z',
          marca: 'Nativa',
          modelo: 'NB 125',
          anio: 2024,
          cilindraje: 125,
          kmActual: 100,
          kmActualEn: new Date(),
        },
      });
      const antes = await conteos();
      const casos = [
        { email: 'nuevo@correo.example' },
        { email: 'cliente@taller-invitado-a.example' },
        { email: 'admin@taller-invitado-a.example' },
        { email: 'otro@correo.example', placa: 'ZZZ99Z' },
        { email: 'cliente@taller-invitado-a.example', placa: 'ZZZ99Z' },
      ];

      const respuestas = [];
      for (const caso of casos) {
        const res = await pedir(caso).expect(202);
        respuestas.push({
          status: res.status,
          body: res.body,
          cabeceras: Object.keys(res.headers).sort(),
        });
        limpiarLimite();
      }

      for (const r of respuestas) expect(r).toEqual(respuestas[0]);
      expect(await conteos()).toEqual(antes);
    });

    it('el correo usa una plantilla fija: no lleva el nombre ni el motivo escritos', async () => {
      await pedir({ motivo: 'Visita http://malo.example/pago ya' }).expect(202);

      const correo = correos[0];
      expect(correo?.para).toBe('ana@correo.example');
      expect(`${correo?.asunto}\n${correo?.texto}`).not.toMatch(/Zoe|Sentinela|malo\.example|pago/);
      expect(correo?.texto).toContain('Taller Ejemplo');
      expect(correo?.texto).toContain('/reservar/confirmar#');
    });

    it('limita a 3 solicitudes por correo cada 30 minutos con la misma respuesta y sin más correos', async () => {
      const respuestas = [];
      for (let i = 0; i < 4; i += 1) {
        respuestas.push(await pedir().expect(202));
        limpiarLimite();
      }

      expect(new Set(respuestas.map((r) => JSON.stringify(r.body))).size).toBe(1);
      expect(correos).toHaveLength(3);
      expect(await prisma.solicitudInvitado.count()).toBe(3);
      await pedir({ email: 'beto@correo.example' }).expect(202);
      expect(correos).toHaveLength(4);
    });

    it('limita las solicitudes por minuto y por IP', async () => {
      for (let i = 0; i < 5; i += 1) {
        await pedir({ nombre: '' }).expect(400);
      }
      await pedir({ nombre: '' }).expect(429);
    });

    it.each([
      ['sin aceptar el tratamiento de datos', { aceptaTratamientoDatos: false }],
      ['con correo inválido', { email: 'sin-arroba' }],
      ['con placa de carro en un taller de motos', { placa: 'ABC123', cilindraje: 1598 }],
      ['con celular inválido', { telefono: '6041234567' }],
      ['sin nombre', { nombre: '' }],
      ['con una dirección en el nombre', { nombre: 'Visita malo.example/pago' }],
      ['con salto de línea en el nombre', { nombre: 'Ana\nPérez' }],
      ['con nombre de más de 80 letras', { nombre: 'a'.repeat(81) }],
      ['con cilindraje fuera de rango', { cilindraje: 10 }],
      ['con un servicio que no es uuid', { paqueteId: 'no-es-uuid' }],
    ])('rechaza la solicitud %s con 400 y no guarda nada', async (_caso, cambio) => {
      await pedir(cambio).expect(400);

      expect(await prisma.solicitudInvitado.count()).toBe(0);
      expect(correos).toHaveLength(0);
    });

    it('rechaza una hora que no es un cupo libre sin guardar nada', async () => {
      await pedir({ inicio: a('13:00') }).expect(409);

      expect(await prisma.solicitudInvitado.count()).toBe(0);
      expect(correos).toHaveLength(0);
    });

    it('si el correo falla responde igual', async () => {
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      vi.spyOn(app.get(ENVIADOR_CORREO), 'enviar').mockRejectedValueOnce(new Error('sin servicio'));

      const res = await pedir().expect(202);

      expect(res.body).toEqual({ mensaje: 'Te enviamos un correo para confirmar la cita' });
    });
  });

  describe('la confirmación', () => {
    it('con el enlace crea la ficha sin contraseña, la moto y la reserva, y muestra el enlace de la moto', async () => {
      await pedir().expect(202);

      const res = await confirmar(tokenDelCorreo('ana@correo.example')).expect(201);

      expect(res.body.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
      const usuario = await prisma.usuario.findUniqueOrThrow({
        where: { email: 'ana@correo.example' },
      });
      expect(usuario.hashPassword).toBeNull();
      const [ficha, ...demas] = await fichas('ana@correo.example');
      expect(demas).toHaveLength(0);
      expect(ficha?.tallerId).toBe(taller.tallerId);
      expect(ficha?.aceptaTratamientoDatosEn).toEqual(reloj.ahora());
      expect(ficha?.motos.map((m) => m.placa)).toEqual(['ABC12D']);
      const reserva = await prisma.reserva.findUniqueOrThrow({ where: { id: res.body.id } });
      expect(reserva.motoId).toBe(ficha?.motos[0]?.id);
      expect(reserva.inicio.toISOString()).toBe(a('09:00'));
      expect(await prisma.auditoria.count({ where: { accion: 'CLIENTE_CREADO_INVITADO' } })).toBe(
        1,
      );
      const seguimiento = correos.at(-1);
      expect(seguimiento?.texto).toContain(`/m/${res.body.token}`);
      expect(`${seguimiento?.asunto}${seguimiento?.texto}`).not.toMatch(/Zoe|Sentinela/);
      await enTaller().get(`/publico/motos/${res.body.token}`).expect(200);
    });

    it('guarda el celular cifrado', async () => {
      await reservar({ telefono: '300 123 4567' }).then((r) => expect(r.status).toBe(201));

      const [ficha] = await fichas('ana@correo.example');
      expect(ficha?.telefonoCifrado).toEqual(expect.any(String));
      expect(ficha?.telefonoCifrado).not.toContain('3001234567');
    });

    it('el enlace sirve una sola vez: el segundo clic no crea otra reserva', async () => {
      await pedir().expect(202);
      const token = tokenDelCorreo('ana@correo.example');
      await confirmar(token).expect(201);
      const antes = await conteos();

      await confirmar(token).expect(400);

      expect(await conteos()).toEqual(antes);
    });

    it('dos clics a la vez crean una sola reserva', async () => {
      await pedir().expect(202);
      const token = tokenDelCorreo('ana@correo.example');

      const resultados = await Promise.all([confirmar(token), confirmar(token)]);

      expect(resultados.map((r) => r.status).sort()).toEqual([201, 400]);
      expect(await prisma.reserva.count()).toBe(1);
    });

    it('un enlace alterado, inventado o vencido no crea nada', async () => {
      await pedir().expect(202);
      const token = tokenDelCorreo('ana@correo.example');
      const alterado = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;
      const antes = await conteos();

      await confirmar(alterado).expect(400);
      await confirmar('a'.repeat(32)).expect(400);
      await enTaller().post('/reservas/invitado/confirmar').send({ token: 'corto' }).expect(400);
      await prisma.solicitudInvitado.updateMany({
        data: { expiraEn: new Date(Date.now() - 1000) },
      });
      reloj.ahora = () => new Date(Date.now() + 60_000);
      await confirmar(token).expect(400);

      expect(await conteos()).toEqual(antes);
    });

    it('el enlace de un taller no sirve en otro', async () => {
      await pedir().expect(202);
      const token = tokenDelCorreo('ana@correo.example');
      const antes = await conteos();

      await confirmar(token, enOtro).expect(400);

      expect(await conteos()).toEqual(antes);
      await confirmar(token).expect(201);
    });

    it('el enlace de la moto de un taller no da acceso desde otro, ni uno inventado', async () => {
      const res = await reservar().then((r) => r);
      expect(res.status).toBe(201);

      await enOtro().get(`/publico/motos/${res.body.token}`).expect(404);
      await enTaller()
        .get(`/publico/motos/${'a'.repeat(32)}`)
        .expect(404);
      await enTaller().get('/publico/motos/corto').expect(404);
    });

    it('un correo que ya es cliente suma la moto a la misma ficha, sin duplicarla', async () => {
      const previo = await prisma.cliente.findUniqueOrThrow({
        where: { tallerId_usuarioId: { tallerId: taller.tallerId, usuarioId: taller.cliente.id } },
      });

      const res = await reservar({
        email: 'cliente@taller-invitado-a.example',
        nombre: 'Otro nombre',
      });

      expect(res.status).toBe(201);
      const [ficha, ...demas] = await fichas('cliente@taller-invitado-a.example');
      expect(demas).toHaveLength(0);
      expect(ficha?.id).toBe(previo.id);
      expect(ficha?.nombre).toBe(previo.nombre);
      expect(ficha?.motos.map((m) => m.placa)).toEqual(['ABC12D']);
    });

    it('con la misma placa del dueño reutiliza su moto, sin duplicarla', async () => {
      await reservar().then((r) => expect(r.status).toBe(201));
      await prisma.reserva.deleteMany();

      const res = await reservar({ inicio: a('10:00') });

      expect(res.status).toBe(201);
      expect(await prisma.moto.count()).toBe(1);
      expect(await prisma.cliente.count({ where: { tallerId: taller.tallerId } })).toBe(2);
    });

    it('los conflictos se dicen a quien abrió el enlace: placa de otro, correo del personal y hora ocupada', async () => {
      await reservar().then((r) => expect(r.status).toBe(201));
      const antes = await conteos();
      const placaAjena = await reservar({ email: 'beto@correo.example', inicio: a('10:00') });
      const personal = await reservar({
        email: 'admin@taller-invitado-a.example',
        placa: 'BBB22B',
        inicio: a('10:00'),
      });
      expect(await conteos()).toEqual(antes);
      await pedir({ email: 'ceci@correo.example', placa: 'CCC33C', inicio: a('11:00') }).expect(
        202,
      );
      await pedir({ email: 'dani@correo.example', placa: 'DDD44D', inicio: a('11:00') }).expect(
        202,
      );
      await confirmar(tokenDelCorreo('ceci@correo.example')).expect(201);
      const antes2 = await conteos();
      const ocupada = await confirmar(tokenDelCorreo('dani@correo.example'));

      expect(placaAjena.status).toBe(409);
      expect(personal.status).toBe(409);
      expect(ocupada.status).toBe(409);
      expect(await conteos()).toEqual(antes2);
    });

    it('la hora ocupada en un taller sigue libre en el otro y la cuenta se comparte', async () => {
      await reservar().then((r) => expect(r.status).toBe(201));

      const res = await reservar({ nombre: 'Ana en B', paqueteId: paqueteOtro }, enOtro);

      expect(res.status).toBe(201);
      expect(await prisma.usuario.count({ where: { email: 'ana@correo.example' } })).toBe(1);
      const tallerFichas = (await fichas('ana@correo.example')).map((f) => f.tallerId).sort();
      expect(tallerFichas).toEqual([taller.tallerId, otro.tallerId].sort());
    });

    it('si el correo de seguimiento falla, la reserva queda', async () => {
      await pedir().expect(202);
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      vi.spyOn(app.get(ENVIADOR_CORREO), 'enviar').mockRejectedValueOnce(new Error('sin servicio'));

      const res = await confirmar(tokenDelCorreo('ana@correo.example')).expect(201);

      expect(res.body.token).toEqual(expect.any(String));
      expect(await prisma.reserva.count()).toBe(1);
    });
  });

  it('la reserva con sesión sigue funcionando y aparece en el perfil', async () => {
    const moto = await prisma.moto.create({
      data: {
        tallerId: taller.tallerId,
        clienteId: taller.cliente.clienteId,
        placa: 'CCC33C',
        marca: 'Nativa',
        modelo: 'NB 125',
        anio: 2024,
        cilindraje: 125,
        kmActual: 100,
        kmActualEn: new Date(),
      },
    });

    const res = await enTaller()
      .post('/reservas')
      .set('Authorization', taller.cliente.token)
      .send({ motoId: moto.id, paqueteId, inicio: a('09:00') })
      .expect(201);

    const lista = await enTaller()
      .get(`/reservas?desde=${LUNES}&hasta=${LUNES}`)
      .set('Authorization', taller.cliente.token)
      .expect(200);
    expect(lista.body.map((r: { id: string }) => r.id)).toEqual([res.body.id]);
  });

  describe('registrarse después', () => {
    it('entrar por correo con el mismo correo da la misma ficha, moto y reserva, sin duplicar', async () => {
      const reservada = await reservar();
      expect(reservada.status).toBe(201);
      const [antes] = await fichas('ana@correo.example');

      await enTaller()
        .post('/auth/otp/solicitar')
        .send({ email: 'ana@correo.example' })
        .expect(202);
      const codigo = /(\d{6})$/.exec(correos.at(-1)?.asunto ?? '')?.[1] ?? '';
      const sesion = await enTaller()
        .post('/auth/otp/verificar')
        .send({ email: 'ana@correo.example', codigo })
        .expect(200);
      const autorizacion = `Bearer ${sesion.body.accessToken}`;

      const perfil = await enTaller().get('/clientes/yo').set('Authorization', autorizacion);
      const motos = await enTaller().get('/motos').set('Authorization', autorizacion);
      const reservas = await enTaller()
        .get(`/reservas?desde=${LUNES}&hasta=${LUNES}`)
        .set('Authorization', autorizacion);
      expect(perfil.body.id).toBe(antes?.id);
      expect(motos.body.map((m: { placa: string }) => m.placa)).toEqual(['ABC12D']);
      expect(reservas.body.map((r: { id: string }) => r.id)).toEqual([reservada.body.id]);
      expect(
        await prisma.cliente.count({ where: { usuario: { email: 'ana@correo.example' } } }),
      ).toBe(1);
      expect(await prisma.moto.count()).toBe(1);
    });

    it('registrarse con el correo de una reserva sin cuenta no crea otra ficha', async () => {
      await reservar().then((r) => expect(r.status).toBe(201));

      await enTaller()
        .post('/auth/registro')
        .send({ email: 'ana@correo.example', nombre: 'Ana', aceptaTratamientoDatos: true })
        .expect(409);

      expect(
        await prisma.cliente.count({ where: { usuario: { email: 'ana@correo.example' } } }),
      ).toBe(1);
    });
  });
});
