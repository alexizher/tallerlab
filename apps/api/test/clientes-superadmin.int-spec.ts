import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba, type TallerDePrueba } from './apoyo/taller-de-prueba.js';

describe('Cuenta de soporte y clientes (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let a: TallerDePrueba;
  const enA = () => conTaller(app.getHttpServer(), 'taller-a');

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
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
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, pago, auditoria, outbox CASCADE`;
    a = await crearTallerDePrueba(prisma, 'taller-a');
  });

  const registro = (email: string) => ({
    email,
    nombre: 'Marta Ríos',
    aceptaTratamientoDatos: true,
  });

  it('una cuenta de superadmin no se enlaza como cliente, ni en el registro ni en el mostrador', async () => {
    await prisma.usuario.create({ data: { email: 'soporte@tallerlab.example', superadmin: true } });

    await enA().post('/auth/registro').send(registro('soporte@tallerlab.example')).expect(409);
    await enA()
      .post('/clientes')
      .set('Authorization', a.recepcion.token)
      .send({
        email: 'soporte@tallerlab.example',
        nombre: 'Soporte',
        telefono: '3009998877',
        aceptaTratamientoDatos: true,
      })
      .expect(409);
    expect(await prisma.cliente.count({ where: { usuario: { superadmin: true } } })).toBe(0);
  });
});
