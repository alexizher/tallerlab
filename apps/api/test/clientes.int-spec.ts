import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { RolMembresia } from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import type { Rol } from '@tallerlab/contracts';
import { conTaller, tallerId } from './apoyo/taller-de-prueba.js';

describe('Clientes y motos (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let tokens: TokenAcceso;

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
    tokens = app.get(TokenAcceso);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, reserva, paquete_servicio, bahia CASCADE`;
  });

  const http = () => conTaller(app.getHttpServer());

  async function usuario(rol: Rol, email: string): Promise<{ id: string; token: string }> {
    const creado = await prisma.usuario.create({
      data: {
        email,
        ...(rol === 'CLIENTE'
          ? {
              clientes: {
                create: { tallerId, nombre: 'Cliente', aceptaTratamientoDatosEn: new Date() },
              },
            }
          : { membresias: { create: { tallerId, rol: rol as RolMembresia } } }),
      },
    });
    return {
      id: creado.id,
      token: `Bearer ${await tokens.firmar({ id: creado.id, rol, tallerId })}`,
    };
  }

  const nueva = {
    placa: 'abc 12d',
    marca: 'Kuntur',
    modelo: 'KMAX',
    anio: 2024,
    cilindraje: 155,
    kmActual: 1200,
  };

  describe('el cliente con sus motos', () => {
    it('registra, lista, actualiza y borra su moto', async () => {
      const ana = await usuario('CLIENTE', 'ana@correo.example');

      const creada = await http()
        .post('/motos')
        .set('Authorization', ana.token)
        .send(nueva)
        .expect(201);
      expect(creada.body).toMatchObject({ placa: 'ABC12D', kmActual: 1200 });

      const lista = await http().get('/motos').set('Authorization', ana.token).expect(200);
      expect(lista.body).toHaveLength(1);

      const editada = await http()
        .patch(`/motos/${creada.body.id}`)
        .set('Authorization', ana.token)
        .send({ kmActual: 1500, modelo: 'KMAX 155' })
        .expect(200);
      expect(editada.body).toMatchObject({ kmActual: 1500, modelo: 'KMAX 155' });

      await http().delete(`/motos/${creada.body.id}`).set('Authorization', ana.token).expect(204);
      expect(await prisma.moto.count()).toBe(0);
    });

    it('registra la moto al reservar sin año: solo lo básico', async () => {
      const ana = await usuario('CLIENTE', 'ana@correo.example');
      const { anio: _anio, ...sinAnio } = nueva;
      const creada = await http()
        .post('/motos')
        .set('Authorization', ana.token)
        .send(sinAnio)
        .expect(201);
      expect(creada.body.anio).toBeNull();
    });

    it('guarda el km diario y las fechas de SOAT y técnico-mecánica', async () => {
      const ana = await usuario('CLIENTE', 'ana@correo.example');
      const creada = await http()
        .post('/motos')
        .set('Authorization', ana.token)
        .send({ ...nueva, kmDiario: 25, venceSoat: '2027-05-10' })
        .expect(201);
      expect(creada.body).toMatchObject({
        kmDiario: 25,
        venceSoat: '2027-05-10',
        venceTecnomecanica: null,
      });

      const editada = await http()
        .patch(`/motos/${creada.body.id}`)
        .set('Authorization', ana.token)
        .send({ venceTecnomecanica: '2027-08-01', venceSoat: null })
        .expect(200);
      expect(editada.body).toMatchObject({
        kmDiario: 25,
        venceSoat: null,
        venceTecnomecanica: '2027-08-01',
      });

      await http()
        .patch(`/motos/${creada.body.id}`)
        .set('Authorization', ana.token)
        .send({ venceSoat: '10/05/2027' })
        .expect(400);
      await http()
        .patch(`/motos/${creada.body.id}`)
        .set('Authorization', ana.token)
        .send({ kmDiario: 5000 })
        .expect(400);
    });

    it('actualizar el km registra la fecha de la lectura', async () => {
      const ana = await usuario('CLIENTE', 'ana@correo.example');
      const { body } = await http().post('/motos').set('Authorization', ana.token).send(nueva);
      const antes = await prisma.moto.findUniqueOrThrow({ where: { id: body.id } });

      await new Promise((r) => setTimeout(r, 10));
      await http()
        .patch(`/motos/${body.id}`)
        .set('Authorization', ana.token)
        .send({ kmActual: 2000 })
        .expect(200);
      const despues = await prisma.moto.findUniqueOrThrow({ where: { id: body.id } });

      expect(despues.kmActualEn.getTime()).toBeGreaterThan(antes.kmActualEn.getTime());
    });

    it('rechaza placa repetida, km menor y datos fuera de rango', async () => {
      const ana = await usuario('CLIENTE', 'ana@correo.example');
      const { body } = await http().post('/motos').set('Authorization', ana.token).send(nueva);

      await http().post('/motos').set('Authorization', ana.token).send(nueva).expect(409);
      await http()
        .post('/motos')
        .set('Authorization', ana.token)
        .send({ ...nueva, placa: 'XYZ98E', cilindraje: 20 })
        .expect(400);
      await http()
        .post('/motos')
        .set('Authorization', ana.token)
        .send({ ...nueva, placa: 'ABC123' })
        .expect(400);
      const res = await http()
        .patch(`/motos/${body.id}`)
        .set('Authorization', ana.token)
        .send({ kmActual: 100 })
        .expect(400);
      expect(res.body.message).toBe('El kilometraje no puede ser menor al último registrado');
    });

    it('no toca ni borra motos ajenas', async () => {
      const ana = await usuario('CLIENTE', 'ana@correo.example');
      const beto = await usuario('CLIENTE', 'beto@correo.example');
      const { body } = await http().post('/motos').set('Authorization', ana.token).send(nueva);

      await http()
        .patch(`/motos/${body.id}`)
        .set('Authorization', beto.token)
        .send({ modelo: 'X' })
        .expect(403);
      await http().delete(`/motos/${body.id}`).set('Authorization', beto.token).expect(403);
      expect((await http().get('/motos').set('Authorization', beto.token)).body).toEqual([]);
    });

    it('no borra una moto con historial', async () => {
      const ana = await usuario('CLIENTE', 'ana@correo.example');
      const { body } = await http().post('/motos').set('Authorization', ana.token).send(nueva);
      const bahia = await prisma.bahia.create({ data: { tallerId, nombre: 'Bahía 1' } });
      const paquete = await prisma.paqueteServicio.create({
        data: { tallerId, nombre: 'General', precioManoObra: 80000, minutosEstimados: 90 },
      });
      await prisma.reserva.create({
        data: {
          tallerId,
          motoId: body.id,
          bahiaId: bahia.id,
          paqueteId: paquete.id,
          inicio: new Date('2030-01-07T14:00:00Z'),
          fin: new Date('2030-01-07T15:00:00Z'),
        },
      });

      await http().delete(`/motos/${body.id}`).set('Authorization', ana.token).expect(409);
    });
  });

  describe('perfil del cliente', () => {
    it('no deja poner un celular que ya es de otro cliente', async () => {
      const ana = await usuario('CLIENTE', 'ana@correo.example');
      const beto = await usuario('CLIENTE', 'beto@correo.example');
      await http()
        .patch('/clientes/yo')
        .set('Authorization', ana.token)
        .send({ telefono: '300 555 0123' })
        .expect(200);
      await http()
        .patch('/clientes/yo')
        .set('Authorization', beto.token)
        .send({ telefono: '3005550123' })
        .expect(409);
      // El mismo cliente puede volver a guardar su propio número.
      await http()
        .patch('/clientes/yo')
        .set('Authorization', ana.token)
        .send({ telefono: '300 555 0123' })
        .expect(200);
    });

    it('guarda teléfono y documento cifrados y los devuelve legibles', async () => {
      const ana = await usuario('CLIENTE', 'ana@correo.example');

      const res = await http()
        .patch('/clientes/yo')
        .set('Authorization', ana.token)
        .send({ telefono: '300 555 0123', documento: '1000000001', nombre: 'Ana María' })
        .expect(200);

      expect(res.body).toMatchObject({
        email: 'ana@correo.example',
        nombre: 'Ana María',
        telefono: '3005550123',
        documento: '1000000001',
      });
      const fila = await prisma.cliente.findFirstOrThrow();
      expect(fila.telefonoCifrado).toMatch(/^v1:/);
      expect(fila.documentoCifrado).not.toContain('1000000001');
      const leido = await http().get('/clientes/yo').set('Authorization', ana.token).expect(200);
      expect(leido.body.documento).toBe('1000000001');
    });

    it('el perfil de cliente no existe para el personal', async () => {
      const meca = await usuario('MECANICO', 'meca@taller.example');

      await http().get('/clientes/yo').set('Authorization', meca.token).expect(403);
    });
  });

  describe('mostrador', () => {
    it('recepción crea el cliente y le registra la moto', async () => {
      const recepcion = await usuario('RECEPCION', 'recepcion@taller.example');

      const cliente = await http()
        .post('/clientes')
        .set('Authorization', recepcion.token)
        .send({
          email: 'Nuevo@Correo.example',
          nombre: 'Carlos',
          telefono: '+57 300 111 2233',
          aceptaTratamientoDatos: true,
        })
        .expect(201);
      expect(cliente.body).toMatchObject({
        email: 'nuevo@correo.example',
        telefono: '+573001112233',
      });

      await http()
        .post(`/clientes/${cliente.body.id}/motos`)
        .set('Authorization', recepcion.token)
        .send(nueva)
        .expect(201);
      const motos = await http()
        .get(`/clientes/${cliente.body.id}/motos`)
        .set('Authorization', recepcion.token)
        .expect(200);
      expect(motos.body).toHaveLength(1);
      const usuarioCreado = await prisma.usuario.findUniqueOrThrow({
        where: { email: 'nuevo@correo.example' },
      });
      expect(await prisma.cliente.count({ where: { usuarioId: usuarioCreado.id, tallerId } })).toBe(
        1,
      );
    });

    it('registra al cliente sin correo, solo con el celular', async () => {
      const recepcion = await usuario('RECEPCION', 'recepcion@taller.example');

      const cliente = await http()
        .post('/clientes')
        .set('Authorization', recepcion.token)
        .send({
          email: '',
          nombre: 'Don Jorge',
          telefono: '3104445566',
          aceptaTratamientoDatos: true,
        })
        .expect(201);
      expect(cliente.body).toMatchObject({ email: null, telefono: '3104445566' });

      await http()
        .post('/clientes')
        .set('Authorization', recepcion.token)
        .send({ nombre: 'Otro', telefono: '310 444 5566', aceptaTratamientoDatos: true })
        .expect(409);
      await http()
        .post('/clientes')
        .set('Authorization', recepcion.token)
        .send({ nombre: 'Sin celular', aceptaTratamientoDatos: true })
        .expect(400);
    });

    it('recepción corrige nombre, celular, correo y cédula mal digitados', async () => {
      const recepcion = await usuario('RECEPCION', 'recepcion@taller.example');
      await usuario('CLIENTE', 'ana@correo.example');
      const crear = (nombre: string, telefono: string) =>
        http()
          .post('/clientes')
          .set('Authorization', recepcion.token)
          .send({ nombre, telefono, aceptaTratamientoDatos: true })
          .expect(201);
      const jorge = (await crear('Jorje', '3104445566')).body.id;
      await crear('Luis', '3109998888');
      const editar = (cambios: object) =>
        http().patch(`/clientes/${jorge}`).set('Authorization', recepcion.token).send(cambios);

      const corregido = await editar({
        nombre: 'Jorge',
        telefono: '3104445567',
        email: 'Jorge@Correo.example',
        documento: '1037000111',
      }).expect(200);
      expect(corregido.body).toMatchObject({
        nombre: 'Jorge',
        telefono: '3104445567',
        email: 'jorge@correo.example',
        documento: '1037000111',
      });
      await editar({ telefono: '3104445567' }).expect(200);
      await editar({ telefono: '3109998888' }).expect(409);
      await editar({ email: 'ana@correo.example' }).expect(403);
      // El correo ya es de la cuenta: el taller no lo cambia ni lo borra.
      await editar({ email: 'otro@correo.example' }).expect(403);
      await editar({ email: '' }).expect(403);
      const sinCedula = await editar({ documento: '' }).expect(200);
      expect(sinCedula.body).toMatchObject({ email: 'jorge@correo.example', documento: null });
    });

    it('exige autorización de datos y rechaza correos existentes', async () => {
      const recepcion = await usuario('RECEPCION', 'recepcion@taller.example');
      await usuario('CLIENTE', 'ana@correo.example');
      const base = { nombre: 'Carlos', telefono: '3001234567', aceptaTratamientoDatos: true };

      await http()
        .post('/clientes')
        .set('Authorization', recepcion.token)
        .send({ ...base, email: 'x@correo.example', aceptaTratamientoDatos: false })
        .expect(400);
      await http()
        .post('/clientes')
        .set('Authorization', recepcion.token)
        .send({ ...base, email: 'ana@correo.example' })
        .expect(409);
    });

    it('el mecánico no ve ni crea clientes ni motos de clientes', async () => {
      const meca = await usuario('MECANICO', 'meca@taller.example');
      const ana = await usuario('CLIENTE', 'ana@correo.example');
      const cliente = await prisma.cliente.findFirstOrThrow({ where: { usuarioId: ana.id } });

      await http()
        .post('/clientes')
        .set('Authorization', meca.token)
        .send({
          email: 'x@correo.example',
          nombre: 'X',
          telefono: '3001234567',
          aceptaTratamientoDatos: true,
        })
        .expect(403);
      await http()
        .post(`/clientes/${cliente.id}/motos`)
        .set('Authorization', meca.token)
        .send(nueva)
        .expect(403);
      await http()
        .get(`/clientes/${cliente.id}/motos`)
        .set('Authorization', meca.token)
        .expect(403);
    });

    it('cliente inexistente responde 404', async () => {
      const recepcion = await usuario('RECEPCION', 'recepcion@taller.example');
      const inexistente = '00000000-0000-4000-8000-000000000000';

      await http()
        .get(`/clientes/${inexistente}/motos`)
        .set('Authorization', recepcion.token)
        .expect(404);
      await http()
        .post(`/clientes/${inexistente}/motos`)
        .set('Authorization', recepcion.token)
        .send(nueva)
        .expect(404);
    });
  });
});
