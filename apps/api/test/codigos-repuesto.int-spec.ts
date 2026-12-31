import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba, SLUG_PRUEBA } from './apoyo/taller-de-prueba.js';

describe('Varios códigos de barras por repuesto (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let tallerId: string;
  let admin: string;
  let mecanico: string;
  let aceite: string;
  let filtro: string;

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

  const http = () => conTaller(app.getHttpServer());
  const repuesto = async (sku: string, nombre: string) =>
    (await prisma.repuesto.create({ data: { tallerId, sku, nombre, precioVenta: 1000 } })).id;
  const agregar = (id: string, codigo: string, autorizacion = admin) =>
    http()
      .post(`/inventario/repuestos/${id}/codigos`)
      .set('Authorization', autorizacion)
      .send({ codigo });
  const buscar = (q: string) =>
    http()
      .get(`/inventario/repuestos?q=${encodeURIComponent(q)}`)
      .set('Authorization', mecanico)
      .expect(200);

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE usuario, repuesto, catalogo_partes, auditoria, outbox CASCADE`;
    const taller = await crearTallerDePrueba(prisma, SLUG_PRUEBA);
    tallerId = taller.tallerId;
    admin = taller.admin.token;
    mecanico = taller.mecanico.token;
    aceite = await repuesto('ACE-1', 'Aceite 20W50');
    filtro = await repuesto('FIL-1', 'Filtro de aire');
  });

  it('encuentra el repuesto por cualquiera de sus códigos, en la búsqueda y en la lista', async () => {
    const res = await agregar(aceite, ' 7701234567890 ').expect(201);
    expect(res.body).toMatchObject({ id: aceite, codigos: ['7701234567890'] });
    await agregar(aceite, '7709876543210').expect(201);

    for (const q of ['7701234567890', '7709876543210', 'ACE-1']) {
      expect((await buscar(q)).body).toMatchObject([
        { id: aceite, codigos: ['7701234567890', '7709876543210'] },
      ]);
    }
    const lista = await http()
      .get('/inventario/repuestos/lista?q=7709876543210&pagina=1')
      .set('Authorization', admin)
      .expect(200);
    expect(lista.body).toMatchObject({ total: 1, filas: [{ id: aceite }] });
  });

  it('un código identifica a un solo repuesto, sea SKU o código adicional', async () => {
    await agregar(aceite, '770').expect(201);

    const repetido = await agregar(filtro, '770').expect(409);
    expect(repetido.body.message).toContain('Aceite 20W50');
    await agregar(filtro, 'ACE-1').expect(409);
    await agregar(aceite, 'ACE-1').expect(409);
    await http()
      .post('/inventario/repuestos')
      .set('Authorization', admin)
      .send({ sku: '770', nombre: 'Otro', precioVenta: 1, stockMinimo: 0 })
      .expect(409);
  });

  it('dos peticiones a la vez no dejan el mismo código en dos repuestos', async () => {
    const estados = await Promise.all([agregar(aceite, '770'), agregar(filtro, '770')]);
    expect(estados.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('quita un código, aunque tenga barras y signos de una dirección', async () => {
    const codigo = 'https://marca.co/p?id=1&x=2';
    await agregar(aceite, codigo).expect(201);
    const quitar = () =>
      http()
        .delete(`/inventario/repuestos/${aceite}/codigos?codigo=${encodeURIComponent(codigo)}`)
        .set('Authorization', admin);
    const res = await quitar().expect(200);
    expect(res.body).toMatchObject({ id: aceite, codigos: [] });
    expect((await buscar(codigo)).body).toEqual([]);
    await quitar().expect(404);
  });

  it('limita los códigos por repuesto y rechaza los vacíos', async () => {
    await prisma.codigoRepuesto.createMany({
      data: Array.from({ length: 20 }, (_, i) => ({
        tallerId,
        repuestoId: aceite,
        codigo: `C-${i}`,
      })),
    });
    await agregar(aceite, 'uno-mas').expect(409);
    await agregar(filtro, '   ').expect(400);
  });

  it('solo el administrador cambia códigos, y solo los de su taller', async () => {
    await agregar(aceite, '770', mecanico).expect(403);
    const otro = await crearTallerDePrueba(prisma, 'taller-b');
    const ajeno = await prisma.repuesto.create({
      data: { tallerId: otro.tallerId, sku: 'B-1', nombre: 'Ajeno', precioVenta: 1 },
    });
    await prisma.codigoRepuesto.create({
      data: { tallerId: otro.tallerId, repuestoId: ajeno.id, codigo: '999' },
    });
    await agregar(ajeno.id, '770').expect(404);
    expect((await buscar('999')).body).toEqual([]);
    // El mismo código de fábrica sirve en dos talleres.
    await agregar(aceite, '999').expect(201);
  });

  it('la carga por archivo no crea un repuesto con el código adicional de otro', async () => {
    await agregar(aceite, '770').expect(201);
    const res = await http()
      .post('/inventario/importar')
      .set('Authorization', admin)
      .send({ simular: false, filas: [{ fila: 2, sku: '770', nombre: 'Otro', precioVenta: 1 }] })
      .expect(200);
    expect(res.body).toMatchObject({
      guardado: false,
      errores: [{ fila: 2, mensaje: 'El código 770 ya es otro código de Aceite 20W50' }],
    });
  });

  it('la carga por archivo espera su turno si otra persona está agregando un código', async () => {
    let soltar = () => undefined as void;
    const suelto = new Promise<void>((listo) => (soltar = listo));
    let avisar = () => undefined as void;
    const tomado = new Promise<void>((listo) => (avisar = listo));
    // Otra petición agrega el 770 y todavía no termina cuando llega la carga.
    const otra = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`codigos:${tallerId}`}, 0))`;
      await tx.codigoRepuesto.create({ data: { tallerId, repuestoId: aceite, codigo: '770' } });
      avisar();
      await suelto;
    });
    await tomado;
    const carga = http()
      .post('/inventario/importar')
      .set('Authorization', admin)
      .send({ simular: false, filas: [{ fila: 2, sku: '770', nombre: 'Otro', precioVenta: 1 }] })
      .then((res) => res);
    await new Promise((listo) => setTimeout(listo, 300));
    soltar();
    await otra;

    expect((await carga).body).toMatchObject({ guardado: false, errores: [{ fila: 2 }] });
    expect(await prisma.repuesto.count({ where: { tallerId, sku: '770' } })).toBe(0);
  });

  it('el catálogo de partes da el nombre de un código y cruza los adicionales', async () => {
    const pieza = (orden: number, codigo: string, descripcion: string) => ({
      orden,
      sistema: 'CULATA',
      ref: '1',
      codigo,
      codigoNormal: codigo.replace(/-/g, ''),
      descripcion,
      cantidad: 1,
    });
    const catalogo = await prisma.catalogoPartes.create({
      data: {
        marca: 'Kuntur',
        modelo: 'KTZ150',
        archivo: 'ktz.pdf',
        piezas: { createMany: { data: [pieza(0, '93306-906Y0', 'COJINETE')] } },
      },
    });
    const porCodigo = (codigo: string) =>
      http()
        .get(`/catalogos/piezas?codigo=${encodeURIComponent(codigo)}`)
        .set('Authorization', mecanico);
    expect((await porCodigo('93306 906y0').expect(200)).body).toEqual([
      { codigo: '93306-906Y0', descripcion: 'COJINETE' },
    ]);
    expect((await porCodigo('NO-ESTA').expect(200)).body).toEqual([]);
    expect((await porCodigo('---').expect(200)).body).toEqual([]);
    await porCodigo('').expect(400);

    await agregar(filtro, '93306-906Y0').expect(201);
    const sistemas = await http()
      .get(`/catalogos/${catalogo.id}/sistemas`)
      .set('Authorization', mecanico)
      .expect(200);
    expect(sistemas.body[0].piezas[0].repuesto).toMatchObject({ id: filtro });
  });
});
