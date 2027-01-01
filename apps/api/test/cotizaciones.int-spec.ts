import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { ALMACEN, ENVIADOR_CORREO } from '../src/shared/domain/index.js';
import type { EnviadorCorreo } from '../src/shared/domain/index.js';
import { AlmacenEnMemoria } from './almacen-memoria.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearCliente, crearTallerDePrueba } from './apoyo/taller-de-prueba.js';

const FIRMA = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const LINEAS = [
  { tipo: 'MANO_OBRA', descripcion: 'Instalación', cantidad: 1, precioUnitario: 25000 },
  {
    tipo: 'REPUESTO',
    procedencia: 'COMPRADO_FUERA',
    descripcion: 'Bombillas',
    cantidad: 2,
    precioUnitario: 12500,
  },
];

describe('Cotizaciones (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  const correo = { enviar: vi.fn<EnviadorCorreo['enviar']>().mockResolvedValue(undefined) };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ALMACEN)
      .useValue(new AlmacenEnMemoria())
      .overrideProvider(ENVIADOR_CORREO)
      .useValue(correo)
      .compile();
    app = mod.createNestApplication<NestExpressApplication>({ logger: ['error'] });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('acepta sin cuenta y convierte solo una vez, respetando los precios y el taller', async () => {
    await prisma.$executeRaw`TRUNCATE usuario, repuesto CASCADE`;
    const a = await crearTallerDePrueba(prisma, 'cotizacion-a');
    const b = await crearTallerDePrueba(prisma, 'cotizacion-b');
    const http = conTaller(app.getHttpServer(), a.slug);
    const otro = conTaller(app.getHttpServer(), b.slug);
    const moto = await prisma.moto.create({
      data: {
        tallerId: a.tallerId,
        clienteId: a.cliente.clienteId,
        placa: 'COT12A',
        marca: 'Kuntur',
        modelo: 'KMAX',
        cilindraje: 155,
        kmActual: 12000,
        kmActualEn: new Date(),
      },
    });
    const repuesto = await prisma.repuesto.create({
      data: { tallerId: a.tallerId, sku: 'COT-FILTRO', nombre: 'Filtro', precioVenta: 15000 },
    });
    const lineas = [
      ...LINEAS,
      {
        tipo: 'REPUESTO',
        procedencia: 'INVENTARIO',
        repuestoId: repuesto.id,
        descripcion: 'Filtro',
        cantidad: 1,
        precioUnitario: 15000,
      },
    ];
    const crear = () =>
      http
        .post('/cotizaciones')
        .set('Authorization', a.recepcion.token)
        .send({ motoId: moto.id, vigenciaDias: 5, notas: 'Incluye instalación.', lineas });
    const { body: enviada } = await crear().expect(201);
    const enviar = (canal: string) =>
      http
        .post(`/cotizaciones/${enviada.id}/enviar`)
        .set('Authorization', a.recepcion.token)
        .send({ canal });
    await enviar('CORREO').expect(204);
    await enviar('CORREO').expect(204);
    await enviar('WHATSAPP').expect(409);
    expect(correo.enviar).toHaveBeenCalledTimes(1);
    expect(correo.enviar).toHaveBeenCalledWith(
      expect.objectContaining({
        para: 'cliente@cotizacion-a.example',
        texto: expect.stringContaining(`/cotizacion/${enviada.token}`),
      }),
    );
    const publica = `/cotizaciones/enlace/${enviada.token}`;
    await otro.get(publica).expect(404);
    await otro.get(`/cotizaciones/${enviada.id}`).set('Authorization', b.admin.token).expect(404);
    const { body: visible } = await http.get(publica).expect(200);
    expect(visible).toMatchObject({
      estado: 'ENVIADA',
      total: 65000,
      lineas: [...LINEAS, { descripcion: 'Filtro', precioUnitario: 15000 }],
    });
    expect(visible).not.toHaveProperty('motoId');
    await http.post(publica).send({ decision: 'ACEPTADA' }).expect(200);
    await http.post(publica).send({ decision: 'RECHAZADA' }).expect(409);

    await prisma.repuesto.update({ where: { id: repuesto.id }, data: { precioVenta: 28000 } });

    const datos = {
      cotizacionId: enviada.id,
      motoId: moto.id,
      kmIngreso: 12000,
      gasolina: 75,
      checklist: [{ item: 'Frenos', estado: 'BIEN' }],
    };
    const convertir = () =>
      http
        .post('/ordenes/recepcion')
        .set('Authorization', a.recepcion.token)
        .field('datos', JSON.stringify(datos))
        .attach('firma', FIRMA, 'firma.png');
    const respuestas = await Promise.all([convertir(), convertir()]);
    expect(respuestas.map(({ status }) => status).sort()).toEqual([201, 409]);
    const orden = respuestas.find(({ status }) => status === 201)?.body;
    expect(orden).toEqual(expect.objectContaining({ id: expect.any(String) }));
    const { body: recibida } = await http
      .get(`/ordenes/${orden.id}`)
      .set('Authorization', a.admin.token)
      .expect(200);
    expect(recibida).toMatchObject({
      estado: 'RECIBIDA',
      total: 65000,
      lineas: [
        ...LINEAS,
        { descripcion: 'Filtro', precioUnitario: 15000, procedencia: 'INVENTARIO' },
      ],
    });
    const { body: listado } = await http
      .get('/cotizaciones?estado=CONVERTIDA')
      .set('Authorization', a.admin.token)
      .expect(200);
    expect(listado.filas).toEqual([expect.objectContaining({ id: enviada.id, ordenId: orden.id })]);

    const { body: rechazada } = await crear().expect(201);
    const rechazar = `/cotizaciones/enlace/${rechazada.token}`;
    await http
      .post(rechazar)
      .send({ decision: 'RECHAZADA' })
      .expect(200)
      .expect(({ body }) => expect(body.estado).toBe('RECHAZADA'));
    await http.post(rechazar).send({ decision: 'ACEPTADA' }).expect(409);
    const { body: segunda } = await crear().expect(201);
    await prisma.$executeRaw`UPDATE cotizacion SET vence_en = CURRENT_TIMESTAMP - interval '1 day' WHERE id = ${segunda.id}::uuid`;
    const vencida = `/cotizaciones/enlace/${segunda.token}`;
    await http
      .get(vencida)
      .expect(200)
      .expect(({ body }) => expect(body.estado).toBe('VENCIDA'));
    await http.post(vencida).send({ decision: 'ACEPTADA' }).expect(409);
    const { body: listaVencidas } = await http
      .get('/cotizaciones?estado=VENCIDA')
      .set('Authorization', a.admin.token)
      .expect(200);
    expect(listaVencidas.filas).toEqual([
      expect.objectContaining({ id: segunda.id, estado: 'VENCIDA' }),
    ]);

    const { body: conCambio } = await crear().expect(201);
    const enlaceAnterior = `/cotizaciones/enlace/${conCambio.token}`;
    const otroCliente = await crearCliente(prisma, a.tallerId, 'otro-cliente@cotizacion-a.example');
    await prisma.moto.update({
      where: { id: moto.id },
      data: { clienteId: otroCliente.clienteId },
    });
    await http.get(enlaceAnterior).expect(404);
    await http.post(enlaceAnterior).send({ decision: 'ACEPTADA' }).expect(404);
    await http
      .post(`/cotizaciones/${conCambio.id}/enviar`)
      .set('Authorization', a.admin.token)
      .send({ canal: 'CORREO' })
      .expect(409);
    await http
      .delete(`/clientes/${a.cliente.clienteId}`)
      .set('Authorization', a.admin.token)
      .expect(409)
      .expect(({ body }) => expect(body.message).toMatch(/cotizaciones/));
  });
});
