import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { crearTallerDePrueba } from './apoyo/taller-de-prueba.js';

const VISITA = '3f0c7a52-1111-4222-8333-444455556666';

describe('registro de interacciones', () => {
  let app: NestExpressApplication;
  let taller: Awaited<ReturnType<typeof crearTallerDePrueba>>;
  const lineas: Record<string, unknown>[] = [];
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication<NestExpressApplication>({ rawBody: true });
    configureApp(app);
    await app.init();
    taller = await crearTallerDePrueba(app.get(PrismaPlataforma), 'registro-interacciones');
    for (const nivel of ['log', 'warn', 'error'] as const) {
      vi.spyOn(Logger.prototype, nivel).mockImplementation((mensaje: unknown) => {
        if (typeof mensaje === 'object' && mensaje) lineas.push({ nivel, ...mensaje });
      });
    }
  });

  beforeEach(() => void (lineas.length = 0));
  afterAll(async () => {
    vi.restoreAllMocks();
    await app.close();
  });

  const linea = (evento: string) =>
    vi.waitFor(() => {
      const encontrada = lineas.find((l) => l.evento === evento);
      if (!encontrada) throw new Error(`Falta la línea ${evento}`);
      return encontrada;
    });

  it('anota quién hizo qué, sin guardar la consulta', async () => {
    const respuesta = await http()
      .get('/usuarios/personal?correo=ana@correo.example')
      .set('X-Taller', taller.slug)
      .set('X-Visita', VISITA)
      .set('Authorization', taller.admin.token)
      .expect(200);

    const anotada = await linea('peticion');
    expect(anotada).toMatchObject({
      nivel: 'log',
      peticion: respuesta.headers['x-peticion-id'],
      visita: VISITA,
      metodo: 'GET',
      ruta: '/usuarios/personal',
      estado: 200,
      taller: taller.slug,
      usuario: taller.admin.id,
      rol: 'ADMIN',
    });
    expect(anotada.ms).toEqual(expect.any(Number));
    expect(JSON.stringify(anotada)).not.toContain('ana@correo.example');
  });

  it('anota el motivo de un rechazo y los campos inválidos, sin sus valores', async () => {
    await http()
      .post('/usuarios/personal')
      .set('X-Taller', taller.slug)
      .set('Authorization', taller.admin.token)
      .send({ nombre: 'Ana', email: 'no-es-correo', rol: 'MECANICO' })
      .expect(400);

    const anotada = await linea('peticion');
    expect(anotada).toMatchObject({
      nivel: 'warn',
      estado: 400,
      motivo: 'Datos inválidos',
      campos: ['email'],
    });
    expect(JSON.stringify(anotada)).not.toContain('no-es-correo');
  });

  it('anota el rechazo de una tarjeta en el navegador, sin sus datos', async () => {
    await http()
      .post('/registro')
      .set('X-Taller', taller.slug)
      .send({
        tipo: 'tarjeta-rechazada',
        visita: VISITA,
        pagina: '/taller/suscripcion',
        motivo: 'Datos inválidos 4111 1111 1111 1111',
      })
      .expect(204);

    expect(await linea('tarjeta-rechazada')).toEqual({
      nivel: 'warn',
      evento: 'tarjeta-rechazada',
      taller: taller.slug,
      visita: VISITA,
      pagina: '/taller/suscripcion',
      motivo: 'Datos inválidos [número]',
    });
  });

  it('une el error 500 con su petición', async () => {
    const prisma = app.get(PrismaPlataforma);
    const falla = vi
      .spyOn(prisma.taller, 'findUnique')
      .mockRejectedValueOnce(new Error('falló con ana@correo.example'));
    const respuesta = await http()
      .get('/usuarios/personal')
      .set('X-Taller', taller.slug)
      .expect(500);
    falla.mockRestore();

    const error = await linea('error');
    expect(error.peticion).toBe(respuesta.headers['x-peticion-id']);
    expect(error.pila).toContain('falló con [correo]');
    expect(await linea('peticion')).toMatchObject({ nivel: 'error', estado: 500 });
  });

  it('no deja en el registro el token de una ruta sin taller', async () => {
    const token = 'aB3'.repeat(14);
    await http().get(`/cotizaciones/${token}`).expect(404);
    expect(JSON.stringify(await linea('peticion'))).not.toContain(token);
  });

  it('recibe páginas y errores del navegador también en el dominio raíz', async () => {
    await http()
      .post('/registro')
      .send({ tipo: 'pagina', visita: VISITA, pagina: '/m/abc' })
      .expect(204);
    expect(await linea('pagina')).toMatchObject({ visita: VISITA, pagina: '/m/:token' });

    await http()
      .post('/registro')
      .set('X-Taller', taller.slug)
      .set('User-Agent', 'Prueba/1.0')
      .send({ tipo: 'error', visita: VISITA, pagina: '/taller', mensaje: 'x is not a function' })
      .expect(204);
    expect(await linea('error-web')).toMatchObject({
      nivel: 'error',
      taller: taller.slug,
      mensaje: 'x is not a function',
      navegador: 'Prueba/1.0',
    });
    expect(lineas.some((l) => l.evento === 'peticion')).toBe(false);
  });

  it('no pierde líneas cuando varias personas comparten la red del taller', async () => {
    const eventos = 100;
    for (let i = 0; i < eventos; i++) {
      await http()
        .post('/registro')
        .send({ tipo: 'pagina', visita: VISITA, pagina: '/taller' })
        .expect(204);
    }
    expect(lineas).toHaveLength(eventos);
  });

  it('rechaza un evento mal formado y no anota la revisión de salud', async () => {
    await http().post('/registro').send({ tipo: 'otro' }).expect(400);
    await http().get('/health').expect(200);
    expect(lineas).toHaveLength(0);
  });
});
