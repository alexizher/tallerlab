import { reciboOrden } from '@tallerlab/contracts';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import {
  conTaller,
  crearCliente,
  crearTallerDePrueba,
  firmarToken,
  numeroOrden,
  type TallerDePrueba,
} from './apoyo/taller-de-prueba.js';
import { enlaceDePrueba } from './apoyo/enlace-de-prueba.js';

const TOKEN = 'abcdefghijklmnopqrstuvwxyz012345';

describe('Recibo de la orden entregada (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let a: TallerDePrueba;
  let b: TallerDePrueba;
  let otroCliente: { id: string; token: string };
  let entregada: { id: string; numero: number };
  let abierta: { id: string; numero: number };

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, repuesto, configuracion_taller, outbox, auditoria CASCADE`;
    a = await crearTallerDePrueba(prisma, 'recibo-a');
    b = await crearTallerDePrueba(prisma, 'recibo-b');
    const otro = await crearCliente(prisma, a.tallerId, 'otro@recibo-a.example', 'Otro cliente');
    otroCliente = {
      id: otro.usuarioId,
      token: await firmarToken({ id: otro.usuarioId, rol: 'CLIENTE', tallerId: a.tallerId }),
    };
    await prisma.configuracionTaller.create({
      data: {
        tallerId: a.tallerId,
        nombre: 'Taller Recibo',
        nit: '900123456-7',
        direccion: 'Calle 1 # 2-3',
        whatsapp: '3001112233',
      },
    });
    await prisma.usuario.update({ where: { id: a.recepcion.id }, data: { nombre: 'Rosa Caja' } });
    await prisma.usuario.update({ where: { id: a.admin.id }, data: { nombre: 'Adán Admin' } });
    const moto = await prisma.moto.create({
      data: {
        tallerId: a.tallerId,
        clienteId: a.cliente.clienteId,
        placa: 'ABC12D',
        marca: 'Kuntur',
        modelo: 'KMAX',
        anio: 2023,
        cilindraje: 155,
        kmActual: 12400,
        kmActualEn: new Date(),
        ...enlaceDePrueba(TOKEN),
      },
    });
    const crear = (estado: 'ENTREGADA' | 'EN_REPARACION') =>
      prisma.orden.create({
        data: {
          tallerId: a.tallerId,
          numero: numeroOrden(),
          motoId: moto.id,
          estado,
          kmIngreso: 12400,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
          total: 118000,
          entregadaEn: estado === 'ENTREGADA' ? new Date('2026-12-01T15:30:00Z') : null,
          lineas: {
            create: [
              {
                tallerId: a.tallerId,
                tipo: 'MANO_OBRA',
                descripcion: 'Cambio de aceite',
                cantidad: 1,
                precioUnitario: 30000,
                origen: 'PAQUETE',
              },
              {
                tallerId: a.tallerId,
                tipo: 'REPUESTO',
                descripcion: 'Aceite 10W40',
                cantidad: 2,
                precioUnitario: 44000,
                origen: 'PAQUETE',
              },
            ],
          },
        },
        select: { id: true, numero: true },
      });
    entregada = await crear('ENTREGADA');
    abierta = await crear('EN_REPARACION');
    await prisma.pago.createMany({
      data: [
        {
          tallerId: a.tallerId,
          ordenId: entregada.id,
          valor: 18000,
          metodo: 'EFECTIVO',
          tipo: 'ABONO_RECEPCION',
          registradoPor: a.recepcion.id,
        },
        {
          tallerId: a.tallerId,
          ordenId: entregada.id,
          valor: 100000,
          metodo: 'BREB',
          tipo: 'CIERRE',
          comprobanteKey: 'comprobante',
          registradoPor: a.recepcion.id,
        },
      ],
    });
    await prisma.historialEstadoOrden.create({
      data: {
        tallerId: a.tallerId,
        ordenId: entregada.id,
        de: 'PAGADA',
        a: 'ENTREGADA',
        usuarioId: a.admin.id,
      },
    });
    await prisma.repuestoInstalado.create({
      data: {
        tallerId: a.tallerId,
        motoId: moto.id,
        ordenId: entregada.id,
        descripcion: 'Aceite 10W40',
        kmInstalacion: 12400,
        instaladoEn: new Date('2026-12-01T15:30:00Z'),
        garantiaHasta: new Date('2027-03-01'),
        vidaKm: 3000,
      },
    });
  });

  const http = () => conTaller(app.getHttpServer(), a.slug);

  it('el dueño ve el recibo completo de su orden entregada', async () => {
    const res = await http()
      .get(`/ordenes/${entregada.id}/recibo`)
      .set('Authorization', a.cliente.token)
      .expect(200);
    const recibo = reciboOrden.parse(res.body);
    expect(recibo.taller).toEqual({
      nombre: 'Taller Recibo',
      nit: '900123456-7',
      razonSocial: null,
      direccion: 'Calle 1 # 2-3',
      whatsapp: '3001112233',
    });
    expect(recibo).toMatchObject({
      ordenNumero: entregada.numero,
      placa: 'ABC12D',
      marca: 'Kuntur',
      modelo: 'KMAX',
      kmIngreso: 12400,
      total: 118000,
      entregadoPor: 'Adán Admin',
      entregadaEn: '2026-12-01T15:30:00.000Z',
    });
    expect(recibo.lineas).toHaveLength(2);
    expect(
      recibo.pagos.map((p) => [p.tipo, p.metodo, p.valor, p.recibidoPor, p.conComprobante]),
    ).toEqual([
      ['ABONO_RECEPCION', 'EFECTIVO', 18000, 'Rosa Caja', false],
      ['CIERRE', 'BREB', 100000, 'Rosa Caja', true],
    ]);
    expect(recibo.repuestos).toEqual([
      {
        descripcion: 'Aceite 10W40',
        garantiaHasta: '2027-03-01',
        procedencia: 'COMPRADO_FUERA',
        marca: null,
        proximoCambio: 'Próximo cambio a los 15.400 km',
      },
    ]);
  });

  it('el personal del taller también lo ve', async () => {
    await http()
      .get(`/ordenes/${entregada.id}/recibo`)
      .set('Authorization', a.recepcion.token)
      .expect(200);
  });

  it('otro cliente del mismo taller no lo ve', async () => {
    await http()
      .get(`/ordenes/${entregada.id}/recibo`)
      .set('Authorization', otroCliente.token)
      .expect(403);
  });

  it('otro taller no lo ve', async () => {
    await conTaller(app.getHttpServer(), b.slug)
      .get(`/ordenes/${entregada.id}/recibo`)
      .set('Authorization', b.admin.token)
      .expect(404);
    // Con el token de otro taller en el subdominio del primero, no pasa la autenticación.
    await http()
      .get(`/ordenes/${entregada.id}/recibo`)
      .set('Authorization', b.admin.token)
      .expect(401);
  });

  it('una orden que no está entregada no tiene recibo', async () => {
    await http()
      .get(`/ordenes/${abierta.id}/recibo`)
      .set('Authorization', a.cliente.token)
      .expect(404);
  });

  it('con el enlace de la moto se ve sin cuenta', async () => {
    const res = await http()
      .get(`/publico/motos/${TOKEN}/ordenes/${entregada.numero}/recibo`)
      .expect(200);
    expect(reciboOrden.parse(res.body).ordenNumero).toBe(entregada.numero);
  });

  it('por enlace, un token inválido, una orden abierta o un número ajeno dan 404', async () => {
    await http()
      .get(`/publico/motos/${'x'.repeat(32)}/ordenes/${entregada.numero}/recibo`)
      .expect(404);
    await http().get(`/publico/motos/corto/ordenes/${entregada.numero}/recibo`).expect(404);
    await http().get(`/publico/motos/${TOKEN}/ordenes/${abierta.numero}/recibo`).expect(404);
    await http().get(`/publico/motos/${TOKEN}/ordenes/9999/recibo`).expect(404);
    // El enlace de un taller no abre recibos desde el subdominio de otro.
    await conTaller(app.getHttpServer(), b.slug)
      .get(`/publico/motos/${TOKEN}/ordenes/${entregada.numero}/recibo`)
      .expect(404);
  });
});
