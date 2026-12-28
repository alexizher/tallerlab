import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { conTaller, crearTallerDePrueba, tallerId } from './apoyo/taller-de-prueba.js';
import { ALMACEN } from '../src/shared/domain/index.js';
import { AlmacenEnMemoria } from './almacen-memoria.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';

describe('Inventario (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let admin: string;
  let meca: string;
  let repuestoId: string;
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
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    almacen.archivos.clear();
    await prisma.$executeRaw`TRUNCATE usuario, repuesto, proveedor, outbox, auditoria CASCADE`;
    const tokens = app.get(TokenAcceso);
    const u = await prisma.usuario.create({
      data: { email: 'a@t.example', membresias: { create: { tallerId, rol: 'ADMIN' } } },
    });
    const m = await prisma.usuario.create({
      data: { email: 'm@t.example', membresias: { create: { tallerId, rol: 'MECANICO' } } },
    });
    admin = `Bearer ${await tokens.firmar({ id: u.id, rol: 'ADMIN', tallerId })}`;
    meca = `Bearer ${await tokens.firmar({ id: m.id, rol: 'MECANICO', tallerId })}`;
    const res = await http()
      .post('/inventario/repuestos')
      .set('Authorization', admin)
      .send({ sku: '770123', nombre: 'Aceite', precioVenta: 38000, stockMinimo: 5 })
      .expect(201);
    repuestoId = res.body.id;
  });

  const http = () => conTaller(app.getHttpServer());
  const comprar = (cantidad: number, costoUnitario: number) =>
    http()
      .post(`/inventario/repuestos/${repuestoId}/entradas`)
      .set('Authorization', admin)
      .send({ cantidad, costoUnitario });
  const ajustar = (cantidad: number) =>
    http()
      .post(`/inventario/repuestos/${repuestoId}/ajustes`)
      .set('Authorization', admin)
      .send({ cantidad, motivo: 'Conteo físico' });

  it('calcula el costo promedio ponderado y deja el kardex', async () => {
    await comprar(10, 1000).expect(204);
    await comprar(10, 2000).expect(204);

    const lista = await http()
      .get('/inventario/repuestos?q=770123')
      .set('Authorization', admin)
      .expect(200);
    expect(lista.body[0]).toMatchObject({ stock: 20, costoPromedio: 1500 });
    const kardex = await http()
      .get(`/inventario/repuestos/${repuestoId}/kardex`)
      .set('Authorization', admin)
      .expect(200);
    expect(kardex.body).toHaveLength(2);
  });

  it('registra cinco entradas con costo ponderado y liquida la factura sin mover el stock', async () => {
    const proveedor = await prisma.proveedor.create({ data: { tallerId, nombre: 'Proveedor A' } });
    const piezas = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        prisma.repuesto.create({
          data: {
            tallerId,
            sku: `F-${i}`,
            nombre: `Filtro ${i}`,
            stock: 2,
            costoPromedio: 1000,
            precioVenta: 4000,
          },
        }),
      ),
    );
    const datos = {
      proveedorId: proveedor.id,
      numero: 'FAC-15',
      fecha: '2026-12-18',
      estado: 'PENDIENTE',
      venceEl: '2027-01-18',
      lineas: piezas.map((p, i) => ({
        repuestoId: p.id,
        cantidad: 2,
        costoUnitario: 2000 + i * 100,
      })),
    };
    const registrar = (cuerpo: unknown = datos) =>
      http()
        .post('/inventario/compras')
        .set('Authorization', admin)
        .field('datos', JSON.stringify(cuerpo));
    await registrar({
      ...datos,
      lineas: [...datos.lineas, { ...datos.lineas[0], repuestoId: randomUUID() }],
    }).expect(404);
    await registrar().attach('archivo', Buffer.from('archivo inválido'), 'factura.png').expect(400);
    expect(await prisma.movimientoInventario.count()).toBe(0);

    const compra = await registrar()
      .attach('archivo', Buffer.from('%PDF-1.4\n'), 'factura.pdf')
      .expect(201);
    expect(compra.body).toMatchObject({ total: 22000, tieneArchivo: true, estado: 'PENDIENTE' });
    await registrar({ ...datos, numero: ' fac-15 ' }).expect(409);
    expect(almacen.archivos.size).toBe(1);
    for (const [i, pieza] of piezas.entries()) {
      const guardada = await prisma.repuesto.findUniqueOrThrow({ where: { id: pieza.id } });
      expect([Number(guardada.stock), Number(guardada.costoPromedio)]).toEqual([4, 1500 + i * 50]);
    }
    expect(await prisma.movimientoInventario.count({ where: { proveedorId: proveedor.id } })).toBe(
      5,
    );

    const ruta = `/inventario/compras/${compra.body.id}`;
    await http().get(`${ruta}/archivo`).set('Authorization', meca).expect(403);
    await http()
      .get(`${ruta}/archivo`)
      .set('Authorization', admin)
      .expect('Content-Type', /application\/pdf/)
      .expect(200);
    const otro = await crearTallerDePrueba(prisma, 'compras-otro');
    const proveedorAjeno = await prisma.proveedor.create({
      data: { tallerId: otro.tallerId, nombre: 'Proveedor ajeno' },
    });
    await registrar({ ...datos, proveedorId: proveedorAjeno.id }).expect(404);
    await http()
      .get(`${ruta}/archivo`)
      .set(otro.cabecera)
      .set('Authorization', otro.admin.token)
      .expect(404);
    await http()
      .patch(`${ruta}/pago`)
      .set(otro.cabecera)
      .set('Authorization', otro.admin.token)
      .expect(404);
    await http()
      .patch(`${ruta}/pago`)
      .set('Authorization', admin)
      .expect(200)
      .then((res) =>
        expect(res.body).toMatchObject({ estado: 'PAGADA', pagadaEn: expect.any(String) }),
      );
    await http().patch(`${ruta}/pago`).set('Authorization', admin).expect(200);
    expect(await prisma.movimientoInventario.count()).toBe(5);
  });

  it('el stock nunca queda negativo, ni con ajustes simultáneos', async () => {
    await comprar(3, 1000).expect(204);

    await ajustar(-4).expect(409);
    const res = await Promise.all([ajustar(-2), ajustar(-2)]);

    expect(res.map((r) => r.status).sort()).toEqual([204, 409]);
    const fila = await prisma.repuesto.findUniqueOrThrow({ where: { id: repuestoId } });
    expect(Number(fila.stock)).toBe(1);
  });

  it('serializa compras concurrentes y sugiere el último proveedor solo bajo el mínimo', async () => {
    const [a, b] = await Promise.all([
      prisma.proveedor.create({ data: { tallerId, nombre: 'A' } }),
      prisma.proveedor.create({ data: { tallerId, nombre: 'B' } }),
    ]);
    const registrar = (proveedorId: string, fecha: string, costoUnitario: number) =>
      http()
        .post('/inventario/compras')
        .set('Authorization', admin)
        .field(
          'datos',
          JSON.stringify({
            proveedorId,
            fecha,
            numero: '1',
            estado: 'PAGADA',
            venceEl: null,
            lineas: [{ repuestoId, cantidad: 1, costoUnitario }],
          }),
        );
    await Promise.all([
      registrar(b.id, '2026-12-18', 3000).expect(201),
      registrar(a.id, '2026-12-17', 1000).expect(201),
    ]);
    const principal = await prisma.repuesto.findUniqueOrThrow({ where: { id: repuestoId } });
    expect([Number(principal.stock), Number(principal.costoPromedio)]).toEqual([2, 2000]);
    const [otra, alMinimo, sinProveedor] = await Promise.all(
      [0, 4, 1].map((stock, i) =>
        prisma.repuesto.create({
          data: {
            tallerId,
            sku: `M${i}`,
            nombre: `Pieza ${i}`,
            stock,
            stockMinimo: 4,
            precioVenta: 4,
          },
        }),
      ),
    );
    if (!otra || !alMinimo || !sinProveedor) throw new Error('Faltan repuestos de prueba');
    await http()
      .post(`/inventario/repuestos/${otra.id}/entradas`)
      .set('Authorization', admin)
      .send({ cantidad: 1, costoUnitario: 500, proveedorId: b.id })
      .expect(204);

    const resultado = await http()
      .get('/inventario/compras/pedido-sugerido')
      .set('Authorization', admin)
      .expect(200);
    expect(resultado.body.pedidos).toEqual([
      expect.objectContaining({
        proveedor: expect.objectContaining({ id: b.id }),
        repuestos: expect.arrayContaining([
          expect.objectContaining({ repuestoId, cantidad: 3 }),
          expect.objectContaining({ repuestoId: otra.id, cantidad: 3 }),
        ]),
      }),
    ]);
    expect(resultado.body.pedidos[0].repuestos).toHaveLength(2);
    expect(resultado.body.sinProveedor).toEqual([
      expect.objectContaining({ repuestoId: sinProveedor.id, cantidad: 3 }),
    ]);
  });

  it('el ajuste queda auditado y al cruzar el mínimo sale un evento', async () => {
    await comprar(6, 1000).expect(204);

    await ajustar(-1).expect(204);
    await ajustar(-1).expect(204);

    expect(await prisma.auditoria.count({ where: { accion: 'AJUSTE_INVENTARIO' } })).toBe(2);
    expect(await prisma.outbox.count({ where: { tipo: 'inventario.stock_bajo' } })).toBe(1);
  });

  it('rechaza SKU repetido y al mecánico en compras', async () => {
    await http()
      .post('/inventario/repuestos')
      .set('Authorization', admin)
      .send({ sku: '770123', nombre: 'Otro', precioVenta: 1, stockMinimo: 0 })
      .expect(409);
    await http()
      .post(`/inventario/repuestos/${repuestoId}/entradas`)
      .set('Authorization', meca)
      .send({ cantidad: 1, costoUnitario: 1 })
      .expect(403);
  });

  it('el admin pone la vida útil del repuesto en km o en días, y la quita', async () => {
    const creado = await http()
      .post('/inventario/repuestos')
      .set('Authorization', admin)
      .send({
        sku: 'ACE-1',
        nombre: 'Aceite',
        precioVenta: 1,
        stockMinimo: 0,
        vidaKm: 3000,
        vidaDias: 90,
      })
      .expect(201);
    expect(creado.body).toMatchObject({ vidaKm: 3000, vidaDias: 90 });

    const editado = await http()
      .patch(`/inventario/repuestos/${creado.body.id}/vida`)
      .set('Authorization', admin)
      .send({ vidaKm: 4000, vidaDias: null })
      .expect(200);
    expect(editado.body).toMatchObject({ vidaKm: 4000, vidaDias: null });

    await http()
      .patch(`/inventario/repuestos/${creado.body.id}/vida`)
      .set('Authorization', meca)
      .send({ vidaKm: 1 })
      .expect(403);
    await http()
      .patch(`/inventario/repuestos/${creado.body.id}/vida`)
      .set('Authorization', admin)
      .send({ vidaKm: -5 })
      .expect(400);
  });

  describe('carga desde archivo', () => {
    const filas = [
      { fila: 2, sku: 'FIL-001', nombre: 'Filtro', precioVenta: 18000, costo: 11000, cantidad: 12 },
      { fila: 3, sku: 'BUJ-1', nombre: 'Bujía', precioVenta: 9000 },
    ];
    const importar = (cuerpo: object, token = admin) =>
      http().post('/inventario/importar').set('Authorization', token).send(cuerpo);

    it('simular no guarda; importar crea y luego ajusta al conteo', async () => {
      const prueba = await importar({ simular: true, filas }).expect(200);
      expect(prueba.body).toEqual({ guardado: false, nuevos: 2, actualizados: 0, errores: [] });
      expect(await prisma.repuesto.count({ where: { sku: { in: ['FIL-001', 'BUJ-1'] } } })).toBe(0);

      await importar({ simular: false, filas }).expect(200);
      const filtro = await prisma.repuesto.findFirstOrThrow({ where: { sku: 'FIL-001' } });
      expect(Number(filtro.stock)).toBe(12);
      expect(Number(filtro.costoPromedio)).toBe(11000);

      const conteo = await importar({
        simular: false,
        filas: [{ ...filas[0], nombre: 'Filtro KMAX', cantidad: 9 }],
      }).expect(200);
      expect(conteo.body).toMatchObject({ guardado: true, nuevos: 0, actualizados: 1 });
      const despues = await prisma.repuesto.findFirstOrThrow({ where: { sku: 'FIL-001' } });
      expect([despues.nombre, Number(despues.stock)]).toEqual(['Filtro KMAX', 9]);
      const movimientos = await prisma.movimientoInventario.findMany({
        where: { repuestoId: despues.id },
        orderBy: { creadoEn: 'asc' },
      });
      expect(movimientos.map((m) => [m.tipo, Number(m.cantidad)])).toEqual([
        ['ENTRADA', 12],
        ['AJUSTE', -3],
      ]);
    });

    it('con un código repetido no guarda nada, y solo el admin carga', async () => {
      const repetido = await importar({
        simular: false,
        filas: [...filas, { ...filas[1], fila: 7 }],
      }).expect(200);
      expect(repetido.body.guardado).toBe(false);
      expect(repetido.body.errores).toEqual([
        { fila: 7, mensaje: 'El código BUJ-1 ya está en la fila 3' },
      ]);
      expect(await prisma.repuesto.count({ where: { sku: { in: ['FIL-001', 'BUJ-1'] } } })).toBe(0);
      await importar({ simular: true, filas }, meca).expect(403);
    });
  });
});
