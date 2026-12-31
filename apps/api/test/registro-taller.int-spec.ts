import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage, type ThrottlerStorageService } from '@nestjs/throttler';
import request from 'supertest';
import { CODIGO_REGISTRO_INVALIDO, SLUG_NO_DISPONIBLE } from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ENVIADOR_CORREO } from '../src/shared/domain/index.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearPersonal } from './apoyo/taller-de-prueba.js';

const DOMINIO = '@registro.example';
const DIA_MS = 86_400_000;

describe('Registro propio del taller (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  const enviados: { para: string; asunto: string; texto: string }[] = [];
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    vi.stubEnv('LIMITE_AUTH_POR_MINUTO', '50');
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENVIADOR_CORREO)
      .useValue({
        enviar: (m: { para: string; asunto: string; texto: string }) => {
          enviados.push(m);
          return Promise.resolve();
        },
      })
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => {
    await limpiar();
    await app.close();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  async function limpiar() {
    const taller = { slug: { startsWith: 'rg-' } };
    await prisma.bahia.deleteMany({ where: { taller } });
    await prisma.membresia.deleteMany({ where: { taller } });
    await prisma.configuracionTaller.deleteMany({ where: { taller } });
    await prisma.taller.deleteMany({ where: taller });
    await prisma.registroPendiente.deleteMany();
    await prisma.usuario.deleteMany({ where: { email: { endsWith: DOMINIO } } });
  }

  beforeEach(async () => {
    enviados.length = 0;
    const limite = app.get<ThrottlerStorageService>(ThrottlerStorage, { strict: false });
    limite.storage.clear();
    (limite as unknown as { hitExpirations: Map<string, unknown> }).hitExpirations.clear();
    await limpiar();
  });

  const datos = (n: string, cambios: Record<string, unknown> = {}) => ({
    nombreTaller: `Taller ${n}`,
    slug: `rg-${n}`,
    nit: '900123456-7',
    nombreAdmin: `Admin ${n}`,
    email: `${n}${DOMINIO}`,
    password: 'una-clave-larga-1',
    vehiculos: 'CARROS',
    whatsapp: '3001234567',
    ...cambios,
  });
  const registrar = (cuerpo: object) => http().post('/plataforma/registro').send(cuerpo);
  const confirmar = (token: string, codigo: string) =>
    http().post('/plataforma/registro/confirmar').send({ token, codigo });
  /** Inicia el registro y devuelve el token que recibe quien lo inicia. */
  const iniciar = async (cuerpo: object): Promise<string> =>
    (await registrar(cuerpo).expect(202)).body.token;
  /** Salta la espera de un minuto entre dos códigos al mismo correo. */
  const envejecer = () =>
    prisma.registroPendiente.updateMany({ data: { creadoEn: new Date(Date.now() - 61_000) } });
  const ultimoCodigo = () => /\b(\d{6})\b/.exec(enviados.at(-1)!.texto)![1]!;

  it('el flujo completo crea el taller en prueba y el admin entra a su subdominio', async () => {
    const d = datos('flujo');
    const token = await iniciar(d);
    expect(enviados).toHaveLength(1);
    expect(await prisma.taller.count({ where: { slug: d.slug } })).toBe(0);

    const r = await confirmar(token, ultimoCodigo()).expect(201);

    expect(r.body.claveExistente).toBe(false);
    expect(r.body.url).toMatch(new RegExp(`^https?://${d.slug}\\.`));
    const taller = await prisma.taller.findUniqueOrThrow({
      where: { slug: d.slug },
      include: { configuracion: true, membresias: { include: { usuario: true } } },
    });
    expect(taller).toMatchObject({
      estado: 'PRUEBA',
      plan: 'TALLER',
      exentoCobro: false,
      configuracion: {
        nombre: d.nombreTaller,
        nit: d.nit,
        vehiculos: 'CARROS',
        whatsapp: '3001234567',
      },
      membresias: [{ rol: 'ADMIN', usuario: { email: d.email, nombre: d.nombreAdmin } }],
    });
    const vence = taller.pruebaHasta!.getTime() - Date.now();
    expect(vence).toBeGreaterThan(14 * DIA_MS - 60_000);
    expect(vence).toBeLessThanOrEqual(14 * DIA_MS);
    expect(await prisma.registroPendiente.count()).toBe(0);

    const login = await conTaller(app.getHttpServer(), d.slug)
      .post('/auth/login')
      .send({ email: d.email, password: d.password })
      .expect(200);
    await conTaller(app.getHttpServer(), d.slug)
      .post('/bahias')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .send({ nombre: 'B1' })
      .expect(201);
  });

  it('sin WhatsApp el registro sigue sirviendo y uno mal escrito se rechaza', async () => {
    await registrar(datos('sinwa', { whatsapp: undefined })).expect(202);
    await registrar(datos('malwa', { whatsapp: '6041234567' })).expect(400);
  });

  it('un slug reservado o mal formado se rechaza', async () => {
    await registrar(datos('a', { slug: 'admin' })).expect(400);
    await registrar(datos('b', { slug: 'Mi Taller' })).expect(400);
    expect(enviados).toHaveLength(0);
  });

  it('un slug tomado da 409 SLUG_NO_DISPONIBLE y no manda código', async () => {
    await prisma.taller.create({
      data: { slug: 'rg-tomado', nombre: 'Otro', plan: 'BASICO', estado: 'ACTIVO' },
    });

    const r = await registrar(datos('tomado')).expect(409);

    expect(r.body.code).toBe(SLUG_NO_DISPONIBLE);
    expect(enviados).toHaveLength(0);
  });

  it('un código vencido no crea el taller', async () => {
    const d = datos('vencido');
    const token = await iniciar(d);
    await prisma.registroPendiente.updateMany({ data: { expiraEn: new Date(Date.now() - 1000) } });

    const r = await confirmar(token, ultimoCodigo()).expect(401);

    expect(r.body.code).toBe(CODIGO_REGISTRO_INVALIDO);
    expect(await prisma.taller.count({ where: { slug: d.slug } })).toBe(0);
  });

  it('con cinco códigos errados el registro se bloquea, aunque llegue el correcto', async () => {
    const d = datos('bloqueo');
    const token = await iniciar(d);
    const bueno = ultimoCodigo();
    const malo = bueno === '000000' ? '111111' : '000000';

    for (let i = 0; i < 5; i++) await confirmar(token, malo).expect(401);
    await confirmar(token, bueno).expect(401);

    expect(await prisma.taller.count({ where: { slug: d.slug } })).toBe(0);
  });

  it('dos confirmaciones del mismo registro crean un solo taller', async () => {
    const d = datos('doble');
    const token = await iniciar(d);
    const codigo = ultimoCodigo();

    const estados = (await Promise.all([confirmar(token, codigo), confirmar(token, codigo)])).map(
      (r) => r.status,
    );

    expect(estados.filter((e) => e === 201)).toHaveLength(1);
    expect(await prisma.taller.count({ where: { slug: d.slug } })).toBe(1);
    expect(await prisma.membresia.count({ where: { taller: { slug: d.slug } } })).toBe(1);
  });

  it('pedir otro código antes de un minuto no manda otro correo', async () => {
    const d = datos('reenvio');
    await iniciar(d);
    await iniciar(d);
    expect(enviados).toHaveLength(1);

    await envejecer();
    const token = await iniciar(d);
    expect(enviados).toHaveLength(2);
    await confirmar(token, ultimoCodigo()).expect(201);
  });

  it('una cuenta que ya existe conserva su contraseña y su nombre', async () => {
    const d = datos('cuenta');
    const otro = await prisma.taller.create({
      data: { slug: 'rg-otro', nombre: 'Otro', plan: 'BASICO', estado: 'ACTIVO' },
    });
    await crearPersonal(prisma, otro.id, d.email, 'MECANICO', {
      hashPassword: 'hash-previo',
      nombre: 'Nombre previo',
    });
    const token = await iniciar(d);

    const r = await confirmar(token, ultimoCodigo()).expect(201);

    expect(r.body.claveExistente).toBe(true);
    const usuario = await prisma.usuario.findUniqueOrThrow({ where: { email: d.email } });
    expect(usuario).toMatchObject({ hashPassword: 'hash-previo', nombre: 'Nombre previo' });
    expect(await prisma.membresia.count({ where: { usuarioId: usuario.id } })).toBe(2);
  });

  it('una cuenta existente sin contraseña tampoco recibe la del formulario', async () => {
    const d = datos('sinclave');
    const otro = await prisma.taller.create({
      data: { slug: 'rg-otro2', nombre: 'Otro', plan: 'BASICO', estado: 'ACTIVO' },
    });
    await crearPersonal(prisma, otro.id, d.email, 'MECANICO');
    const token = await iniciar(d);

    await confirmar(token, ultimoCodigo()).expect(201);

    const usuario = await prisma.usuario.findUniqueOrThrow({ where: { email: d.email } });
    expect(usuario.hashPassword).toBeNull();
  });

  it('quien conoce solo el correo de otro no puede pisar ni completar su registro', async () => {
    const legitimo = datos('victima');
    const tokenLegitimo = await iniciar(legitimo);
    const codigoLegitimo = ultimoCodigo();
    await envejecer();

    // El atacante inicia el registro del mismo correo con su contraseña y otro taller.
    const atacante = {
      ...legitimo,
      slug: 'rg-atacante',
      password: 'clave-del-atacante-99',
    };
    const tokenAtacante = await iniciar(atacante);
    expect(tokenAtacante).not.toBe(tokenLegitimo);

    // No tiene el código (llega al correo de la víctima): ni con su token ni con uno inventado.
    await confirmar(tokenAtacante, codigoLegitimo).expect(401);
    await confirmar('x'.repeat(43), codigoLegitimo).expect(401);
    expect(await prisma.taller.count({ where: { slug: 'rg-atacante' } })).toBe(0);

    // El registro de la víctima sigue vigente y conserva su propia contraseña.
    await confirmar(tokenLegitimo, codigoLegitimo).expect(201);
    const entrar = (password: string) =>
      conTaller(app.getHttpServer(), legitimo.slug)
        .post('/auth/login')
        .send({ email: legitimo.email, password });
    await entrar(legitimo.password).expect(200);
    await entrar(atacante.password).expect(401);
  });

  it('agotar los intentos de un registro ajeno no deja sin código a su dueño', async () => {
    const d = datos('dos');
    const tokenDueno = await iniciar(d);
    const codigoDueno = ultimoCodigo();
    await envejecer();
    const tokenTercero = await iniciar(d);
    const malo = ultimoCodigo() === '000000' ? '111111' : '000000';

    for (let i = 0; i < 5; i++) await confirmar(tokenTercero, malo).expect(401);
    // El registro del tercero ya no sirve, ni con su código correcto.
    await confirmar(tokenTercero, ultimoCodigo()).expect(401);
    expect(await prisma.taller.count({ where: { slug: d.slug } })).toBe(0);

    await confirmar(tokenDueno, codigoDueno).expect(201);
    expect(await prisma.taller.count({ where: { slug: d.slug } })).toBe(1);
  });

  it('un correo suma como máximo diez intentos por hora entre todos sus registros', async () => {
    const d = datos('presupuesto');
    const malo = '000000';
    const tokens: string[] = [];
    for (let i = 0; i < 3; i++) {
      tokens.push(await iniciar(d));
      await envejecer();
    }
    // Dos registros gastan sus cinco intentos cada uno: el correo llega a diez.
    for (const token of tokens.slice(0, 2)) {
      for (let i = 0; i < 5; i++) await confirmar(token, malo).expect(401);
    }

    // El tercero, intacto, ya no puede intentar: ni con el código correcto.
    await confirmar(tokens[2]!, ultimoCodigo()).expect(401);

    expect(await prisma.taller.count({ where: { slug: d.slug } })).toBe(0);
    const total = await prisma.registroPendiente.aggregate({ _sum: { intentos: true } });
    expect(total._sum.intentos).toBe(10);
  });

  it('guarda la IP normalizada, sin el prefijo de IPv4 mapeada', async () => {
    await iniciar(datos('ipnorm'));

    const { ip } = await prisma.registroPendiente.findFirstOrThrow({
      where: { email: datos('ipnorm').email },
    });

    expect(ip).not.toBeNull();
    expect(ip).not.toMatch(/^::ffff:/i);
  });

  it('diez intentos errados a la vez no pasan de cinco', async () => {
    const d = datos('carrera');
    const token = await iniciar(d);
    const bueno = ultimoCodigo();
    const malo = bueno === '000000' ? '111111' : '000000';

    await Promise.all(Array.from({ length: 10 }, () => confirmar(token, malo)));

    const fila = await prisma.registroPendiente.findFirstOrThrow({ where: { email: d.email } });
    expect(fila.intentos).toBe(5);
    await confirmar(token, bueno).expect(401);
  });

  it('un correo no tiene más de tres registros vigentes a la vez', async () => {
    const d = datos('vivos');
    for (let i = 0; i < 4; i++) {
      await iniciar(d);
      await envejecer();
    }
    expect(enviados).toHaveLength(3);
  });

  it('una IP que abrió demasiados registros no puede más, y otra IP no se ve afectada', async () => {
    const otraIp = '198.51.100.9';
    const base = {
      slug: 'x',
      nombreTaller: 'X',
      nombreAdmin: 'X',
      hashPassword: 'h',
      hashCodigo: 'h',
      expiraEn: new Date(Date.now() + 60_000),
    };
    await prisma.registroPendiente.createMany({
      data: Array.from({ length: 10 }, (_, i) => ({
        ...base,
        email: `lleno${i}${DOMINIO}`,
        hashToken: `t-ip-${i}`,
        ip: otraIp,
      })),
    });
    // Desde otra IP (la de la prueba) el registro sigue abierto.
    await registrar(datos('otraip')).expect(202);

    // Las 10 filas pasan a ser de la IP de la prueba: ahora sí la bloquea, sin tocar el tope global.
    const { ip } = await prisma.registroPendiente.findFirstOrThrow({
      where: { email: datos('otraip').email },
    });
    await prisma.registroPendiente.updateMany({
      where: { hashToken: { startsWith: 't-ip-' } },
      data: { ip },
    });
    const r = await registrar(datos('bloqueada')).expect(429);
    expect(r.body.code).toBe('REGISTRO_SATURADO');
  });

  it('el tope global de envíos responde 429 aunque la IP sea nueva', async () => {
    const base = {
      slug: 'x',
      nombreTaller: 'X',
      nombreAdmin: 'X',
      hashPassword: 'h',
      hashCodigo: 'h',
      expiraEn: new Date(Date.now() + 60_000),
    };
    await prisma.registroPendiente.createMany({
      data: Array.from({ length: 300 }, (_, i) => ({
        ...base,
        email: `g${i}${DOMINIO}`,
        hashToken: `t-glob-${i}`,
        ip: `192.0.2.${i % 250}-${i}`,
      })),
    });

    const r = await registrar(datos('global')).expect(429);

    expect(r.body.code).toBe('REGISTRO_SATURADO');
    expect(enviados).toHaveLength(0);
  });

  it('el correo lleva solo el código, sin texto escrito por quien registra', async () => {
    const d = datos('texto', {
      nombreTaller: 'Taller <b>Premio</b> http://estafa.example',
      nombreAdmin: 'Haga clic en estafa.example',
    });

    await iniciar(d);

    const correo = enviados.at(-1)!;
    const contenido = `${correo.asunto}\n${correo.texto}`;
    for (const libre of ['Premio', 'estafa', 'Haga clic', d.slug, d.nit]) {
      expect(contenido).not.toContain(libre);
    }
    expect(correo.texto).toMatch(/\b\d{6}\b/);
  });

  it('un correo no recibe más de cinco códigos por hora', async () => {
    const d = datos('tope');
    for (let i = 0; i < 6; i++) {
      await iniciar(d);
      await envejecer();
      // Vencen para que el tope de registros vigentes no sea el que corta.
      await prisma.registroPendiente.updateMany({ data: { expiraEn: new Date(Date.now() - 1) } });
    }
    expect(enviados).toHaveLength(5);
  });

  it('el soporte de la plataforma no puede usarse para crear un taller', async () => {
    const d = datos('soporte');
    await prisma.usuario.create({ data: { email: d.email, superadmin: true } });
    const token = await iniciar(d);

    await confirmar(token, ultimoCodigo()).expect(409);

    expect(await prisma.taller.count({ where: { slug: d.slug } })).toBe(0);
  });

  it('consulta si un slug está disponible y por qué no', async () => {
    await prisma.taller.create({
      data: { slug: 'rg-ocupado', nombre: 'Otro', plan: 'BASICO', estado: 'ACTIVO' },
    });
    const consultar = async (slug: string) =>
      (await http().get('/plataforma/slug-disponible').query({ slug }).expect(200)).body;

    expect(await consultar('rg-libre')).toEqual({ disponible: true });
    expect(await consultar('rg-ocupado')).toEqual({ disponible: false, motivo: 'EN_USO' });
    expect(await consultar('admin')).toEqual({ disponible: false, motivo: 'RESERVADO' });
    expect(await consultar('Mal Slug')).toEqual({ disponible: false, motivo: 'INVALIDO' });
  });

  it('lista los tres planes con su precio', async () => {
    const r = await http().get('/plataforma/planes').expect(200);

    expect(
      r.body.map((p: { plan: string; precioMensualCop: number }) => [p.plan, p.precioMensualCop]),
    ).toEqual([
      ['BASICO', 69000],
      ['TALLER', 119000],
      ['PRO', 199000],
    ]);
  });

  it('limita los intentos por IP', async () => {
    vi.stubEnv('LIMITE_AUTH_POR_MINUTO', '5');
    const intentos = [];
    for (let i = 0; i < 8; i++) intentos.push((await registrar(datos(`lim${i}`))).status);
    expect(intentos).toContain(429);
  });
});
