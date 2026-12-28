import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage, type ThrottlerStorageService } from '@nestjs/throttler';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import {
  ENVIADOR_CORREO,
  type EnviadorCorreo,
  REFRESH_TOKEN_REPOSITORIO,
  type RefreshTokenRepositorio,
} from '../src/modules/identidad/domain/puertos.js';
import { MARGEN_REUSO_MS } from '../src/modules/identidad/domain/refresh-token.js';
import { Argon2Hasher } from '../src/modules/identidad/infrastructure/argon2-hasher.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import type request from 'supertest';
import { crearTallerDePrueba, conTaller, tallerId } from './apoyo/taller-de-prueba.js';

type Mensaje = Parameters<EnviadorCorreo['enviar']>[0];

describe('Identidad (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  const correos: Mensaje[] = [];

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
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

  beforeEach(async () => {
    correos.length = 0;
    reiniciarLimite();
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, codigo_otp, refresh_token, auditoria CASCADE`;
  });

  const http = () => conTaller(app.getHttpServer());

  /** El límite de 5 por minuto se prueba aparte; aquí no debe interferir. */
  function reiniciarLimite(): void {
    const limite = app.get<ThrottlerStorageService>(ThrottlerStorage, { strict: false });
    limite.storage.clear();
    (limite as unknown as { hitExpirations: Map<string, unknown> }).hitExpirations.clear();
  }

  async function registrar(email: string): Promise<string> {
    const res = await http()
      .post('/auth/registro')
      .send({ email, nombre: 'Cliente Prueba', aceptaTratamientoDatos: true })
      .expect(201);
    return res.body.usuarioId as string;
  }

  function ultimoCodigo(): string {
    const asunto = correos.at(-1)?.asunto ?? '';
    return /(\d{6})$/.exec(asunto)?.[1] ?? '';
  }

  async function entrarConOtp(email: string) {
    await http().post('/auth/otp/solicitar').send({ email }).expect(202);
    return http().post('/auth/otp/verificar').send({ email, codigo: ultimoCodigo() }).expect(200);
  }

  async function crearPersonal(email: string, rol: 'ADMIN' | 'MECANICO', password: string) {
    const hashPassword = await new Argon2Hasher().hash(password);
    return prisma.usuario.create({
      data: { email, hashPassword, membresias: { create: { tallerId, rol } } },
    });
  }

  async function crearMoto(usuarioId: string, placa: string) {
    const cliente = await prisma.cliente.findFirstOrThrow({ where: { usuarioId } });
    return prisma.moto.create({
      data: {
        tallerId,
        clienteId: cliente.id,
        placa,
        marca: 'Kuntur',
        modelo: 'KMAX',
        anio: 2024,
        cilindraje: 155,
        kmActual: 1000,
        kmActualEn: new Date(),
      },
    });
  }

  function cookie(res: request.Response): string {
    const valor = ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0] ?? '';
    return valor.split(';')[0] ?? '';
  }

  describe('nombre del taller en los correos', () => {
    it('el código de acceso lleva el nombre configurado', async () => {
      await prisma.configuracionTaller.deleteMany();
      await prisma.configuracionTaller.create({ data: { tallerId, nombre: 'Taller Prueba' } });
      await registrar('ana@correo.example');
      await http().post('/auth/otp/solicitar').send({ email: 'ana@correo.example' }).expect(202);

      const correo = correos.at(-1);
      expect(correo?.asunto).toMatch(/^Tu código de Taller Prueba: \d{6}$/);
      expect(correo?.texto).toContain('para entrar a Taller Prueba es');
      expect(`${correo?.asunto}${correo?.texto}`).not.toContain('TallerLab');
    });

    it('sin configuración usa el nombre inicial "Mi taller"', async () => {
      await prisma.configuracionTaller.deleteMany();
      await registrar('ana@correo.example');
      await http().post('/auth/otp/solicitar').send({ email: 'ana@correo.example' }).expect(202);

      expect(correos.at(-1)?.asunto).toMatch(/^Tu código de Mi taller: \d{6}$/);
    });
  });

  describe('registro', () => {
    it('exige la autorización de tratamiento de datos', async () => {
      await http()
        .post('/auth/registro')
        .send({ email: 'a@b.example', nombre: 'Ana', aceptaTratamientoDatos: false })
        .expect(400);
    });

    it('guarda la fecha de autorización y audita el registro', async () => {
      const usuarioId = await registrar('ana@correo.example');

      const cliente = await prisma.cliente.findFirstOrThrow({ where: { usuarioId } });
      expect(cliente.aceptaTratamientoDatosEn).toBeInstanceOf(Date);
      expect(await prisma.auditoria.count({ where: { accion: 'REGISTRO_CLIENTE' } })).toBe(1);
    });

    it('rechaza un correo ya registrado', async () => {
      await registrar('ana@correo.example');

      await http()
        .post('/auth/registro')
        .send({ email: 'ANA@correo.example', nombre: 'Otra', aceptaTratamientoDatos: true })
        .expect(409);
    });
  });

  describe('OTP', () => {
    it('entra con el código y deja la cookie de sesión segura', async () => {
      await registrar('ana@correo.example');

      const res = await entrarConOtp('ana@correo.example');

      expect(res.body.usuario.rol).toBe('CLIENTE');
      expect(res.body.accessToken).toEqual(expect.any(String));
      const setCookie = String(res.headers['set-cookie']);
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Strict');
      expect(await prisma.auditoria.count({ where: { accion: 'LOGIN' } })).toBe(1);
    });

    it('responde igual para un correo que no existe y no envía nada', async () => {
      await http().post('/auth/otp/solicitar').send({ email: 'nadie@correo.example' }).expect(202);

      expect(correos).toHaveLength(0);
    });

    it('falla tras 5 intentos aunque después llegue el código correcto', async () => {
      await registrar('ana@correo.example');
      await http().post('/auth/otp/solicitar').send({ email: 'ana@correo.example' }).expect(202);
      const correcto = ultimoCodigo();
      const incorrecto = correcto === '000000' ? '111111' : '000000';

      for (let i = 0; i < 5; i++) {
        await http()
          .post('/auth/otp/verificar')
          .send({ email: 'ana@correo.example', codigo: incorrecto })
          .expect(401);
      }
      reiniciarLimite();
      const res = await http()
        .post('/auth/otp/verificar')
        .send({ email: 'ana@correo.example', codigo: correcto })
        .expect(401);

      expect(res.body.message).toBe('Ese código ya no sirve. Pide uno nuevo.');
      expect(await prisma.auditoria.count({ where: { accion: 'LOGIN_FALLIDO' } })).toBe(6);
    });

    it('intentos simultáneos no pasan del tope de 5', async () => {
      await registrar('ana@correo.example');
      await http().post('/auth/otp/solicitar').send({ email: 'ana@correo.example' }).expect(202);
      const correcto = ultimoCodigo();
      reiniciarLimite();
      const codigos = Array.from({ length: 5 }, (_, i) => String(100000 + i)).filter(
        (c) => c !== correcto,
      );

      await Promise.all(
        codigos.map((codigo) =>
          http().post('/auth/otp/verificar').send({ email: 'ana@correo.example', codigo }),
        ),
      );

      const fila = await prisma.codigoOtp.findFirstOrThrow({ where: { usadoEn: null } });
      // Antes todos leían 0 y escribían 1: cuatro códigos probados y un solo intento contado.
      const fallidos = await prisma.auditoria.count({ where: { accion: 'LOGIN_FALLIDO' } });
      expect(fila.intentos).toBe(fallidos);
    });

    it('rechaza códigos de correos sin cuenta o sin código pedido', async () => {
      await registrar('ana@correo.example');

      await http()
        .post('/auth/otp/verificar')
        .send({ email: 'nadie@correo.example', codigo: '123456' })
        .expect(401);
      await http()
        .post('/auth/otp/verificar')
        .send({ email: 'ana@correo.example', codigo: '123456' })
        .expect(401);
    });

    it('un código nuevo anula el anterior', async () => {
      await registrar('ana@correo.example');
      await http().post('/auth/otp/solicitar').send({ email: 'ana@correo.example' });
      const viejo = ultimoCodigo();
      await http().post('/auth/otp/solicitar').send({ email: 'ana@correo.example' });

      if (viejo !== ultimoCodigo()) {
        await http()
          .post('/auth/otp/verificar')
          .send({ email: 'ana@correo.example', codigo: viejo })
          .expect(401);
      }
      await http()
        .post('/auth/otp/verificar')
        .send({ email: 'ana@correo.example', codigo: ultimoCodigo() })
        .expect(200);
    });
  });

  describe('enlace de acceso por correo', () => {
    function tokenEnCorreo(): string {
      const enlace = /https?:\/\/[^\s]+\/acceso#([A-Za-z0-9_-]+)/.exec(correos.at(-1)?.texto ?? '');
      expect(enlace).not.toBeNull();
      return enlace![1]!;
    }

    async function solicitarEnlace() {
      await registrar('ana@correo.example');
      await http().post('/auth/otp/solicitar').send({ email: 'ana@correo.example' }).expect(202);
      return tokenEnCorreo();
    }

    it('envía un secreto opaco y consume una sola vez, también frente a dos peticiones', async () => {
      const token = await solicitarEnlace();
      expect(token.length).toBeGreaterThanOrEqual(40);
      expect(JSON.stringify(await prisma.codigoOtp.findMany())).not.toContain(token);
      const respuestas = await Promise.all([
        http().post('/auth/enlace').send({ token }),
        http().post('/auth/enlace').send({ token }),
      ]);
      expect(respuestas.map((r) => r.status).sort()).toEqual([200, 401]);
      const sesion = respuestas.find((r) => r.status === 200)!;
      expect(sesion.body.usuario.rol).toBe('CLIENTE');
      expect(cookie(sesion)).toMatch(/^am_sesion=/);
      await http()
        .post('/auth/otp/verificar')
        .send({ email: 'ana@correo.example', codigo: ultimoCodigo() })
        .expect(401);
    });

    it('rechaza enlaces vencidos, inventados, de otro taller y de cuentas desactivadas', async () => {
      const token = await solicitarEnlace();
      const otro = await crearTallerDePrueba(prisma, 'otro-acceso');
      await conTaller(app.getHttpServer(), otro.slug)
        .post('/auth/enlace')
        .send({ token })
        .expect(401);
      await http()
        .post('/auth/enlace')
        .send({ token: 'x'.repeat(43) })
        .expect(401);
      await prisma.codigoOtp.updateMany({ data: { expiraEn: new Date(0) } });
      await http().post('/auth/enlace').send({ token }).expect(401);
      await http().post('/auth/otp/solicitar').send({ email: 'ana@correo.example' }).expect(202);
      const nuevo = tokenEnCorreo();
      await prisma.usuario.update({
        where: { email: 'ana@correo.example' },
        data: { activo: false },
      });
      await http().post('/auth/enlace').send({ token: nuevo }).expect(401);
    });

    it('pedir otro código revoca el enlace anterior y usar OTP consume el enlace', async () => {
      const anterior = await solicitarEnlace();
      await http().post('/auth/otp/solicitar').send({ email: 'ana@correo.example' }).expect(202);
      const nuevo = tokenEnCorreo();
      await http().post('/auth/enlace').send({ token: anterior }).expect(401);
      await http()
        .post('/auth/otp/verificar')
        .send({ email: 'ana@correo.example', codigo: ultimoCodigo() })
        .expect(200);
      await http().post('/auth/enlace').send({ token: nuevo }).expect(401);
    });
  });

  describe('límite de intentos', () => {
    it('la sexta petición de login en un minuto recibe 429', async () => {
      for (let i = 0; i < 5; i++) {
        await http()
          .post('/auth/login')
          .send({ email: 'x@taller.example', password: 'x' })
          .expect(401);
      }

      await http()
        .post('/auth/login')
        .send({ email: 'x@taller.example', password: 'x' })
        .expect(429);
    });
  });

  describe('personal', () => {
    it('entra con contraseña y falla con la incorrecta', async () => {
      await crearPersonal('meca@taller.example', 'MECANICO', 'clave-larga-1234');

      await http()
        .post('/auth/login')
        .send({ email: 'meca@taller.example', password: 'otra' })
        .expect(401);
      const res = await http()
        .post('/auth/login')
        .send({ email: 'meca@taller.example', password: 'clave-larga-1234' })
        .expect(200);

      expect(res.body.usuario.rol).toBe('MECANICO');
    });

    it('un cliente no puede entrar por contraseña', async () => {
      await http()
        .post('/auth/login')
        .send({ email: 'nadie@taller.example', password: 'x' })
        .expect(401);
    });
  });

  describe('sesión', () => {
    /** Como si las renovaciones hechas hasta ahora fueran de hace más del margen permitido. */
    async function envejecerUsos(): Promise<void> {
      await prisma.refreshToken.updateMany({
        where: { usadoEn: { not: null } },
        data: { usadoEn: new Date(Date.now() - MARGEN_REUSO_MS - 1_000) },
      });
    }

    it('rota el refresh token y detecta su reutilización', async () => {
      await registrar('ana@correo.example');
      const primera = cookie(await entrarConOtp('ana@correo.example'));

      const segunda = await http().post('/auth/refresh').set('Cookie', primera).expect(200);
      const cookieNueva = cookie(segunda);
      expect(cookieNueva).not.toBe(primera);
      await envejecerUsos();

      await http().post('/auth/refresh').set('Cookie', primera).expect(401);
      // La familia quedó revocada: el token nuevo tampoco sirve y vuelve a auditarse.
      await http().post('/auth/refresh').set('Cookie', cookieNueva).expect(401);
      expect(await prisma.auditoria.count({ where: { accion: 'SESION_REUTILIZADA' } })).toBe(2);
    });

    it('varias renovaciones a la vez con la misma cookie no cierran la sesión', async () => {
      await registrar('ana@correo.example');
      const sesion = cookie(await entrarConOtp('ana@correo.example'));

      const respuestas = await Promise.all(
        Array.from({ length: 4 }, () => http().post('/auth/refresh').set('Cookie', sesion)),
      );

      expect(respuestas.map((r) => r.status)).toEqual([200, 200, 200, 200]);
      const [nueva, ...otras] = [...new Set(respuestas.map(cookie))];
      expect(otras).toEqual([]);
      await envejecerUsos();
      await http().post('/auth/refresh').set('Cookie', nueva!).expect(200);
      expect(await prisma.auditoria.count({ where: { accion: 'SESION_REUTILIZADA' } })).toBe(0);
    });

    it('si se pierde la respuesta de una renovación, repetirla enseguida funciona', async () => {
      await registrar('ana@correo.example');
      const sesion = cookie(await entrarConOtp('ana@correo.example'));
      await http().post('/auth/refresh').set('Cookie', sesion).expect(200);

      await http().post('/auth/refresh').set('Cookie', sesion).expect(200);
    });

    it('repetir una cookie vieja dentro del margen entrega el token vigente', async () => {
      await registrar('ana@correo.example');
      const primera = cookie(await entrarConOtp('ana@correo.example'));
      const segunda = cookie(await http().post('/auth/refresh').set('Cookie', primera).expect(200));
      const tercera = cookie(await http().post('/auth/refresh').set('Cookie', segunda).expect(200));

      const repetida = await http().post('/auth/refresh').set('Cookie', primera).expect(200);

      expect(cookie(repetida)).toBe(tercera);
    });

    it('una copia robada usada dentro del margen se detecta en la siguiente rotación', async () => {
      await registrar('ana@correo.example');
      const robada = cookie(await entrarConOtp('ana@correo.example'));
      const deAna = cookie(await http().post('/auth/refresh').set('Cookie', robada).expect(200));
      const delLadron = cookie(
        await http().post('/auth/refresh').set('Cookie', robada).expect(200),
      );
      const siguiente = cookie(await http().post('/auth/refresh').set('Cookie', deAna).expect(200));
      await envejecerUsos();

      await http().post('/auth/refresh').set('Cookie', delLadron).expect(401);

      await http().post('/auth/refresh').set('Cookie', siguiente).expect(401);
      expect(await prisma.refreshToken.count({ where: { revocadoEn: null } })).toBe(0);
    });

    it('tras cerrar sesión no sirve ni la cookie recién reemplazada', async () => {
      await registrar('ana@correo.example');
      const anterior = cookie(await entrarConOtp('ana@correo.example'));
      const actual = cookie(await http().post('/auth/refresh').set('Cookie', anterior).expect(200));

      await http().post('/auth/logout').set('Cookie', actual).expect(204);

      await http().post('/auth/refresh').set('Cookie', anterior).expect(401);
    });

    it('si la sesión se cierra mientras se renueva, el token nuevo no queda vivo', async () => {
      await registrar('ana@correo.example');
      const sesion = cookie(await entrarConOtp('ana@correo.example'));
      const tokens = app.get<RefreshTokenRepositorio>(REFRESH_TOKEN_REPOSITORIO, { strict: false });
      const crear = tokens.crear.bind(tokens);
      const espia = vi.spyOn(tokens, 'crear').mockImplementationOnce(async (datos) => {
        await tokens.revocarFamilia(datos.familia, new Date());
        await crear(datos);
      });

      await http().post('/auth/refresh').set('Cookie', sesion).expect(401);

      espia.mockRestore();
      expect(await prisma.refreshToken.count({ where: { revocadoEn: null } })).toBe(0);
    });

    it('cerrar sesión invalida el refresh token', async () => {
      await registrar('ana@correo.example');
      const sesion = cookie(await entrarConOtp('ana@correo.example'));

      await http().post('/auth/logout').set('Cookie', sesion).expect(204);

      await http().post('/auth/refresh').set('Cookie', sesion).expect(401);
    });

    it('sin cookie o con una cookie inventada no hay refresh', async () => {
      await http().post('/auth/refresh').expect(401);
      await http().post('/auth/refresh').set('Cookie', 'am_sesion=inventada').expect(401);
      await http().post('/auth/logout').expect(204);
      await http().post('/auth/logout').set('Cookie', 'am_sesion=inventada').expect(204);
    });
  });

  describe('acceso a recursos', () => {
    it('un cliente ve su moto y recibe 403 con la de otro', async () => {
      const anaId = await registrar('ana@correo.example');
      const beto = await registrar('beto@correo.example');
      const motoAna = await crearMoto(anaId, 'ABC12D');
      const motoBeto = await crearMoto(beto, 'XYZ98E');
      const { accessToken } = (await entrarConOtp('ana@correo.example')).body;

      const propia = await http()
        .get(`/motos/${motoAna.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      await http()
        .get(`/motos/${motoBeto.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(403);

      expect(propia.body).toEqual({
        id: motoAna.id,
        placa: 'ABC12D',
        marca: 'Kuntur',
        modelo: 'KMAX',
        anio: 2024,
        motor: null,
        cilindraje: 155,
        kmActual: 1000,
        kmDiario: null,
        venceSoat: null,
        venceTecnomecanica: null,
      });
    });

    it('sin token responde 401 y con moto inexistente 404', async () => {
      await crearPersonal('meca@taller.example', 'MECANICO', 'clave-larga-1234');
      const { accessToken } = (
        await http()
          .post('/auth/login')
          .send({ email: 'meca@taller.example', password: 'clave-larga-1234' })
      ).body;

      await http().get('/motos/00000000-0000-4000-8000-000000000000').expect(401);
      await http()
        .get('/motos/00000000-0000-4000-8000-000000000000')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(404);
    });
  });

  describe('roles', () => {
    async function token(email: string, password: string): Promise<string> {
      const res = await http().post('/auth/login').send({ email, password }).expect(200);
      return res.body.accessToken as string;
    }

    it('el admin cambia un rol y queda auditado', async () => {
      await crearPersonal('admin@taller.example', 'ADMIN', 'clave-admin-1234');
      const meca = await crearPersonal('meca@taller.example', 'MECANICO', 'clave-larga-1234');

      const tokenAdmin = await token('admin@taller.example', 'clave-admin-1234');
      await http()
        .patch(`/usuarios/${meca.id}/rol`)
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ rol: 'RECEPCION' })
        .expect(204);

      expect(
        (await prisma.membresia.findFirstOrThrow({ where: { usuarioId: meca.id, tallerId } })).rol,
      ).toBe('RECEPCION');
      const entrada = await prisma.auditoria.findFirstOrThrow({ where: { accion: 'CAMBIO_ROL' } });
      expect(entrada.datos).toEqual({ anterior: 'MECANICO', nuevo: 'RECEPCION' });
      expect(
        await prisma.refreshToken.count({ where: { usuarioId: meca.id, revocadoEn: null } }),
      ).toBe(0);
    });

    it('a otro admin no se le cambia el rol', async () => {
      await crearPersonal('admin@taller.example', 'ADMIN', 'clave-admin-1234');
      const otro = await crearPersonal('socio@taller.example', 'ADMIN', 'clave-socio-1234');
      const tokenAdmin = await token('admin@taller.example', 'clave-admin-1234');

      await http()
        .patch(`/usuarios/${otro.id}/rol`)
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ rol: 'RECEPCION' })
        .expect(409);
      expect(
        (await prisma.membresia.findFirstOrThrow({ where: { usuarioId: otro.id, tallerId } })).rol,
      ).toBe('ADMIN');
    });

    it('un mecánico no puede cambiar roles y el admin no cambia el suyo', async () => {
      const admin = await crearPersonal('admin@taller.example', 'ADMIN', 'clave-admin-1234');
      await crearPersonal('meca@taller.example', 'MECANICO', 'clave-larga-1234');
      const tokenMeca = await token('meca@taller.example', 'clave-larga-1234');
      const tokenAdmin = await token('admin@taller.example', 'clave-admin-1234');

      await http()
        .patch(`/usuarios/${admin.id}/rol`)
        .set('Authorization', `Bearer ${tokenMeca}`)
        .send({ rol: 'RECEPCION' })
        .expect(403);
      await http()
        .patch(`/usuarios/${admin.id}/rol`)
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ rol: 'RECEPCION' })
        .expect(400);
      await http()
        .patch('/usuarios/00000000-0000-4000-8000-000000000000/rol')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ rol: 'RECEPCION' })
        .expect(404);
    });
  });
});
