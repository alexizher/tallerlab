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
import { conTaller, numeroOrden, tallerId, crearTallerDePrueba } from './apoyo/taller-de-prueba.js';
import { enlaceDePrueba } from './apoyo/enlace-de-prueba.js';

describe('Repuestos adicionales y aprobación (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let tokens: TokenAcceso;
  const almacen = new AlmacenEnMemoria();
  let foto: Buffer;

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
    foto = await sharp({ create: { width: 2400, height: 1600, channels: 3, background: '#444' } })
      .jpeg()
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '6/1 15/1 0/1' } })
      .toBuffer();
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  let ordenId: string;
  let ana: { id: string; token: string };
  let beto: { id: string; token: string };
  let meca: { id: string; token: string };
  let recepcion: { id: string; token: string };
  let admin: { id: string; token: string };
  let pastillas: string;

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
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, repuesto, outbox CASCADE`;
    ana = await usuario('CLIENTE', 'ana@correo.example');
    beto = await usuario('CLIENTE', 'beto@correo.example');
    meca = await usuario('MECANICO', 'meca@taller.example');
    recepcion = await usuario('RECEPCION', 'recepcion@taller.example');
    admin = await usuario('ADMIN', 'admin@taller.example');
    pastillas = (
      await prisma.repuesto.create({
        data: { tallerId, sku: 'PF', nombre: 'Pastillas', precioVenta: 25000, stock: 10 },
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
        kmActual: 1,
        kmActualEn: new Date(),
      },
    });
    ordenId = (
      await prisma.orden.create({
        data: {
          tallerId,
          numero: numeroOrden(),
          motoId: moto.id,
          estado: 'EN_REPARACION',
          mecanicoId: meca.id,
          kmIngreso: 1,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
          total: 80000,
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
            ],
          },
          historial: { create: { tallerId, de: null, a: 'EN_REPARACION' } },
        },
      })
    ).id;
  });

  const http = () => conTaller(app.getHttpServer());

  function proponer(datos: Record<string, unknown>, fotos = 1, token = meca.token) {
    let r = http()
      .post(`/ordenes/${ordenId}/propuestas`)
      .set('Authorization', token)
      .field(
        'datos',
        JSON.stringify({
          descripcion: 'Pastillas de freno',
          cantidad: 2,
          precioUnitario: 25000,
          motivo: 'Gastadas bajo el mínimo',
          ...datos,
        }),
      );
    for (let i = 0; i < fotos; i++)
      r = r.attach(`foto_${i}`, foto, { filename: `f${i}.jpg`, contentType: 'image/jpeg' });
    return r;
  }

  const decidir = (id: string, aprobar: boolean, token = ana.token, totalVisto = 50000) =>
    http()
      .post(`/propuestas/${id}/decision`)
      .set('Authorization', token)
      .send({ aprobar, totalVisto });

  const correccion = (id: string, token = admin.token) =>
    http().patch(`/propuestas/${id}`).set('Authorization', token);

  const retirar = (id: string, token = admin.token) =>
    http().delete(`/propuestas/${id}`).set('Authorization', token);

  const orden = () => prisma.orden.findUniqueOrThrow({ where: { id: ordenId } });

  it('la cuenta del cliente recibe las propuestas de más nueva a más antigua', async () => {
    const antigua = await proponer({ repuestoId: pastillas }).expect(201);
    await prisma.propuestaRepuesto.update({
      where: { id: antigua.body.id },
      data: { creadaEn: new Date('2026-01-01T00:00:00Z') },
    });
    const nueva = await proponer({ repuestoId: pastillas, descripcion: 'Otra pastilla' }).expect(
      201,
    );
    const lista = await http()
      .get(`/ordenes/${ordenId}/propuestas`)
      .set('Authorization', ana.token)
      .expect(200);
    expect(lista.body.map((p: { id: string }) => p.id)).toEqual([nueva.body.id, antigua.body.id]);
  });

  it('el mecánico propone con fotos y la orden espera al cliente', async () => {
    const { body } = await proponer({ repuestoId: pastillas }, 2).expect(201);

    expect((await orden()).estado).toBe('ESPERANDO_APROBACION');
    const lista = await http()
      .get(`/ordenes/${ordenId}/propuestas`)
      .set('Authorization', ana.token)
      .expect(200);
    expect(lista.body).toEqual([
      expect.objectContaining({
        id: body.id,
        estado: 'PENDIENTE',
        fotos: 2,
        precioUnitario: 25000,
      }),
    ]);
    const f = await http()
      .get(`/ordenes/${ordenId}/propuestas/${body.id}/fotos/1`)
      .set('Authorization', ana.token)
      .expect(200)
      .expect('Content-Type', 'image/webp');
    expect(f.body).toBeDefined();
    const guardada = [...almacen.archivos.values()].at(-1)!;
    expect((await sharp(guardada.bytes).metadata()).exif).toBeUndefined();
    const tipos = (await prisma.outbox.findMany()).map((e) => e.tipo);
    expect(tipos).toEqual(
      expect.arrayContaining(['ordenes.repuesto_propuesto', 'ordenes.estado_cambiado']),
    );
  });

  it('al aprobar con stock, la línea entra al total y la orden vuelve a reparación', async () => {
    const { body } = await proponer({ repuestoId: pastillas }).expect(201);

    await decidir(body.id, true).expect(204);

    const o = await orden();
    expect(o.estado).toBe('EN_REPARACION');
    expect(Number(o.total)).toBe(130000);
    const resumen = await http()
      .get(`/ordenes/${ordenId}`)
      .set('Authorization', ana.token)
      .expect(200);
    expect(resumen.body.lineas).toContainEqual({
      tipo: 'REPUESTO',
      procedencia: 'INVENTARIO',
      marca: null,
      descripcion: 'Pastillas de freno',
      cantidad: 2,
      precioUnitario: 25000,
    });
  });

  it('la mano de obra se propone sin foto, entra como mano de obra y no espera repuesto', async () => {
    const { body } = await proponer(
      {
        tipo: 'MANO_OBRA',
        repuestoId: pastillas,
        descripcion: 'Reparación de motor',
        cantidad: 1,
        precioUnitario: 250000,
      },
      0,
    ).expect(201);
    const lista = await http()
      .get(`/ordenes/${ordenId}/propuestas`)
      .set('Authorization', ana.token)
      .expect(200);
    expect(lista.body[0].tipo).toBe('MANO_OBRA');

    await decidir(body.id, true, ana.token, 250000).expect(204);

    expect((await orden()).estado).toBe('EN_REPARACION');
    const linea = await prisma.lineaOrden.findFirstOrThrow({
      where: { ordenId, descripcion: 'Reparación de motor' },
    });
    expect(linea.tipo).toBe('MANO_OBRA');
    expect(linea.repuestoId).toBeNull();
  });

  it('un ítem que no está en inventario deja la orden esperando el repuesto', async () => {
    const { body } = await proponer({ descripcion: 'Kit de arrastre Cadenex' }).expect(201);

    await decidir(body.id, true).expect(204);

    expect((await orden()).estado).toBe('ESPERANDO_REPUESTO');
  });

  describe('pieza que trae el cliente', () => {
    const DEL_CLIENTE = {
      descripcion: 'Bombillo delantero',
      procedencia: 'TRAIDO_POR_CLIENTE',
      marca: 'Luzco',
      cantidad: 1,
      precioUnitario: 0,
    };
    const recibir = (id: string, token = recepcion.token) =>
      http().post(`/propuestas/${id}/pieza-recibida`).set('Authorization', token);

    it('espera la pieza y sigue a reparación cuando recepción la recibe', async () => {
      const { body } = await proponer(DEL_CLIENTE).expect(201);
      await decidir(body.id, true, ana.token, 0).expect(204);
      expect((await orden()).estado).toBe('ESPERANDO_REPUESTO');

      await recibir(body.id).expect(204);

      expect((await orden()).estado).toBe('EN_REPARACION');
      const fila = await prisma.propuestaRepuesto.findUniqueOrThrow({ where: { id: body.id } });
      expect(fila.piezaEntregadaEn).toBeInstanceOf(Date);
      expect(fila.piezaRecibidaPor).toBe(recepcion.id);
      expect(
        await prisma.auditoria.findFirst({
          where: { accion: 'RECIBIR_PIEZA_CLIENTE', entidadId: body.id },
        }),
      ).toMatchObject({ usuarioId: recepcion.id });
      await recibir(body.id).expect(409);
    });

    it('si ya estaba en el taller al proponerla, no hay espera', async () => {
      const { body } = await proponer({ ...DEL_CLIENTE, piezaEnTaller: true }).expect(201);
      const lista = await http()
        .get(`/ordenes/${ordenId}/propuestas`)
        .set('Authorization', ana.token)
        .expect(200);
      expect(lista.body[0].piezaEntregadaEn).toEqual(expect.any(String));

      await decidir(body.id, true, ana.token, 0).expect(204);

      expect((await orden()).estado).toBe('EN_REPARACION');
      const fila = await prisma.propuestaRepuesto.findUniqueOrThrow({ where: { id: body.id } });
      expect(fila.piezaRecibidaPor).toBe(meca.id);
    });

    it('recibida antes de que el cliente confirme, la orden sigue esperando su respuesta', async () => {
      const { body } = await proponer(DEL_CLIENTE).expect(201);

      await recibir(body.id).expect(204);
      expect((await orden()).estado).toBe('ESPERANDO_APROBACION');

      await decidir(body.id, true, ana.token, 0).expect(204);
      expect((await orden()).estado).toBe('EN_REPARACION');
    });

    it('sigue esperando si falta otra pieza de la misma ronda', async () => {
      const una = await proponer(DEL_CLIENTE).expect(201);
      const otra = await proponer({ ...DEL_CLIENTE, descripcion: 'Espejo izquierdo' }).expect(201);
      await decidir(una.body.id, true, ana.token, 0).expect(204);
      await decidir(otra.body.id, true, ana.token, 0).expect(204);

      await recibir(una.body.id).expect(204);
      expect((await orden()).estado).toBe('ESPERANDO_REPUESTO');

      await recibir(otra.body.id).expect(204);
      expect((await orden()).estado).toBe('EN_REPARACION');
    });

    it('la pieza que falta se sigue esperando aunque se apruebe otra ronda', async () => {
      const delTaller = await proponer({ repuestoId: pastillas }).expect(201);
      await decidir(delTaller.body.id, true).expect(204);
      const delCliente = await proponer(DEL_CLIENTE).expect(201);
      await decidir(delCliente.body.id, true, ana.token, 0).expect(204);
      expect((await orden()).estado).toBe('ESPERANDO_REPUESTO');

      // Subir el precio de lo ya aprobado abre otra ronda de aprobación.
      await correccion(delTaller.body.id)
        .send({
          descripcion: 'Pastillas de freno',
          cantidad: 2,
          precioUnitario: 30000,
          motivo: 'Gastadas bajo el mínimo',
        })
        .expect(204);
      const { body: lista } = await http()
        .get(`/ordenes/${ordenId}/propuestas`)
        .set('Authorization', ana.token)
        .expect(200);
      const reenviada = lista.find((p: { estado: string }) => p.estado === 'PENDIENTE');
      await decidir(reenviada.id, true, ana.token, 60000).expect(204);

      expect((await orden()).estado).toBe('ESPERANDO_REPUESTO');
      await recibir(delCliente.body.id).expect(204);
      expect((await orden()).estado).toBe('EN_REPARACION');
    });

    it('confirmar y recibir a la vez dejan la orden en reparación', async () => {
      const { body } = await proponer(DEL_CLIENTE).expect(201);

      const respuestas = await Promise.all([
        decidir(body.id, true, ana.token, 0),
        recibir(body.id),
      ]);

      expect(respuestas.map((r) => r.status)).toEqual([204, 204]);
      expect((await orden()).estado).toBe('EN_REPARACION');
    });

    it('dos piezas recibidas a la vez dejan la orden en reparación', async () => {
      const una = await proponer(DEL_CLIENTE).expect(201);
      const otra = await proponer({ ...DEL_CLIENTE, descripcion: 'Espejo izquierdo' }).expect(201);
      await decidir(una.body.id, true, ana.token, 0).expect(204);
      await decidir(otra.body.id, true, ana.token, 0).expect(204);

      const respuestas = await Promise.all([recibir(una.body.id), recibir(otra.body.id)]);

      expect(respuestas.map((r) => r.status)).toEqual([204, 204]);
      expect((await orden()).estado).toBe('EN_REPARACION');
    });

    it('solo mostrador la recibe, y solo si la trae el cliente y la orden sigue abierta', async () => {
      const { body } = await proponer(DEL_CLIENTE).expect(201);
      const delTaller = await proponer({ repuestoId: pastillas }).expect(201);

      await recibir(body.id, ana.token).expect(403);
      await recibir(body.id, meca.token).expect(403);
      await recibir(delTaller.body.id).expect(400);
      await prisma.orden.update({ where: { id: ordenId }, data: { estado: 'CANCELADA' } });
      await recibir(body.id).expect(409);
    });

    it('solo una pieza del cliente puede llegar marcada como entregada', async () => {
      await proponer({ repuestoId: pastillas, piezaEnTaller: true }).expect(400);
    });
  });

  it('rechazar no cambia el total y queda registrado', async () => {
    const { body } = await proponer({ repuestoId: pastillas }).expect(201);

    await decidir(body.id, false).expect(204);

    const o = await orden();
    expect(Number(o.total)).toBe(80000);
    expect(o.estado).toBe('EN_REPARACION');
    const p = await prisma.propuestaRepuesto.findUniqueOrThrow({ where: { id: body.id } });
    expect(p).toMatchObject({ estado: 'RECHAZADA', resueltaPor: ana.id });
  });

  describe('corrección administrativa', () => {
    it('admin y mecánico asignado editan una pendiente y dejan auditoría', async () => {
      const { body } = await proponer({ repuestoId: pastillas }).expect(201);
      const cambios = {
        descripcion: 'Pastillas delanteras',
        cantidad: 1,
        precioUnitario: 35000,
        motivo: 'Las actuales están gastadas',
      };

      await correccion(body.id, recepcion.token).send(cambios).expect(403);
      await correccion(body.id).send(cambios).expect(204);

      const lista = await http()
        .get(`/ordenes/${ordenId}/propuestas`)
        .set('Authorization', ana.token)
        .expect(200);
      expect(lista.body[0]).toMatchObject(cambios);
      expect(
        await prisma.auditoria.findFirst({
          where: { accion: 'CORREGIR_PROPUESTA', entidadId: body.id },
        }),
      ).not.toBeNull();
    });

    it('la decisión del cliente falla si el admin cambió el precio que vio', async () => {
      const { body } = await proponer({ repuestoId: pastillas }).expect(201);
      const totalVisto = 2 * 25000;

      await correccion(body.id)
        .send({
          descripcion: 'Pastillas de freno',
          cantidad: 2,
          precioUnitario: 30000,
          motivo: 'Las actuales están gastadas',
        })
        .expect(204);
      await http()
        .post(`/propuestas/${body.id}/decision`)
        .set('Authorization', ana.token)
        .send({ aprobar: true, totalVisto })
        .expect(409);
      expect((await orden()).estado).toBe('ESPERANDO_APROBACION');
      expect(Number((await orden()).total)).toBe(80000);
    });

    it('retirar la última pendiente borra sus fotos y reanuda la orden', async () => {
      const { body } = await proponer({ repuestoId: pastillas }, 2).expect(201);
      const claves = [...almacen.archivos.keys()];
      expect(claves).toHaveLength(2);

      await retirar(body.id, recepcion.token).expect(403);
      await retirar(body.id).expect(204);

      expect(await prisma.propuestaRepuesto.findUnique({ where: { id: body.id } })).toBeNull();
      expect(await prisma.evidencia.count({ where: { propuestaId: body.id } })).toBe(0);
      expect(claves.every((clave) => !almacen.archivos.has(clave))).toBe(true);
      expect((await orden()).estado).toBe('EN_REPARACION');
      expect(
        await prisma.auditoria.findFirst({
          where: { accion: 'RETIRAR_PROPUESTA', entidadId: body.id },
        }),
      ).not.toBeNull();
    });

    it('retirar una pendiente no avanza la orden mientras otra espera decisión', async () => {
      const primera = (await proponer({ repuestoId: pastillas }).expect(201)).body.id;
      const segunda = (await proponer({ descripcion: 'Bombillo' }).expect(201)).body.id;

      await retirar(primera).expect(204);

      expect((await orden()).estado).toBe('ESPERANDO_APROBACION');
      expect(await prisma.propuestaRepuesto.findUnique({ where: { id: segunda } })).not.toBeNull();
    });

    it('quita la línea vinculada a la propuesta exacta aunque haya otra idéntica', async () => {
      const primera = (await proponer({ repuestoId: pastillas }).expect(201)).body;
      const segunda = (await proponer({ repuestoId: pastillas }).expect(201)).body;
      await decidir(primera.id, true).expect(204);
      await decidir(segunda.id, true).expect(204);

      const antes = await prisma.lineaOrden.findMany({ where: { ordenId, origen: 'ADICIONAL' } });
      expect(antes.map((linea) => linea.propuestaId).sort()).toEqual(
        [primera.id, segunda.id].sort(),
      );
      const estadoAntes = (await orden()).estado;
      await retirar(primera.id).expect(204);

      const despues = await prisma.lineaOrden.findMany({ where: { ordenId, origen: 'ADICIONAL' } });
      expect(despues).toHaveLength(1);
      expect(despues[0]?.propuestaId).toBe(segunda.id);
      expect(Number((await orden()).total)).toBe(130000);
      expect((await orden()).estado).toBe(estadoAntes);
      expect(
        await prisma.auditoria.findFirst({
          where: { accion: 'QUITAR_PROPUESTA_APROBADA', entidadId: primera.id },
        }),
      ).not.toBeNull();
    });

    it('no quita una aprobada si lo pagado excedería el nuevo total', async () => {
      const { body } = await proponer({ repuestoId: pastillas }).expect(201);
      await decidir(body.id, true).expect(204);
      await prisma.pago.create({
        data: {
          tallerId,
          ordenId,
          valor: 81000,
          metodo: 'EFECTIVO',
          tipo: 'ABONO_RECEPCION',
          registradoPor: recepcion.id,
        },
      });

      await retirar(body.id).expect(409);
      expect(await prisma.propuestaRepuesto.findUnique({ where: { id: body.id } })).not.toBeNull();
      expect(Number((await orden()).total)).toBe(130000);
    });

    it('no quita una aprobada de una orden cancelada aunque no tenga pagos', async () => {
      const { body } = await proponer({ repuestoId: pastillas }).expect(201);
      await decidir(body.id, true).expect(204);
      await prisma.orden.update({ where: { id: ordenId }, data: { estado: 'CANCELADA' } });

      await retirar(body.id).expect(409);

      expect(await prisma.propuestaRepuesto.findUnique({ where: { id: body.id } })).not.toBeNull();
      expect(
        await prisma.lineaOrden.findUnique({ where: { propuestaId: body.id } }),
      ).not.toBeNull();
    });
  });

  it('con dos propuestas, la orden sigue esperando hasta decidir ambas', async () => {
    const p1 = (await proponer({ repuestoId: pastillas }).expect(201)).body.id;
    const p2 = (
      await proponer({
        descripcion: 'Bombillo direccional',
        precioUnitario: 8000,
        cantidad: 1,
      }).expect(201)
    ).body.id;

    await decidir(p1, true).expect(204);
    expect((await orden()).estado).toBe('ESPERANDO_APROBACION');
    await decidir(p2, false).expect(204);

    expect((await orden()).estado).toBe('EN_REPARACION');
  });

  it('decisiones simultáneas sobre dos propuestas se aplican las dos', async () => {
    const p1 = (await proponer({ repuestoId: pastillas }).expect(201)).body.id;
    const p2 = (await proponer({ repuestoId: pastillas, cantidad: 1 }).expect(201)).body.id;

    const r = await Promise.all([decidir(p1, true), decidir(p2, true, ana.token, 25000)]);

    expect(r.map((x) => x.status)).toEqual([204, 204]);
    const o = await orden();
    expect(Number(o.total)).toBe(80000 + 50000 + 25000);
    expect(o.estado).toBe('EN_REPARACION');
  });

  it('un cliente no decide propuestas de otra orden y nadie decide dos veces', async () => {
    const { body } = await proponer({ repuestoId: pastillas }).expect(201);

    await decidir(body.id, true, beto.token).expect(403);
    await decidir(body.id, true, meca.token).expect(403);
    await decidir(body.id, true).expect(204);
    await decidir(body.id, false).expect(409);
    await decidir('00000000-0000-4000-8000-000000000000', true).expect(404);
    await http().get(`/ordenes/${ordenId}/propuestas`).set('Authorization', beto.token).expect(403);
  });

  it('recepción decide cuando el cliente aprueba por teléfono', async () => {
    const { body } = await proponer({ repuestoId: pastillas }).expect(201);

    await decidir(body.id, true, recepcion.token).expect(204);

    expect(
      (await prisma.propuestaRepuesto.findUniqueOrThrow({ where: { id: body.id } })).resueltaPor,
    ).toBe(recepcion.id);
  });

  describe('corregir repuesto propuesto', () => {
    const cambios = {
      descripcion: 'Pastillas de freno',
      cantidad: 1,
      precioUnitario: 25000,
      motivo: 'Gastadas bajo el mínimo',
    };
    const fotos = (id: string, token = meca.token) =>
      http()
        .put(`/propuestas/${id}/fotos`)
        .set('Authorization', token)
        .attach('foto_0', foto, 'nueva.jpg');

    it('reduce solo la línea exacta y conserva el crédito para el cierre sin cobro negativo', async () => {
      const primera = (await proponer({ repuestoId: pastillas }).expect(201)).body.id;
      const segunda = (await proponer({ repuestoId: pastillas }).expect(201)).body.id;
      await decidir(primera, true).expect(204);
      await decidir(segunda, true).expect(204);
      await prisma.pago.create({
        data: {
          tallerId,
          ordenId,
          propuestaId: primera,
          tipo: 'ANTICIPO_PROPUESTA',
          valor: 50000,
          metodo: 'EFECTIVO',
          registradoPor: admin.id,
        },
      });
      await prisma.pago.create({
        data: {
          tallerId,
          ordenId,
          tipo: 'ABONO_RECEPCION',
          valor: 130000,
          metodo: 'EFECTIVO',
          registradoPor: admin.id,
        },
      });
      await correccion(primera, meca.token).send(cambios).expect(204);
      expect(Number((await orden()).total)).toBe(155000);
      const lineas = await prisma.lineaOrden.findMany({
        where: { ordenId, origen: 'ADICIONAL' },
        orderBy: { cantidad: 'asc' },
      });
      expect(lineas.map((l) => [l.propuestaId, Number(l.cantidad)])).toEqual([
        [primera, 1],
        [segunda, 2],
      ]);
      await prisma.orden.update({ where: { id: ordenId }, data: { estado: 'LISTA_PARA_ENTREGA' } });
      const pagos = await http()
        .get(`/ordenes/${ordenId}/pagos`)
        .set('Authorization', admin.token)
        .expect(200);
      expect(pagos.body).toMatchObject({ saldo: 0, aFavor: 25000 });
      await http()
        .post(`/ordenes/${ordenId}/pago`)
        .set('Authorization', admin.token)
        .send({ metodo: 'EFECTIVO', version: (await orden()).version })
        .expect(201);
      expect((await orden()).estado).toBe('PAGADA');
      expect(await prisma.pago.count({ where: { ordenId, tipo: 'CIERRE' } })).toBe(0);
      const auditoria = await prisma.auditoria.findFirstOrThrow({
        where: { entidadId: ordenId, accion: 'PAGO_REGISTRADO' },
      });
      expect(auditoria.datos).toMatchObject({ valor: 0 });
    });

    it.each([{ precioUnitario: 60000 }, { descripcion: 'Otra pieza' }])(
      'reenvía aumentos y otra pieza con las fotos y avisa',
      async (cambio) => {
        const id = (await proponer({ repuestoId: pastillas }).expect(201)).body.id;
        await decidir(id, true).expect(204);
        const claves = await prisma.evidencia.findMany({
          where: { propuestaId: id },
          select: { keyR2: true },
        });
        // También debe reabrir una orden en control o lista, todavía sin cobrar.
        await prisma.orden.update({
          where: { id: ordenId },
          data: { estado: 'LISTA_PARA_ENTREGA' },
        });
        await correccion(id, meca.token)
          .send({ ...cambios, ...cambio })
          .expect(204);
        const nueva = await prisma.propuestaRepuesto.findFirstOrThrow({ where: { ordenId } });
        expect(nueva.id).not.toBe(id);
        expect(nueva.estado).toBe('PENDIENTE');
        expect((await orden()).estado).toBe('ESPERANDO_APROBACION');
        expect(Number((await orden()).total)).toBe(80000);
        expect(await prisma.lineaOrden.count({ where: { propuestaId: id } })).toBe(0);
        expect(
          await prisma.evidencia.findMany({
            where: { propuestaId: nueva.id },
            select: { keyR2: true },
          }),
        ).toEqual(claves);
        const eventos = await prisma.outbox.findMany({
          where: { tipo: 'ordenes.repuesto_propuesto' },
        });
        expect(eventos.some((e) => JSON.stringify(e.payload).includes(nueva.id))).toBe(true);
      },
    );

    it('recalcula el anticipo, avisa y bloquea edición y fotos al subir comprobante', async () => {
      const id = (await proponer({ requierePagoAnticipado: true }).expect(201)).body.id;
      await decidir(id, true).expect(204);
      await correccion(id, meca.token).send(cambios).expect(204);
      const p = await prisma.propuestaRepuesto.findUniqueOrThrow({ where: { id } });
      expect(Number(p.cantidad) * Number(p.precioUnitario)).toBe(25000);
      expect(p.estado).toBe('ESPERANDO_PAGO');
      const eventos = await prisma.outbox.findMany({
        where: { tipo: 'ordenes.repuesto_propuesto' },
      });
      expect(
        eventos.some((e) => JSON.stringify(e.payload).includes('"anticipoRecalculado":true')),
      ).toBe(true);
      await http()
        .put(`/propuestas/${id}/comprobante`)
        .set('Authorization', ana.token)
        .attach('comprobante', foto, 'pago.jpg')
        .expect(204);
      const r = await correccion(id, meca.token).send(cambios).expect(409);
      expect(r.body.message).toContain('comprobante');
      await fotos(id).expect(409);
    });

    it('una edición y la decisión simultáneas conservan línea, propuesta y total coherentes', async () => {
      const id = (await proponer({ repuestoId: pastillas }).expect(201)).body.id;
      const respuestas = await Promise.all([
        correccion(id, meca.token).send(cambios),
        decidir(id, true),
      ]);
      expect(respuestas.every((r) => r.status === 204 || r.status === 409)).toBe(true);
      expect(respuestas.some((r) => r.status === 204)).toBe(true);
      const p = await prisma.propuestaRepuesto.findUniqueOrThrow({ where: { id } });
      const linea = await prisma.lineaOrden.findUnique({ where: { propuestaId: id } });
      if (p.estado === 'APROBADA') {
        expect(linea).not.toBeNull();
        expect(Number(linea?.cantidad)).toBe(Number(p.cantidad));
        expect(Number((await orden()).total)).toBe(
          80000 + Number(p.cantidad) * Number(p.precioUnitario),
        );
      } else {
        expect(linea).toBeNull();
        expect(Number((await orden()).total)).toBe(80000);
      }
    });

    it('conserva el anticipo confirmado al bajar y al reenviar una aprobada', async () => {
      const id = (await proponer({ requierePagoAnticipado: true }).expect(201)).body.id;
      await decidir(id, true).expect(204);
      await http()
        .put(`/propuestas/${id}/comprobante`)
        .set('Authorization', ana.token)
        .attach('comprobante', foto, 'pago.jpg')
        .expect(204);
      const comprobante = await prisma.propuestaRepuesto.findUniqueOrThrow({ where: { id } });
      await http()
        .post(`/propuestas/${id}/anticipo/confirmar`)
        .set('Authorization', admin.token)
        .send({ metodo: 'BREB', comprobanteKey: comprobante.comprobanteKey })
        .expect(204);
      await correccion(id, meca.token).send(cambios).expect(204);
      const saldo = await http()
        .get(`/ordenes/${ordenId}/pagos`)
        .set('Authorization', ana.token)
        .expect(200);
      expect(saldo.body).toMatchObject({ total: 105000, pagado: 50000, saldo: 55000 });
      await correccion(id, meca.token)
        .send({ ...cambios, precioUnitario: 60000 })
        .expect(204);
      const nueva = await prisma.propuestaRepuesto.findFirstOrThrow({ where: { ordenId } });
      expect(nueva.requierePagoAnticipado).toBe(false);
      const pago = await prisma.pago.findFirstOrThrow({
        where: { ordenId, tipo: 'ANTICIPO_PROPUESTA' },
      });
      expect(pago.propuestaId).toBeNull();
      expect(Number(pago.valor)).toBe(50000);
      await decidir(nueva.id, true, ana.token, 60000).expect(204);
      const resumen = await http()
        .get(`/ordenes/${ordenId}/pagos`)
        .set('Authorization', ana.token)
        .expect(200);
      expect(resumen.body).toMatchObject({ total: 140000, pagado: 50000, saldo: 90000 });
      expect(await prisma.pago.count({ where: { ordenId } })).toBe(1);
    });

    it('reemplaza fotos con claves nuevas auditadas y versión distinta para caché', async () => {
      const id = (await proponer({}).expect(201)).body.id;
      const listar = () =>
        http().get(`/ordenes/${ordenId}/propuestas`).set('Authorization', ana.token);
      const antes = (await listar()).body[0].versionFotos;
      await http().put(`/propuestas/${id}/fotos`).set('Authorization', meca.token).expect(400);
      const anteriores = [...almacen.archivos.keys()];
      await fotos(id).expect(204);
      expect(anteriores.every((clave) => !almacen.archivos.has(clave))).toBe(true);
      const despues = (await listar()).body[0].versionFotos;
      expect(despues).not.toBe(antes);
      const auditoria = await prisma.auditoria.findFirstOrThrow({
        where: { entidadId: id, accion: 'CAMBIAR_FOTOS_PROPUESTA' },
      });
      expect(auditoria.datos).toMatchObject({ anteriores: [antes], nuevas: [despues] });
    });

    it.each(['PAGADA', 'ENTREGADA', 'CANCELADA'] as const)(
      'bloquea toda edición en %s',
      async (estado) => {
        const id = (await proponer({}).expect(201)).body.id;
        await prisma.orden.update({ where: { id: ordenId }, data: { estado } });
        await correccion(id, meca.token).send(cambios).expect(409);
        await fotos(id).expect(409);
      },
    );

    it('otro mecánico y otro taller no editan ni reemplazan fotos', async () => {
      const id = (await proponer({}).expect(201)).body.id;
      const otro = await usuario('MECANICO', 'otro-meca@correo.example');
      await correccion(id, otro.token).send(cambios).expect(403);
      await fotos(id, otro.token).expect(403);
      const taller = await crearTallerDePrueba(prisma, 'otro-correccion');
      const ajeno = conTaller(app.getHttpServer(), taller.slug);
      await ajeno
        .patch(`/propuestas/${id}`)
        .set('Authorization', taller.admin.token)
        .send(cambios)
        .expect(404);
      await ajeno
        .put(`/propuestas/${id}/fotos`)
        .set('Authorization', taller.admin.token)
        .attach('foto_0', foto, 'nueva.jpg')
        .expect(404);
      expect((await orden()).tallerId).toBe(tallerId);
    });
  });

  describe('pago anticipado', () => {
    const lineasDeRepuesto = () =>
      prisma.lineaOrden.count({ where: { ordenId, origen: 'ADICIONAL' } });
    const eventos = async (tipo: string) =>
      (await prisma.outbox.findMany()).filter((e) => e.tipo === tipo).length;

    it('crear propuesta con pago anticipado guarda la marca', async () => {
      const { body } = await proponer({
        repuestoId: pastillas,
        requierePagoAnticipado: true,
      }).expect(201);

      const p = await prisma.propuestaRepuesto.findUniqueOrThrow({ where: { id: body.id } });
      expect(p).toMatchObject({ requierePagoAnticipado: true, estado: 'PENDIENTE' });
      const lista = await http()
        .get(`/ordenes/${ordenId}/propuestas`)
        .set('Authorization', ana.token)
        .expect(200);
      expect(lista.body[0]).toMatchObject({
        requierePagoAnticipado: true,
        tieneComprobante: false,
      });
    });

    it('el dueño aprueba con pago anticipado: no entra a las líneas y la orden sigue esperando aprobación', async () => {
      const { body } = await proponer({
        repuestoId: pastillas,
        requierePagoAnticipado: true,
      }).expect(201);

      await decidir(body.id, true).expect(204);

      const p = await prisma.propuestaRepuesto.findUniqueOrThrow({ where: { id: body.id } });
      expect(p).toMatchObject({ estado: 'ESPERANDO_PAGO', resueltaPor: ana.id });
      expect(p.resueltaEn).not.toBeNull();
      const o = await orden();
      expect(o.estado).toBe('ESPERANDO_APROBACION');
      expect(Number(o.total)).toBe(80000);
      expect(await lineasDeRepuesto()).toBe(0);
      expect(await eventos('ordenes.repuesto_aprobado')).toBe(0);
      await decidir(body.id, true).expect(409);
    });

    it('recepción aprueba por teléfono con pago anticipado: también queda esperando pago', async () => {
      const { body } = await proponer({
        repuestoId: pastillas,
        requierePagoAnticipado: true,
      }).expect(201);

      await decidir(body.id, true, recepcion.token).expect(204);

      const p = await prisma.propuestaRepuesto.findUniqueOrThrow({ where: { id: body.id } });
      expect(p).toMatchObject({ estado: 'ESPERANDO_PAGO', resueltaPor: recepcion.id });
      expect((await orden()).estado).toBe('ESPERANDO_APROBACION');
      expect(await lineasDeRepuesto()).toBe(0);
    });

    it('con una propuesta esperando pago y otra aprobada, la orden no avanza', async () => {
      const conPago = (
        await proponer({ repuestoId: pastillas, requierePagoAnticipado: true }).expect(201)
      ).body.id;
      const normal = (
        await proponer({ descripcion: 'Bombillo', precioUnitario: 8000, cantidad: 1 }).expect(201)
      ).body.id;

      await decidir(conPago, true).expect(204);
      await decidir(normal, true, ana.token, 8000).expect(204);

      expect((await orden()).estado).toBe('ESPERANDO_APROBACION');
      const lineas = await prisma.lineaOrden.findMany({ where: { ordenId, origen: 'ADICIONAL' } });
      expect(lineas.map((l) => l.descripcion)).toEqual(['Bombillo']);
    });
  });

  it('exige fotos, no más de 6, y estado que permita proponer', async () => {
    await proponer({}, 0).expect(400);
    await proponer({}, 7).expect(400);
    await proponer({}, 1, recepcion.token).expect(403);
    await proponer({}, 1, ana.token).expect(403);
    await prisma.orden.update({ where: { id: ordenId }, data: { estado: 'LISTA_PARA_ENTREGA' } });
    await proponer({}).expect(409);
  });

  it('el resumen indica quién puede proponer', async () => {
    const r = (token: string) => http().get(`/ordenes/${ordenId}`).set('Authorization', token);
    expect((await r(meca.token)).body.puedeProponer).toBe(true);
    expect((await r(recepcion.token)).body.puedeProponer).toBe(false);
    expect((await r(ana.token)).body.puedeProponer).toBe(false);
  });

  describe('por el enlace de la moto, sin cuenta', () => {
    const ENLACE = 'enlaceDePruebaDeLaMotoDeAna_1234';
    const porEnlace = (ruta = '') => `/publico/motos/${ENLACE}/propuestas${ruta}`;

    beforeEach(async () => {
      await prisma.moto.update({
        where: { tallerId_placa: { tallerId, placa: 'ABC12D' } },
        data: enlaceDePrueba(ENLACE),
      });
    });

    it('muestra el repuesto propuesto con su foto y deja aprobarlo', async () => {
      const { body } = await proponer({ repuestoId: pastillas }).expect(201);

      const lista = await http().get(porEnlace()).expect(200);
      expect(lista.body).toMatchObject([
        { id: body.id, descripcion: 'Pastillas de freno', estado: 'PENDIENTE', fotos: 1 },
      ]);
      expect(lista.body[0].ordenNumero).toEqual(expect.any(Number));
      const imagen = await http()
        .get(porEnlace(`/${body.id}/fotos/0`))
        .expect(200);
      expect(imagen.headers['content-type']).toMatch(/^image\//);

      await http()
        .post(porEnlace(`/${body.id}/decision`))
        .send({ aprobar: true, totalVisto: 50000 })
        .expect(204);

      expect((await orden()).estado).toBe('EN_REPARACION');
      expect(Number((await orden()).total)).toBe(130000);
      const taller = await http()
        .get(`/ordenes/${ordenId}/propuestas`)
        .set('Authorization', recepcion.token)
        .expect(200);
      expect(taller.body[0]).toMatchObject({ estado: 'APROBADA', porEnlace: true });
    });

    it('la decisión desde la cuenta no queda marcada como del enlace', async () => {
      const { body } = await proponer({ repuestoId: pastillas }).expect(201);
      await decidir(body.id, true).expect(204);
      const fila = await prisma.propuestaRepuesto.findUniqueOrThrow({ where: { id: body.id } });
      expect(fila.resueltaPorEnlace).toBe(false);
    });

    it('no deja decidir con un enlace que no es de esa moto ni decidir dos veces', async () => {
      const { body } = await proponer({ repuestoId: pastillas }).expect(201);
      const otro = 'enlaceQueNoExisteEnLaBaseDeDato_';

      await http()
        .post(`/publico/motos/${otro}/propuestas/${body.id}/decision`)
        .send({ aprobar: true, totalVisto: 50000 })
        .expect(404);
      await http().get('/publico/motos/corto/propuestas').expect(404);
      await http()
        .post(porEnlace(`/${body.id}/decision`))
        .send({ aprobar: false })
        .expect(204);
      await http()
        .post(porEnlace(`/${body.id}/decision`))
        .send({ aprobar: true, totalVisto: 50000 })
        .expect(409);
    });

    it('no abre propuestas de motos de otro dueño', async () => {
      const clienteBeto = await prisma.cliente.findFirstOrThrow({ where: { usuarioId: beto.id } });
      const motoBeto = await prisma.moto.create({
        data: {
          tallerId,
          clienteId: clienteBeto.id,
          placa: 'XYZ98K',
          marca: 'Nativa',
          modelo: 'NB',
          anio: 2022,
          cilindraje: 160,
          kmActual: 1,
          kmActualEn: new Date(),
          ...enlaceDePrueba('enlaceDeLaMotoDeBetoParaProbar_1'),
        },
      });
      const { body } = await proponer({ repuestoId: pastillas }).expect(201);

      await http()
        .post(`/publico/motos/enlaceDeLaMotoDeBetoParaProbar_1/propuestas/${body.id}/decision`)
        .send({ aprobar: true, totalVisto: 50000 })
        .expect(404);
      expect(motoBeto.id).toBeDefined();
      expect((await orden()).estado).toBe('ESPERANDO_APROBACION');
    });
  });
});
