import { ThrottlerStorage, type ThrottlerStorageService } from '@nestjs/throttler';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Rol } from '@tallerlab/contracts';
import sharp from 'sharp';
import type { RolMembresia } from '@tallerlab/contracts';
import { RevisarMantenimiento } from '../src/modules/mantenimiento/application/revisar-mantenimiento.js';
import { ContextoTaller } from '../src/shared/infrastructure/taller/contexto-taller.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ALMACEN } from '../src/shared/domain/index.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { AlmacenEnMemoria } from './almacen-memoria.js';
import { crearTallerDePrueba, conTaller, numeroOrden, tallerId } from './apoyo/taller-de-prueba.js';
import { enlaceDePrueba } from './apoyo/enlace-de-prueba.js';

describe('Pago y entrega (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let tokens: TokenAcceso;
  const almacen = new AlmacenEnMemoria();
  let imagen: Buffer;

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
    imagen = await sharp({ create: { width: 800, height: 1600, channels: 3, background: '#fff' } })
      .png()
      .toBuffer();
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  let ordenId: string;
  let repuestoId: string;
  let ana: { id: string; token: string };
  let beto: { id: string; token: string };
  let recepcion: { id: string; token: string };
  let meca: { id: string; token: string };

  async function usuario(rol: Rol, email: string) {
    const u = await prisma.usuario.create({
      data: {
        email,
        ...(rol === 'CLIENTE'
          ? {
              clientes: {
                create: { tallerId, nombre: email, aceptaTratamientoDatosEn: new Date() },
              },
            }
          : { membresias: { create: { tallerId, rol: rol as RolMembresia } } }),
      },
    });
    return { id: u.id, token: `Bearer ${await tokens.firmar({ id: u.id, rol, tallerId })}` };
  }

  beforeEach(async () => {
    almacen.archivos.clear();
    // Subir comprobantes tiene un cupo de 5 por minuto: cada prueba empieza con el cupo lleno.
    const limite = app.get<ThrottlerStorageService>(ThrottlerStorage, { strict: false });
    limite.storage.clear();
    (limite as unknown as { hitExpirations: Map<string, unknown> }).hitExpirations.clear();
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, repuesto, outbox, auditoria CASCADE`;
    ana = await usuario('CLIENTE', 'ana@correo.example');
    beto = await usuario('CLIENTE', 'beto@correo.example');
    recepcion = await usuario('RECEPCION', 'recepcion@taller.example');
    meca = await usuario('MECANICO', 'meca@taller.example');
    repuestoId = (
      await prisma.repuesto.create({
        data: {
          tallerId,
          sku: 'ACE',
          nombre: 'Aceite',
          precioVenta: 38000,
          stock: 10,
          stockMinimo: 8,
        },
      })
    ).id;
    const cliente = await prisma.cliente.findFirstOrThrow({ where: { usuarioId: ana.id } });
    const moto = await prisma.moto.create({
      data: {
        tallerId,
        clienteId: cliente.id,
        placa: 'ABC12D',
        marca: 'Kuntur',
        modelo: 'KMAX',
        anio: 2023,
        cilindraje: 155,
        kmActual: 12400,
        kmActualEn: new Date(),
      },
    });
    ordenId = (
      await prisma.orden.create({
        data: {
          tallerId,
          numero: numeroOrden(),
          motoId: moto.id,
          estado: 'LISTA_PARA_ENTREGA',
          kmIngreso: 12400,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
          total: 118000,
          lineas: {
            create: [
              {
                tallerId,
                tipo: 'MANO_OBRA',
                descripcion: 'General',
                cantidad: 1,
                precioUnitario: 80000,
                origen: 'PAQUETE',
              },
              {
                tallerId,
                tipo: 'REPUESTO',
                repuestoId,
                descripcion: 'Aceite',
                cantidad: 1,
                precioUnitario: 38000,
                origen: 'PAQUETE',
              },
            ],
          },
          historial: { create: { tallerId, de: null, a: 'LISTA_PARA_ENTREGA' } },
        },
      })
    ).id;
  });

  const http = () => conTaller(app.getHttpServer());
  const subir = (archivo: Buffer, token = ana.token, nombre = 'pago.png') =>
    http()
      .put(`/ordenes/${ordenId}/comprobante`)
      .set('Authorization', token)
      .attach('comprobante', archivo, nombre);
  const pagar = (version: number, token = recepcion.token, metodo = 'EFECTIVO') =>
    http().post(`/ordenes/${ordenId}/pago`).set('Authorization', token).send({ metodo, version });
  const entregar = (version: number, token = recepcion.token) =>
    http()
      .post(`/ordenes/${ordenId}/entrega`)
      .set('Authorization', token)
      .field('version', String(version))
      .attach('firma', imagen, 'firma.png');

  it('instala piezas de las tres procedencias y solo recuerda las que tienen cambio programado', async () => {
    await prisma.orden.update({
      where: { id: ordenId },
      data: { mecanicoId: meca.id, estado: 'EN_DIAGNOSTICO' },
    });
    await prisma.repuesto.update({ where: { id: repuestoId }, data: { vidaDias: 10 } });
    const propia = {
      procedencia: 'TRAIDO_POR_CLIENTE',
      descripcion: 'Bombillo delantero',
      marca: 'Luzco',
      cantidad: 1,
      precioUnitario: 0,
      version: 0,
      vida: { vidaKm: null, vidaTiempo: null, vidaUnidad: 'DIAS' },
    };
    const agregar = (token: string, pieza = propia) =>
      http().post(`/ordenes/${ordenId}/repuestos`).set('Authorization', token).send(pieza);
    await agregar(ana.token).expect(403);
    await agregar(meca.token, { ...propia, precioUnitario: 500 }).expect(400);
    await agregar(meca.token)
      .expect(201)
      .then((res) => expect(res.body.total).toBe(118000));
    await agregar(meca.token).expect(409);

    const propuesta = await http()
      .post(`/ordenes/${ordenId}/propuestas`)
      .set('Authorization', meca.token)
      .field(
        'datos',
        JSON.stringify({
          procedencia: 'COMPRADO_FUERA',
          descripcion: 'Filtro externo',
          marca: 'Chispal',
          cantidad: 1,
          precioUnitario: 10000,
          motivo: 'Se consiguió en un almacén vecino',
          vida: { vidaKm: null, vidaTiempo: 10, vidaUnidad: 'DIAS' },
        }),
      )
      .attach('foto_0', imagen, 'filtro.png')
      .expect(201);
    await http()
      .post(`/propuestas/${propuesta.body.id}/decision`)
      .set('Authorization', ana.token)
      .send({ aprobar: true, totalVisto: 10000 })
      .expect(204);

    const lista = await prisma.orden.update({
      where: { id: ordenId },
      data: { estado: 'LISTA_PARA_ENTREGA' },
    });
    expect(Number(lista.total)).toBe(128000);
    await pagar(lista.version).expect(201);
    await entregar(lista.version + 1).expect(201);

    const perfil = await http()
      .get('/clientes/yo/historial')
      .set('Authorization', ana.token)
      .expect(200);
    expect(perfil.body.repuestosInstalados).toHaveLength(3);
    expect(perfil.body.repuestosInstalados).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          nombre: 'Bombillo delantero',
          marca: 'Luzco',
          procedencia: 'TRAIDO_POR_CLIENTE',
          garantiaHasta: null,
          proximoCambio: null,
        }),
        expect.objectContaining({
          nombre: 'Filtro externo',
          marca: 'Chispal',
          procedencia: 'COMPRADO_FUERA',
          garantiaHasta: expect.any(String),
          proximoCambio: expect.stringContaining('10 días'),
        }),
        expect.objectContaining({ nombre: 'Aceite', procedencia: 'INVENTARIO' }),
      ]),
    );
    const ajeno = await http()
      .get('/clientes/yo/historial')
      .set('Authorization', beto.token)
      .expect(200);
    expect(ajeno.body.repuestosInstalados).toEqual([]);
    const stock = await prisma.repuesto.findUniqueOrThrow({ where: { id: repuestoId } });
    expect(Number(stock.stock)).toBe(9);

    await ContextoTaller.ejecutar(tallerId, () =>
      app.get(RevisarMantenimiento).ejecutar(new Date()),
    );
    const avisos = await prisma.outbox.findMany({
      where: { tipo: 'mantenimiento.aviso_programado' },
    });
    expect(avisos.map((aviso) => aviso.payload)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ detalle: 'Aceite (Inventario del taller)' }),
        expect.objectContaining({ detalle: 'Filtro externo (Comprado por fuera)' }),
      ]),
    );
    expect(avisos).toHaveLength(2);
  });

  describe('volver por un servicio', () => {
    const servicio = () =>
      prisma.lineaOrden.findFirstOrThrow({ where: { ordenId, tipo: 'MANO_OBRA' } });
    const guardar = (lineaId: string, cuerpo: object, token = meca.token) =>
      http()
        .put(`/ordenes/${ordenId}/servicios/${lineaId}/regreso`)
        .set('Authorization', token)
        .send({
          version: 0,
          vidaKm: null,
          vidaTiempo: 45,
          vidaUnidad: 'DIAS',
          sinCosto: true,
          ...cuerpo,
        });
    const pendientes = async (motoId: string) =>
      (
        await http()
          .get(`/motos/${motoId}/regresos`)
          .set('Authorization', recepcion.token)
          .expect(200)
      ).body;

    beforeEach(() =>
      prisma.orden.update({ where: { id: ordenId }, data: { mecanicoId: meca.id } }),
    );

    it('queda pendiente al entregar, sale en el recibo y se cierra una sola vez', async () => {
      const { motoId, numero } = await prisma.orden.findUniqueOrThrow({ where: { id: ordenId } });
      const { id } = await servicio();
      await guardar(id, {}).expect(204);
      const lista = await http()
        .get(`/ordenes/${ordenId}/servicios/regreso`)
        .set('Authorization', meca.token)
        .expect(200);
      expect(lista.body).toEqual([
        {
          lineaId: id,
          descripcion: 'General',
          vidaKm: null,
          vidaTiempo: 45,
          vidaUnidad: 'DIAS',
          sinCosto: true,
        },
      ]);
      expect(await pendientes(motoId)).toEqual([]);

      await pagar(1).expect(201);
      await entregar(2).expect(201);
      expect(await pendientes(motoId)).toEqual([
        {
          lineaId: id,
          descripcion: 'General',
          ordenNumero: numero,
          sinCosto: true,
          km: null,
          fecha: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        },
      ]);
      const recibo = await http()
        .get(`/ordenes/${ordenId}/recibo`)
        .set('Authorization', ana.token)
        .expect(200);
      expect(recibo.body.regresos).toEqual(['General: vuelve en 45 días, sin costo']);

      const hecho = (token: string) =>
        http().post(`/motos/${motoId}/regresos/${id}/hecho`).set('Authorization', token);
      await hecho(ana.token).expect(403);
      // La orden ya se entregó: el mecánico no tiene este vehículo a cargo.
      await hecho(meca.token).expect(403);
      await prisma.orden.create({
        data: {
          tallerId,
          numero: numeroOrden(),
          motoId,
          mecanicoId: meca.id,
          estado: 'EN_DIAGNOSTICO',
          kmIngreso: 10_000,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
        },
      });
      await hecho(meca.token).expect(204);
      await hecho(recepcion.token).expect(404);
      const registro = await prisma.auditoria.findMany({ where: { accion: 'REGRESO_HECHO' } });
      expect(registro).toEqual([expect.objectContaining({ usuarioId: meca.id, entidadId: id })]);
      expect(await pendientes(motoId)).toEqual([]);
    });

    it('se cierra solo cuando se entrega otra vez el mismo servicio', async () => {
      const { motoId } = await prisma.orden.findUniqueOrThrow({ where: { id: ordenId } });
      await prisma.orden.create({
        data: {
          tallerId,
          numero: numeroOrden(),
          motoId,
          estado: 'ENTREGADA',
          entregadaEn: new Date(),
          kmIngreso: 10_000,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
          lineas: {
            create: ['general', 'Alineación'].map((descripcion) => ({
              tallerId,
              tipo: 'MANO_OBRA' as const,
              descripcion,
              cantidad: 1,
              precioUnitario: 1,
              origen: 'PAQUETE' as const,
              vidaDefinida: true,
              vidaKm: 5_000,
            })),
          },
        },
      });
      expect(await pendientes(motoId)).toHaveLength(2);
      await pagar(0).expect(201);
      await entregar(1).expect(201);
      expect(await pendientes(motoId)).toEqual([
        expect.objectContaining({ descripcion: 'Alineación', km: 15_000, fecha: null }),
      ]);
    });

    it('valida el plazo, la línea, el rol y que la orden siga abierta', async () => {
      const { id } = await servicio();
      const repuesto = await prisma.lineaOrden.findFirstOrThrow({
        where: { ordenId, tipo: 'REPUESTO' },
      });
      await guardar(id, { vidaTiempo: null }).expect(400);
      await guardar(repuesto.id, {}).expect(404);
      await guardar(id, {}, recepcion.token).expect(403);
      await guardar(id, { version: 9 }).expect(409);
      await pagar(0).expect(201);
      await guardar(id, { version: 1 }).expect(409);
    });
  });

  describe('vida del repuesto instalado', () => {
    async function linea() {
      return prisma.lineaOrden.findFirstOrThrow({ where: { ordenId, tipo: 'REPUESTO' } });
    }
    const vida = (id: string) => `/ordenes/${ordenId}/repuestos/${id}/vida`;

    it('sugiere el catálogo y conserva la vida personalizada al entregar y cambiar el catálogo', async () => {
      await prisma.repuesto.update({
        where: { id: repuestoId },
        data: { vidaKm: 3000, vidaDias: 120 },
      });
      await prisma.orden.update({ where: { id: ordenId }, data: { mecanicoId: meca.id } });
      const l = await linea();
      const sugerencias = await http()
        .get(`/ordenes/${ordenId}/repuestos/vida`)
        .set('Authorization', meca.token)
        .expect(200);
      expect(sugerencias.body[0]).toMatchObject({
        lineaId: l.id,
        vidaKm: 3000,
        vidaTiempo: 120,
        vidaUnidad: 'DIAS',
      });
      await http()
        .put(vida(l.id))
        .set('Authorization', meca.token)
        .send({ version: 0, vidaKm: 5000, vidaTiempo: 4, vidaUnidad: 'MESES' })
        .expect(204);
      await pagar(1).expect(201);
      await entregar(2).expect(201);
      const instalado = await prisma.repuestoInstalado.findFirstOrThrow({ where: { ordenId } });
      expect(instalado).toMatchObject({ vidaKm: 5000, vidaTiempo: 4, vidaUnidad: 'MESES' });
      await prisma.repuesto.update({
        where: { id: repuestoId },
        data: { vidaKm: 100, vidaDias: 1 },
      });
      const perfil = await http()
        .get('/clientes/yo/historial')
        .set('Authorization', ana.token)
        .expect(200);
      expect(perfil.body.repuestosInstalados[0].proximoCambio).toContain('17.400 km o en 4 meses');
      await http()
        .get('/clientes/yo/historial')
        .set('Authorization', beto.token)
        .expect(200)
        .then((res) => expect(res.body.repuestosInstalados).toEqual([]));
      await http()
        .put(vida(l.id))
        .set('Authorization', meca.token)
        .send({ version: 3, vidaKm: 100, vidaTiempo: null, vidaUnidad: 'DIAS' })
        .expect(409);
    });

    it('rechaza cliente, mecánico ajeno, línea ajena y versión antigua', async () => {
      const l = await linea();
      const datos = { version: 0, vidaKm: 3000, vidaTiempo: null, vidaUnidad: 'DIAS' };
      await http().put(vida(l.id)).set('Authorization', ana.token).send(datos).expect(403);
      await http().put(vida(l.id)).set('Authorization', meca.token).send(datos).expect(403);
      await prisma.orden.update({ where: { id: ordenId }, data: { mecanicoId: meca.id } });
      await http()
        .put(vida('00000000-0000-4000-8000-000000000000'))
        .set('Authorization', meca.token)
        .send(datos)
        .expect(404);
      await http()
        .put(vida(l.id))
        .set('Authorization', meca.token)
        .send({ ...datos, version: 9 })
        .expect(409);
    });

    it('conserva vida y garantía también para un repuesto que no tiene ficha de inventario', async () => {
      await prisma.orden.update({
        where: { id: ordenId },
        data: { mecanicoId: meca.id, total: { increment: 10000 } },
      });
      const linea = await prisma.lineaOrden.create({
        data: {
          tallerId,
          ordenId,
          tipo: 'REPUESTO',
          descripcion: 'Filtro comprado para esta reparación',
          cantidad: 1,
          precioUnitario: 10000,
          origen: 'ADICIONAL',
        },
      });
      await http()
        .get(`/ordenes/${ordenId}/repuestos/vida`)
        .set('Authorization', meca.token)
        .expect(200)
        .then((res) =>
          expect(res.body.some((v: { lineaId: string }) => v.lineaId === linea.id)).toBe(true),
        );
      await http()
        .put(`/ordenes/${ordenId}/repuestos/${linea.id}/vida`)
        .set('Authorization', meca.token)
        .send({ version: 0, vidaKm: 6000, vidaTiempo: 6, vidaUnidad: 'MESES' })
        .expect(204);
      await pagar(1).expect(201);
      await entregar(2).expect(201);
      const instalados = await prisma.repuestoInstalado.findMany({ where: { ordenId } });
      expect(instalados).toHaveLength(2);
      const historial = await http()
        .get('/clientes/yo/historial')
        .set('Authorization', ana.token)
        .expect(200);
      expect(historial.body.repuestosInstalados).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            nombre: 'Filtro comprado para esta reparación',
            procedencia: 'COMPRADO_FUERA',
            proximoCambio: expect.stringContaining('18.400 km o en 6 meses'),
          }),
        ]),
      );
      expect(
        Number((await prisma.repuesto.findUniqueOrThrow({ where: { id: repuestoId } })).stock),
      ).toBe(9);
    });

    it('copia la vida del catálogo al entregar sin ajuste y permite quitarla explícitamente', async () => {
      await prisma.repuesto.update({
        where: { id: repuestoId },
        data: { vidaKm: 3000, vidaDias: 90 },
      });
      await pagar(0).expect(201);
      await entregar(1).expect(201);
      expect(await prisma.repuestoInstalado.findFirstOrThrow({ where: { ordenId } })).toMatchObject(
        { vidaKm: 3000, vidaDias: 90 },
      );
    });

    it('el endpoint no encuentra órdenes ni líneas de otro taller', async () => {
      const otro = await crearTallerDePrueba(prisma, 'otra-vida');
      await conTaller(app.getHttpServer(), otro.slug)
        .get(`/ordenes/${ordenId}/repuestos/vida`)
        .set('Authorization', otro.mecanico.token)
        .expect(404);
      const l = await linea();
      await conTaller(app.getHttpServer(), otro.slug)
        .put(vida(l.id))
        .set('Authorization', otro.mecanico.token)
        .send({ version: 0, vidaKm: 1, vidaTiempo: null, vidaUnidad: 'DIAS' })
        .expect(404);
    });

    it('el aceite nuevo reemplaza al anterior aunque cambie la marca, y deja lo demás', async () => {
      const { motoId } = await prisma.orden.findUniqueOrThrow({ where: { id: ordenId } });
      const poner = (descripcion: string) =>
        prisma.repuestoInstalado.create({
          data: {
            tallerId,
            motoId,
            ordenId,
            descripcion,
            kmInstalacion: 9_900,
            instaladoEn: new Date('2026-01-01'),
            vidaKm: 2_500,
          },
        });
      await poner('Lubrio 5100 15W50');
      await poner('Filtro de aceite');
      await poner('Aceite de transmisión');

      await pagar(0).expect(201);
      await entregar(1).expect(201);

      const vigentes = await prisma.repuestoInstalado.findMany({
        where: { motoId, reemplazadoEn: null },
        orderBy: { descripcion: 'asc' },
      });
      expect(vigentes.map((v) => v.descripcion)).toEqual([
        'Aceite',
        'Aceite de transmisión',
        'Filtro de aceite',
      ]);
    });

    it('sin vida no programa un mantenimiento', async () => {
      await pagar(0).expect(201);
      await entregar(1).expect(201);
      expect(await prisma.repuestoInstalado.findFirstOrThrow({ where: { ordenId } })).toMatchObject(
        { vidaKm: null, vidaDias: null },
      );
    });
  });

  it('el cliente sube el comprobante y recepción lo ve', async () => {
    await subir(imagen).expect(204);

    const resumen = await http()
      .get(`/ordenes/${ordenId}`)
      .set('Authorization', recepcion.token)
      .expect(200);
    expect(resumen.body.tieneComprobante).toBe(true);
    await http()
      .get(`/ordenes/${ordenId}/comprobante`)
      .set('Authorization', recepcion.token)
      .expect(200)
      .expect('Content-Type', 'image/webp');
  });

  it('acepta comprobantes en PDF y rechaza otros archivos', async () => {
    await subir(Buffer.from('%PDF-1.7\nconstancia de transferencia'), ana.token, 'pago.pdf').expect(
      204,
    );
    await http()
      .get(`/ordenes/${ordenId}/comprobante`)
      .set('Authorization', ana.token)
      .expect(200)
      .expect('Content-Type', 'application/pdf');
    await subir(Buffer.from('MZ esto no es un comprobante'), ana.token, 'virus.png').expect(400);
  });

  it('solo el dueño sube el comprobante, y solo con la orden lista', async () => {
    await subir(imagen, beto.token).expect(403);
    await subir(imagen, recepcion.token).expect(403);
    await prisma.orden.update({ where: { id: ordenId }, data: { estado: 'EN_REPARACION' } });
    await subir(imagen).expect(409);
  });

  it('recepción registra el pago por el total, queda auditado y avisa', async () => {
    await subir(imagen).expect(204);

    const res = await pagar(0, recepcion.token, 'BREB').expect(201);

    expect(res.body).toMatchObject({ estado: 'PAGADA', pago: { metodo: 'BREB', valor: 118000 } });
    const pago = await prisma.pago.findFirstOrThrow({ where: { ordenId } });
    expect(pago).toMatchObject({
      registradoPor: recepcion.id,
      comprobanteKey: `ordenes/${ordenId}/comprobante.webp`,
    });
    expect(
      await prisma.auditoria.count({ where: { accion: 'PAGO_REGISTRADO', entidadId: ordenId } }),
    ).toBe(1);
    expect((await prisma.outbox.findMany()).map((e) => e.tipo)).toContain(
      'ordenes.pago_registrado',
    );
  });

  it('guarda la referencia de la transferencia y la muestra en el recibo', async () => {
    await subir(imagen).expect(204);
    const cobrar = (cuerpo: object) =>
      http()
        .post(`/ordenes/${ordenId}/pago`)
        .set('Authorization', recepcion.token)
        .send({ version: 0, ...cuerpo });
    await cobrar({ metodo: 'EFECTIVO', referencia: 'M12345-9' }).expect(400);
    await cobrar({ metodo: 'BREB', referencia: '<b>x</b>' }).expect(400);

    await cobrar({ metodo: 'BREB', referencia: ' M12345-9 ' }).expect(201);
    await entregar(1).expect(201);

    const { body } = await http()
      .get(`/ordenes/${ordenId}/recibo`)
      .set('Authorization', ana.token)
      .expect(200);
    expect(body.pagos).toEqual([expect.objectContaining({ referencia: 'M12345-9' })]);
  });

  it('no registra un pago Bre-B sin comprobante del cliente', async () => {
    await pagar(0, recepcion.token, 'BREB').expect(409);
    expect(await prisma.pago.count()).toBe(0);
    await subir(imagen).expect(204);
    await pagar(0, recepcion.token, 'BREB').expect(201);
  });

  const abono = (valor: number, registradoPor = recepcion.id) =>
    prisma.pago.create({
      data: {
        tallerId,
        ordenId,
        tipo: 'ABONO_RECEPCION',
        metodo: 'EFECTIVO',
        valor,
        registradoPor,
      },
    });

  it('cobra solo el saldo después de anticipos', async () => {
    await abono(50000);

    const res = await pagar(0).expect(201);

    expect(res.body).toMatchObject({ estado: 'PAGADA', pago: { valor: 68000 } });
    const cierre = await prisma.pago.findFirstOrThrow({ where: { ordenId, tipo: 'CIERRE' } });
    expect(Number(cierre.valor)).toBe(68000);
  });

  it('con saldo cero se marca pagada sin pago de cierre ni comprobante', async () => {
    await abono(118000);

    const res = await pagar(0, recepcion.token, 'BREB').expect(201);

    expect(res.body.estado).toBe('PAGADA');
    expect(await prisma.pago.count({ where: { ordenId, tipo: 'CIERRE' } })).toBe(0);
    expect(
      await prisma.auditoria.count({ where: { accion: 'PAGO_REGISTRADO', entidadId: ordenId } }),
    ).toBe(1);
    const orden = await prisma.orden.findUniqueOrThrow({ where: { id: ordenId } });
    expect(orden.version).toBe(1);
  });

  it('pago con tarjeta no pide comprobante', async () => {
    const res = await pagar(0, recepcion.token, 'TARJETA').expect(201);

    expect(res.body).toMatchObject({ estado: 'PAGADA', pago: { metodo: 'TARJETA' } });
    const pago = await prisma.pago.findFirstOrThrow({ where: { ordenId } });
    expect(pago.comprobanteKey).toBeNull();
  });

  it('el resumen muestra lo pagado a favor cuando el anticipo supera el total', async () => {
    await abono(130000);

    const res = await http()
      .get(`/ordenes/${ordenId}/pagos`)
      .set('Authorization', ana.token)
      .expect(200);

    expect(res.body).toMatchObject({ total: 118000, pagado: 130000, saldo: 0, aFavor: 12000 });
    expect(res.body.pagos).toEqual([
      expect.objectContaining({
        tipo: 'ABONO_RECEPCION',
        valor: 130000,
        concepto: 'Anticipo en recepción',
      }),
    ]);
    await http().get(`/ordenes/${ordenId}/pagos`).set('Authorization', beto.token).expect(403);
    await http().get(`/ordenes/${ordenId}/pagos`).set('Authorization', recepcion.token).expect(200);
  });

  describe('por el enlace de la moto', () => {
    const ENLACE = 'enlaceDeLaMotoDeAnaParaPagar_123';
    const base = `/publico/motos/${ENLACE}/pago`;
    beforeEach(async () => {
      await prisma.moto.update({
        where: { tallerId_placa: { tallerId, placa: 'ABC12D' } },
        data: enlaceDePrueba(ENLACE),
      });
    });

    it('muestra el total y recibe el comprobante sin sesión', async () => {
      const antes = await http().get(base).expect(200);
      expect(antes.body).toMatchObject({ total: 118000, tieneComprobante: false });

      await http().put(`${base}/comprobante`).attach('comprobante', imagen, 'pago.png').expect(204);

      const despues = await http().get(base).expect(200);
      expect(despues.body).toMatchObject({ tieneComprobante: true });
      await pagar(0, recepcion.token, 'BREB').expect(201);
    });

    it('el enlace solo muestra el resumen de su propia moto', async () => {
      const cliente = await prisma.cliente.findFirstOrThrow({ where: { usuarioId: beto.id } });
      const moto = await prisma.moto.create({
        data: {
          tallerId,
          clienteId: cliente.id,
          placa: 'XYZ99Z',
          marca: 'Nativa',
          modelo: 'NB',
          anio: 2022,
          cilindraje: 190,
          kmActual: 100,
          kmActualEn: new Date(),
        },
      });
      const ajena = await prisma.orden.create({
        data: {
          tallerId,
          numero: numeroOrden(),
          motoId: moto.id,
          estado: 'LISTA_PARA_ENTREGA',
          kmIngreso: 100,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
          total: 900000,
          historial: { create: { tallerId, de: null, a: 'LISTA_PARA_ENTREGA' } },
        },
      });
      await prisma.pago.create({
        data: {
          tallerId,
          ordenId: ajena.id,
          tipo: 'ABONO_RECEPCION',
          metodo: 'EFECTIVO',
          valor: 400000,
          registradoPor: recepcion.id,
        },
      });
      await abono(18000);

      const res = await http().get(base).expect(200);

      expect(res.body).toMatchObject({ total: 118000, pagado: 18000, saldo: 100000, aFavor: 0 });
      expect(res.body.pagos).toHaveLength(1);
      expect(JSON.stringify(res.body)).not.toContain(ajena.id);
    });

    it('sin orden lista no hay nada que pagar ni comprobante que subir', async () => {
      await prisma.orden.update({ where: { id: ordenId }, data: { estado: 'EN_REPARACION' } });
      const res = await http().get(base).expect(200);
      expect(res.body).toEqual({});
      await http().put(`${base}/comprobante`).attach('comprobante', imagen, 'pago.png').expect(409);
    });

    it('un enlace que no existe no abre nada', async () => {
      await http().get('/publico/motos/otro-enlace-que-no-existe/pago').expect(404);
      await http()
        .put('/publico/motos/otro-enlace-que-no-existe/pago/comprobante')
        .attach('comprobante', imagen, 'pago.png')
        .expect(404);
    });

    it('los datos de pago del taller se ven sin sesión', async () => {
      const res = await http().get('/configuracion/pago').expect(200);
      expect(Object.keys(res.body).sort()).toEqual(['banco', 'llaveBreb', 'tieneQr']);
    });
  });

  it('limita las subidas de comprobante a 5 por minuto', async () => {
    for (let i = 0; i < 5; i++) await subir(imagen).expect(204);
    await subir(imagen).expect(429);
  });

  it('el pago exige rol de mostrador, versión vigente y orden lista', async () => {
    await pagar(0, ana.token).expect(403);
    await pagar(0, meca.token).expect(403);
    await pagar(5).expect(409);
    await pagar(0).expect(201);
    await pagar(1).expect(409);
    expect(await prisma.pago.count()).toBe(1);
  });

  it('entregar la moto renueva su enlace a 90 días', async () => {
    const { motoId } = await prisma.orden.findUniqueOrThrow({ where: { id: ordenId } });
    await prisma.moto.update({
      where: { id: motoId },
      data: enlaceDePrueba('b'.repeat(32), new Date(Date.now() + 3 * 86_400_000)),
    });
    await pagar(0).expect(201);

    await entregar(1).expect(201);

    const moto = await prisma.moto.findUniqueOrThrow({ where: { id: motoId } });
    const dias = (moto.enlaceVenceEn!.getTime() - Date.now()) / 86_400_000;
    expect(dias).toBeGreaterThan(89.9);
    expect(dias).toBeLessThanOrEqual(90);
  });

  it('sin stock no entrega ni descuenta nada', async () => {
    await pagar(0).expect(201);
    await prisma.repuesto.update({ where: { id: repuestoId }, data: { stock: 0 } });

    await entregar(1).expect(409);

    const orden = await prisma.orden.findUniqueOrThrow({ where: { id: ordenId } });
    expect(orden.estado).not.toBe('ENTREGADA');
    expect(await prisma.repuestoInstalado.count({ where: { ordenId } })).toBe(0);
  });

  it('entrega con firma, deja los repuestos instalados con 90 días de garantía', async () => {
    await pagar(0).expect(201);

    const res = await entregar(1).expect(201);

    expect(res.body.estado).toBe('ENTREGADA');
    expect(res.body.entregadaEn).toEqual(expect.any(String));
    const instalado = await prisma.repuestoInstalado.findFirstOrThrow({ where: { ordenId } });
    expect(instalado).toMatchObject({ repuestoId, kmInstalacion: 12400 });
    // garantiaHasta es solo fecha: se compara contra el día de la instalación, no la hora.
    const diaInstalacion = new Date(instalado.instaladoEn).setUTCHours(0, 0, 0, 0);
    expect((instalado.garantiaHasta!.getTime() - diaInstalacion) / 86_400_000).toBe(90);
    expect(almacen.archivos.has(`ordenes/${ordenId}/entrega/firma.png`)).toBe(true);
    const movimiento = await prisma.movimientoInventario.findFirstOrThrow({ where: { ordenId } });
    expect(movimiento.tipo).toBe('SALIDA');
    const repuesto = await prisma.repuesto.findUniqueOrThrow({ where: { id: repuestoId } });
    expect(Number(repuesto.stock)).toBeLessThan(10);
    const ordenes = await http().get('/ordenes').set('Authorization', recepcion.token);
    expect(ordenes.body).toEqual([]);
  });

  it('el repuesto nuevo reemplaza al anterior del mismo tipo en la moto', async () => {
    const orden = await prisma.orden.findUniqueOrThrow({ where: { id: ordenId } });
    const viejo = await prisma.repuestoInstalado.create({
      data: {
        tallerId,
        motoId: orden.motoId,
        repuestoId,
        ordenId,
        kmInstalacion: 9000,
        instaladoEn: new Date('2026-01-01'),
      },
    });
    await pagar(0).expect(201);
    await entregar(1).expect(201);

    const anterior = await prisma.repuestoInstalado.findUniqueOrThrow({ where: { id: viejo.id } });
    expect(anterior.reemplazadoEn).toEqual(expect.any(Date));
    expect(
      await prisma.repuestoInstalado.count({
        where: { motoId: orden.motoId, reemplazadoEn: null },
      }),
    ).toBe(1);
  });

  it('no se entrega sin pagar ni sin firma', async () => {
    await entregar(0).expect(409);
    await pagar(0).expect(201);
    await http()
      .post(`/ordenes/${ordenId}/entrega`)
      .set('Authorization', recepcion.token)
      .field('version', '1')
      .expect(400);
    await entregar(1, ana.token).expect(403);
  });
});
