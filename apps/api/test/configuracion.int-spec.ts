import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Rol } from '@tallerlab/contracts';
import sharp from 'sharp';
import type { RolMembresia } from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ALMACEN } from '../src/shared/domain/index.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { AlmacenEnMemoria } from './almacen-memoria.js';
import { conTaller, tallerId } from './apoyo/taller-de-prueba.js';

const semana = [
  { dia: 0, cerrado: true },
  ...[1, 2, 3, 4, 5].map((dia) => ({ dia, abre: '08:00', cierra: '18:00' })),
  { dia: 6, abre: '08:00', cierra: '13:00' },
];

describe('Configuración del taller (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let tokens: TokenAcceso;
  const almacen = new AlmacenEnMemoria();

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ALMACEN)
      .useValue(almacen)
      .compile();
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
    almacen.archivos.clear();
    await prisma.$executeRaw`TRUNCATE usuario, configuracion_taller, bahia, paquete_servicio, repuesto CASCADE`;
  });

  const http = () => conTaller(app.getHttpServer());

  async function token(rol: Rol): Promise<string> {
    const u = await prisma.usuario.create({
      data: {
        email: `${rol}@taller.example`,
        ...(rol === 'CLIENTE'
          ? {}
          : { membresias: { create: { tallerId, rol: rol as RolMembresia } } }),
      },
    });
    return `Bearer ${await tokens.firmar({ id: u.id, rol, tallerId })}`;
  }

  describe('datos del taller', () => {
    it('arranca con valores vacíos y el admin los completa', async () => {
      const admin = await token('ADMIN');

      const inicial = await http().get('/configuracion').set('Authorization', admin).expect(200);
      expect(inicial.body).toEqual({
        nombre: 'Mi taller',
        vehiculos: 'MOTOS',
        nit: null,
        llaveBreb: null,
        banco: null,
        direccion: null,
        whatsapp: null,
        razonSocial: null,
        correoContacto: null,
        horario: null,
        logoUrl: null,
        colorPrimario: null,
        colorSecundario: null,
        ingresoTitulo: null,
        ingresoTexto: null,
        resenaUrl: null,
        ubicacion: null,
        tieneQr: false,
      });

      const res = await http()
        .patch('/configuracion')
        .set('Authorization', admin)
        .send({
          nit: '901234567-8',
          llaveBreb: '@taller42',
          banco: 'Banco de ejemplo',
          horario: semana,
        })
        .expect(200);
      expect(res.body).toMatchObject({
        llaveBreb: '@taller42',
        banco: 'Banco de ejemplo',
        horario: semana,
      });
    });

    it('el enlace de reseñas acepta solo direcciones de Google y se puede quitar', async () => {
      const admin = await token('ADMIN');
      const guardar = (resenaUrl: string | null) =>
        http().patch('/configuracion').set('Authorization', admin).send({ resenaUrl });

      const r = await guardar('https://g.page/r/abc/review').expect(200);
      expect(r.body.resenaUrl).toBe('https://g.page/r/abc/review');
      await guardar('https://google.com.estafa.example/review').expect(400);
      expect((await guardar(null).expect(200)).body.resenaUrl).toBeNull();
    });

    it('rechaza una llave inválida y solo el admin edita', async () => {
      const admin = await token('ADMIN');
      const recepcion = await token('RECEPCION');

      await http()
        .patch('/configuracion')
        .set('Authorization', admin)
        .send({ llaveBreb: 'x' })
        .expect(400);
      await http()
        .patch('/configuracion')
        .set('Authorization', recepcion)
        .send({ banco: 'Billetera' })
        .expect(403);
    });
  });

  it('la vitrina muestra dirección, WhatsApp y horario sin sesión, y nada más', async () => {
    const admin = await token('ADMIN');
    await http()
      .put('/configuracion/horario')
      .set('Authorization', admin)
      .send({ horario: semana })
      .expect(200);
    await http()
      .patch('/configuracion')
      .set('Authorization', admin)
      .send({
        direccion: 'Cra 50 # 30-20, Medellín',
        whatsapp: '3001234567',
        nit: '901234567-8',
        razonSocial: 'Taller de Motos SAS',
        correoContacto: 'Datos@Taller.example',
      })
      .expect(200);
    await http()
      .patch('/configuracion')
      .set('Authorization', admin)
      .send({ whatsapp: '6041234567' })
      .expect(400);

    const res = await http().get('/configuracion/vitrina').expect(200);

    expect(Object.keys(res.body).sort()).toEqual([
      'colorPrimario',
      'colorSecundario',
      'correoContacto',
      'direccion',
      'horario',
      'ingresoTexto',
      'ingresoTitulo',
      'logoUrl',
      'nit',
      'nombre',
      'razonSocial',
      'recibeBreb',
      'recibeReservas',
      'vehiculos',
      'whatsapp',
    ]);
    expect(res.body).toMatchObject({
      direccion: 'Cra 50 # 30-20, Medellín',
      whatsapp: '3001234567',
      razonSocial: 'Taller de Motos SAS',
      correoContacto: 'datos@taller.example',
      horario: semana,
    });
    expect(res.body).not.toHaveProperty('llaveBreb');
  });

  it('el taller escribe los textos de su ingreso, que se ven sin sesión, y los puede quitar', async () => {
    const admin = await token('ADMIN');
    const guardar = (cambios: object) =>
      http().patch('/configuracion').set('Authorization', admin).send(cambios);
    const textos = async () => {
      const { body } = await http().get('/configuracion/vitrina').expect(200);
      return [body.ingresoTitulo, body.ingresoTexto];
    };

    await guardar({ ingresoTitulo: ' Hola, equipo ', ingresoTexto: 'Turnos y órdenes' }).expect(
      200,
    );
    expect(await textos()).toEqual(['Hola, equipo', 'Turnos y órdenes']);
    await guardar({ ingresoTitulo: 'x'.repeat(51) }).expect(400);
    await guardar({ ingresoTitulo: null, ingresoTexto: null }).expect(200);
    expect(await textos()).toEqual([null, null]);
  });

  it('guarda colores de marca y permite subir, servir y quitar el logo solo al admin', async () => {
    const admin = await token('ADMIN');
    const recepcion = await token('RECEPCION');
    await http()
      .patch('/configuracion')
      .set('Authorization', admin)
      .send({ colorPrimario: '#123456', colorSecundario: '#fedcba' })
      .expect(200)
      .then(({ body }) =>
        expect(body).toMatchObject({ colorPrimario: '#123456', colorSecundario: '#fedcba' }),
      );
    await http()
      .patch('/configuracion')
      .set('Authorization', admin)
      .send({ colorPrimario: 'rojo' })
      .expect(400);
    await http()
      .patch('/configuracion')
      .set('Authorization', recepcion)
      .send({ colorPrimario: '#abcdef' })
      .expect(403);

    const logo = await sharp({
      create: { width: 32, height: 32, channels: 3, background: '#123456' },
    })
      .png()
      .toBuffer();
    await http()
      .put('/configuracion/logo')
      .set('Authorization', recepcion)
      .attach('logo', logo, { filename: 'marca.png', contentType: 'image/png' })
      .expect(403);
    const guardado = await http()
      .put('/configuracion/logo')
      .set('Authorization', admin)
      .attach('logo', logo, { filename: 'marca.png', contentType: 'image/png' })
      .expect(200);
    expect(guardado.body.logoUrl).toBe('/api/configuracion/logo');
    await http()
      .get('/configuracion/vitrina')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          logoUrl: '/api/configuracion/logo',
          colorPrimario: '#123456',
        });
      });
    await http().get('/configuracion/logo').expect(200).expect('Content-Type', 'image/webp');
    await http().delete('/configuracion/logo').set('Authorization', recepcion).expect(403);
    await http().delete('/configuracion/logo').set('Authorization', admin).expect(200);
    await http().get('/configuracion/logo').expect(404);
  });

  describe('QR de Bre-B', () => {
    it('el admin sube el QR, se guarda limpio y cualquier usuario lo ve', async () => {
      const admin = await token('ADMIN');
      const cliente = await token('CLIENTE');
      const foto = await sharp({
        create: { width: 3000, height: 3000, channels: 3, background: '#fff' },
      })
        .jpeg()
        .withExif({ IFD0: { Make: 'Celular' } })
        .toBuffer();

      const res = await http()
        .put('/configuracion/qr')
        .set('Authorization', admin)
        .attach('qr', foto, { filename: 'qr.jpg', contentType: 'image/jpeg' })
        .expect(200);
      expect(res.body.tieneQr).toBe(true);

      const qr = await http()
        .get('/configuracion/qr')
        .set('Authorization', cliente)
        .buffer(true)
        .parse((r, cb) => {
          const partes: Buffer[] = [];
          r.on('data', (p: Buffer) => partes.push(p));
          r.on('end', () => cb(null, Buffer.concat(partes)));
        })
        .expect(200)
        .expect('Content-Type', 'image/png');
      const meta = await sharp(qr.body as Buffer).metadata();
      expect(meta).toMatchObject({ format: 'png', width: 1024 });
      expect(meta.exif).toBeUndefined();
    });

    it('rechaza archivos que no son imagen y pide el campo correcto', async () => {
      const admin = await token('ADMIN');

      await http()
        .put('/configuracion/qr')
        .set('Authorization', admin)
        .attach('qr', Buffer.from('<script>alert(1)</script>'), {
          filename: 'qr.png',
          contentType: 'image/png',
        })
        .expect(400);
      await http().put('/configuracion/qr').set('Authorization', admin).expect(400);
      await http().get('/configuracion/qr').set('Authorization', admin).expect(404);
    });

    it('sin sesión el QR se pide igual, para pagar desde el enlace', async () => {
      await http().get('/configuracion/qr').expect(404);
    });
  });

  describe('bahías', () => {
    it('el admin crea, renombra y desactiva; los nombres no se repiten', async () => {
      const admin = await token('ADMIN');
      const meca = await token('MECANICO');

      const b1 = await http()
        .post('/bahias')
        .set('Authorization', admin)
        .send({ nombre: 'Bahía 1' })
        .expect(201);
      await http()
        .post('/bahias')
        .set('Authorization', admin)
        .send({ nombre: 'bahía 1' })
        .expect(409);
      await http()
        .patch(`/bahias/${b1.body.id}`)
        .set('Authorization', admin)
        .send({ activa: false, nombre: 'Elevador' })
        .expect(200);

      const lista = await http().get('/bahias').set('Authorization', meca).expect(200);
      expect(lista.body).toEqual([{ id: b1.body.id, nombre: 'Elevador', activa: false }]);
      await http().post('/bahias').set('Authorization', meca).send({ nombre: 'X' }).expect(403);
      await http()
        .patch('/bahias/00000000-0000-4000-8000-000000000000')
        .set('Authorization', admin)
        .send({ activa: true })
        .expect(404);
    });

    it('no renombra una bahía con el nombre de otra', async () => {
      const admin = await token('ADMIN');
      await http().post('/bahias').set('Authorization', admin).send({ nombre: 'Bahía 1' });
      const b2 = await http()
        .post('/bahias')
        .set('Authorization', admin)
        .send({ nombre: 'Bahía 2' });

      await http()
        .patch(`/bahias/${b2.body.id}`)
        .set('Authorization', admin)
        .send({ nombre: 'Bahía 1' })
        .expect(409);
    });
  });

  describe('paquetes de servicio', () => {
    it('crea un paquete con repuestos y el cliente solo ve los activos', async () => {
      const admin = await token('ADMIN');
      const cliente = await token('CLIENTE');
      const aceite = await prisma.repuesto.create({
        data: { tallerId, sku: 'ACE-20W50', nombre: 'Aceite 20W50', precioVenta: 38000 },
      });

      const general = await http()
        .post('/paquetes')
        .set('Authorization', admin)
        .send({
          nombre: 'Mantenimiento general',
          precioManoObra: 80000,
          minutosEstimados: 90,
          repuestos: [{ repuestoId: aceite.id, cantidad: 1 }],
        })
        .expect(201);
      expect(general.body).toMatchObject({
        precioManoObra: 80000,
        kilometraje: null,
        revisiones: [],
        activo: true,
        repuestos: [{ repuestoId: aceite.id, cantidad: 1, nombre: 'Aceite 20W50' }],
      });
      const viejo = await http()
        .post('/paquetes')
        .set('Authorization', admin)
        .send({ nombre: 'Paquete viejo', precioManoObra: 10000, minutosEstimados: 30 })
        .expect(201);
      await http()
        .patch(`/paquetes/${viejo.body.id}`)
        .set('Authorization', admin)
        .send({ activo: false })
        .expect(200);

      const paraCliente = await http().get('/paquetes').set('Authorization', cliente).expect(200);
      const paraAdmin = await http().get('/paquetes').set('Authorization', admin).expect(200);
      expect(paraCliente.body.map((p: { nombre: string }) => p.nombre)).toEqual([
        'Mantenimiento general',
      ]);
      expect(paraAdmin.body).toHaveLength(2);
    });

    it('edita nombre, precio, kilometraje y lista de revisión', async () => {
      const admin = await token('ADMIN');
      const creado = await http()
        .post('/paquetes')
        .set('Authorization', admin)
        .send({ nombre: 'Revision 3000', precioManoObra: 1000, minutosEstimados: 60 })
        .expect(201);

      const editado = await http()
        .patch(`/paquetes/${creado.body.id}`)
        .set('Authorization', admin)
        .send({
          nombre: 'Revisión MXT 3.000 km',
          precioManoObra: 0,
          kilometraje: 3000,
          revisiones: ['Cambiar aceite de motor', 'Ajustar cadena'],
        })
        .expect(200);
      expect(editado.body).toMatchObject({
        nombre: 'Revisión MXT 3.000 km',
        precioManoObra: 0,
        minutosEstimados: 60,
        kilometraje: 3000,
        revisiones: ['Cambiar aceite de motor', 'Ajustar cadena'],
      });
    });

    it('reemplaza los repuestos al editar y valida que existan', async () => {
      const admin = await token('ADMIN');
      const [aceite, filtro] = await Promise.all([
        prisma.repuesto.create({ data: { tallerId, sku: 'A', nombre: 'Aceite', precioVenta: 1 } }),
        prisma.repuesto.create({ data: { tallerId, sku: 'F', nombre: 'Filtro', precioVenta: 1 } }),
      ]);
      const paquete = await http()
        .post('/paquetes')
        .set('Authorization', admin)
        .send({
          nombre: 'Cambio de aceite',
          precioManoObra: 20000,
          minutosEstimados: 30,
          repuestos: [{ repuestoId: aceite.id, cantidad: 1 }],
        });

      const editado = await http()
        .patch(`/paquetes/${paquete.body.id}`)
        .set('Authorization', admin)
        .send({ repuestos: [{ repuestoId: filtro.id, cantidad: 2 }] })
        .expect(200);
      expect(editado.body.repuestos).toEqual([
        { repuestoId: filtro.id, cantidad: 2, nombre: 'Filtro' },
      ]);

      const inexistente = '00000000-0000-4000-8000-000000000000';
      await http()
        .patch(`/paquetes/${paquete.body.id}`)
        .set('Authorization', admin)
        .send({ repuestos: [{ repuestoId: inexistente, cantidad: 1 }] })
        .expect(400);
      await http()
        .patch(`/paquetes/${paquete.body.id}`)
        .set('Authorization', admin)
        .send({
          repuestos: [
            { repuestoId: filtro.id, cantidad: 1 },
            { repuestoId: filtro.id, cantidad: 1 },
          ],
        })
        .expect(400);
      await http()
        .patch(`/paquetes/${inexistente}`)
        .set('Authorization', admin)
        .send({ activo: false })
        .expect(404);
      await http()
        .post('/paquetes')
        .set('Authorization', admin)
        .send({ nombre: 'cambio de ACEITE', precioManoObra: 1, minutosEstimados: 30 })
        .expect(409);
    });
  });
});
