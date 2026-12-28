import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import { ConfigModule } from '../src/shared/infrastructure/config/config.module.js';
import { PrismaModule } from '../src/shared/infrastructure/prisma/prisma.module.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { siguienteNumeroOrden } from '../src/modules/ordenes/infrastructure/numero-orden.js';

const MIGRACIONES = join(__dirname, '..', 'prisma', 'migrations');
const MIGRACION_MULTI_TALLER = /_multi_taller$/;

/** Tablas de negocio: todas llevan taller_id tras la migración. */
const TABLAS_DE_NEGOCIO = [
  'cliente',
  'moto',
  'bahia',
  'paquete_servicio',
  'paquete_repuesto',
  'reserva',
  'orden',
  'encuesta_orden',
  'checklist_ingreso',
  'linea_orden',
  'propuesta_repuesto',
  'evidencia',
  'historial_estado_orden',
  'pago',
  'repuesto',
  'movimiento_inventario',
  'proveedor',
  'repuesto_instalado',
  'configuracion_taller',
  'dia_cerrado',
  'aviso_mantenimiento',
  'falla_conocida',
  'kit_arrastre_taller',
  'outbox',
  'notificacion',
];

function migracionesOrdenadas(): string[] {
  return readdirSync(MIGRACIONES, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

const sqlDe = (carpeta: string) =>
  readFileSync(join(MIGRACIONES, carpeta, 'migration.sql'), 'utf8');

/** Datos de un solo taller, escritos con el esquema anterior a la migración. */
async function sembrarTallerUnico(db: Client) {
  const ids = {
    soporte: randomUUID(),
    admin: randomUUID(),
    recepcion: randomUUID(),
    mecanico: randomUUID(),
    usuarioCliente: randomUUID(),
    cliente: randomUUID(),
    moto: randomUUID(),
    bahia: randomUUID(),
    paquete: randomUUID(),
    repuesto: randomUUID(),
    proveedor: randomUUID(),
    reserva: randomUUID(),
    orden: randomUUID(),
    propuesta: randomUUID(),
  };
  await db.query(
    `INSERT INTO usuario (id, email, nombre, rol, oculto) VALUES
      ($1, 'soporte@x.example', 'Soporte', 'ADMIN', true),
      ($2, 'admin@x.example', 'Admin', 'ADMIN', false),
      ($3, 'recepcion@x.example', 'Recepción', 'RECEPCION', false),
      ($4, 'mecanico@x.example', 'Mecánico', 'MECANICO', false),
      ($5, 'cliente@x.example', NULL, 'CLIENTE', false)`,
    [ids.soporte, ids.admin, ids.recepcion, ids.mecanico, ids.usuarioCliente],
  );
  await db.query(
    `INSERT INTO cliente (id, usuario_id, nombre, telefono_busqueda, acepta_tratamiento_datos_en)
     VALUES ($1, $2, 'Ana', 'hmac-1', now())`,
    [ids.cliente, ids.usuarioCliente],
  );
  await db.query(
    `INSERT INTO moto (id, cliente_id, placa, marca, modelo, cilindraje, km_actual, km_actual_en)
     VALUES ($1, $2, 'ABC12D', 'mxt', 'qtr', 125, 1000, now())`,
    [ids.moto, ids.cliente],
  );
  await db.query(`INSERT INTO bahia (id, nombre) VALUES ($1, 'Bahía 1')`, [ids.bahia]);
  await db.query(
    `INSERT INTO paquete_servicio (id, nombre, precio_mano_obra, minutos_estimados)
     VALUES ($1, 'Aceite', 30000, 60)`,
    [ids.paquete],
  );
  await db.query(
    `INSERT INTO repuesto (id, sku, nombre, precio_venta) VALUES ($1, 'ACE-1', 'Aceite', 25000)`,
    [ids.repuesto],
  );
  await db.query(
    `INSERT INTO paquete_repuesto (paquete_id, repuesto_id, cantidad) VALUES ($1, $2, 1)`,
    [ids.paquete, ids.repuesto],
  );
  await db.query(`INSERT INTO proveedor (id, nombre, nit) VALUES ($1, 'Repuestos SA', '900')`, [
    ids.proveedor,
  ]);
  await db.query(
    `INSERT INTO reserva (id, moto_id, paquete_id, bahia_id, inicio, fin)
     VALUES ($1, $2, $3, $4, now(), now() + interval '1 hour')`,
    [ids.reserva, ids.moto, ids.paquete, ids.bahia],
  );
  await db.query(
    `INSERT INTO orden (id, reserva_id, moto_id, mecanico_id, estado, km_ingreso, gasolina_ingreso,
       firma_ingreso_key, actualizada_en)
     VALUES ($1, $2, $3, $4, 'RECIBIDA', 1000, 50, 'firma', now())`,
    [ids.orden, ids.reserva, ids.moto, ids.mecanico],
  );
  await db.query(`INSERT INTO encuesta_orden (orden_id, estrellas) VALUES ($1, 5)`, [ids.orden]);
  await db.query(
    `INSERT INTO checklist_ingreso (id, orden_id, item, estado) VALUES ($1, $2, 'Luces', 'BIEN')`,
    [randomUUID(), ids.orden],
  );
  await db.query(
    `INSERT INTO linea_orden (id, orden_id, tipo, descripcion, cantidad, precio_unitario, origen)
     VALUES ($1, $2, 'MANO_OBRA', 'Aceite', 1, 30000, 'PAQUETE')`,
    [randomUUID(), ids.orden],
  );
  await db.query(
    `INSERT INTO propuesta_repuesto (id, orden_id, repuesto_id, descripcion, cantidad,
       precio_unitario, motivo)
     VALUES ($1, $2, $3, 'Filtro', 1, 10000, 'sucio')`,
    [ids.propuesta, ids.orden, ids.repuesto],
  );
  await db.query(
    `INSERT INTO evidencia (id, propuesta_id, orden_id, key_r2, mime, bytes, creada_por)
     VALUES ($1, $2, $3, 'k', 'image/jpeg', 10, $4)`,
    [randomUUID(), ids.propuesta, ids.orden, ids.mecanico],
  );
  await db.query(
    `INSERT INTO historial_estado_orden (id, orden_id, a) VALUES ($1, $2, 'RECIBIDA')`,
    [randomUUID(), ids.orden],
  );
  await db.query(
    `INSERT INTO pago (id, orden_id, valor, metodo, registrado_por)
     VALUES ($1, $2, 1000, 'EFECTIVO', $3)`,
    [randomUUID(), ids.orden, ids.recepcion],
  );
  await db.query(
    `INSERT INTO movimiento_inventario (id, repuesto_id, tipo, cantidad, costo_unitario,
       proveedor_id, usuario_id, motivo)
     VALUES ($1, $2, 'ENTRADA', 5, 20000, $3, $4, 'compra')`,
    [randomUUID(), ids.repuesto, ids.proveedor, ids.admin],
  );
  await db.query(
    `INSERT INTO repuesto_instalado (id, moto_id, repuesto_id, orden_id, km_instalacion, instalado_en)
     VALUES ($1, $2, $3, $4, 1000, now())`,
    [randomUUID(), ids.moto, ids.repuesto, ids.orden],
  );
  await db.query(
    `INSERT INTO configuracion_taller (id, nombre, actualizada_en) VALUES ($1, 'Taller Inicial', now())`,
    [randomUUID()],
  );
  await db.query(`INSERT INTO dia_cerrado (fecha, motivo) VALUES ('2026-12-24', 'Navidad')`);
  await db.query(
    `INSERT INTO aviso_mantenimiento (id, moto_id, clave) VALUES ($1, $2, 'SOAT:x:30')`,
    [randomUUID(), ids.moto],
  );
  await db.query(
    `INSERT INTO falla_conocida (id, marca, modelo, descripcion, orden_id)
     VALUES ($1, 'mxt', 'qtr', 'no prende', $2)`,
    [randomUUID(), ids.orden],
  );
  await db.query(
    `INSERT INTO kit_arrastre_taller (ficha_id, paso, actualizado_en, actualizado_por_id)
     VALUES ('mxt-qtr-125', '428', now(), $1)`,
    [ids.admin],
  );
  await db.query(
    `INSERT INTO outbox (id, tipo, agregado_id, payload, ocurrido_en)
     VALUES ($1, 'orden.recibida', $2, '{}', now())`,
    [randomUUID(), ids.orden],
  );
  await db.query(
    `INSERT INTO notificacion (id, usuario_id, canal, tipo, payload)
     VALUES ($1, $2, 'CORREO', 'orden.recibida', '{}')`,
    [randomUUID(), ids.usuarioCliente],
  );
  await db.query(
    `INSERT INTO auditoria (id, usuario_id, accion, entidad) VALUES ($1, $2, 'crear', 'orden')`,
    [randomUUID(), ids.admin],
  );
  return ids;
}

describe('Migración multi-taller sobre datos de un solo taller', () => {
  const nombreBase = `migracion_${randomUUID().replaceAll('-', '')}`;
  let admin: Client;
  let db: Client;
  let ids: Awaited<ReturnType<typeof sembrarTallerUnico>>;

  beforeAll(async () => {
    admin = new Client({ connectionString: process.env.DATABASE_URL });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${nombreBase}`);
    const url = new URL(process.env.DATABASE_URL ?? '');
    url.pathname = `/${nombreBase}`;
    db = new Client({ connectionString: url.toString() });
    await db.connect();

    const carpetas = migracionesOrdenadas();
    const multiTaller = carpetas.find((c) => MIGRACION_MULTI_TALLER.test(c));
    if (!multiTaller) throw new Error('No existe la migración multi_taller');
    for (const carpeta of carpetas.filter((c) => c < multiTaller)) await db.query(sqlDe(carpeta));
    ids = await sembrarTallerUnico(db);
    await db.query(sqlDe(multiTaller));
  }, 60_000);

  // FORCE cierra las conexiones que queden abiertas: sin eso el DROP espera y el hook
  // vence con la máquina cargada (pasa en el runner del PC con los jobs en paralelo).
  afterAll(async () => {
    await db?.end();
    await admin?.query(`DROP DATABASE IF EXISTS ${nombreBase} WITH (FORCE)`);
    await admin?.end();
  }, 30_000);

  it('crea el taller taller-inicial exento de cobro y le asigna todas las filas', async () => {
    const { rows: talleres } = await db.query(
      `SELECT id, slug, plan::text, estado::text, exento_cobro FROM taller`,
    );
    expect(talleres).toEqual([
      {
        id: expect.any(String),
        slug: 'taller-inicial',
        plan: 'PRO',
        estado: 'ACTIVO',
        exento_cobro: true,
      },
    ]);
    for (const tabla of TABLAS_DE_NEGOCIO) {
      const { rows } = await db.query(
        `SELECT count(*)::int AS total, count(*) FILTER (WHERE taller_id IS NULL)::int AS sin_taller
         FROM ${tabla}`,
      );
      expect({ tabla, ...rows[0] }).toEqual({ tabla, total: expect.any(Number), sin_taller: 0 });
      expect(rows[0].total).toBeGreaterThan(0);
    }
    const { rows: auditoria } = await db.query(`SELECT taller_id FROM auditoria`);
    expect(auditoria).toEqual([{ taller_id: talleres[0].id }]);
  });

  it('crea las membresías del personal con su rol', async () => {
    const { rows } = await db.query(
      `SELECT m.usuario_id, m.rol::text, t.slug FROM membresia m JOIN taller t ON t.id = m.taller_id
       ORDER BY m.rol`,
    );
    expect(rows).toEqual([
      { usuario_id: ids.admin, rol: 'ADMIN', slug: 'taller-inicial' },
      { usuario_id: ids.recepcion, rol: 'RECEPCION', slug: 'taller-inicial' },
      { usuario_id: ids.mecanico, rol: 'MECANICO', slug: 'taller-inicial' },
    ]);
    const { rows: soporte } = await db.query(`SELECT superadmin FROM usuario WHERE id = $1`, [
      ids.soporte,
    ]);
    expect(soporte).toEqual([{ superadmin: true }]);
  });
});

describe('Datos por taller', () => {
  let prisma: PrismaPlataforma;
  let close: () => Promise<void>;
  const talleres: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, PrismaModule],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaPlataforma);
    close = () => moduleRef.close();
  });

  afterAll(async () => {
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden CASCADE`;
    await prisma.taller.deleteMany({ where: { id: { in: talleres } } });
    await close();
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden CASCADE`;
  });

  async function crearTaller(slug: string) {
    const taller = await prisma.taller.create({
      data: {
        slug: `${slug}-${randomUUID().slice(0, 8)}`,
        nombre: slug,
        plan: 'BASICO',
        estado: 'PRUEBA',
      },
    });
    talleres.push(taller.id);
    return taller.id;
  }

  async function crearMoto(tallerId: string, placa: string) {
    const usuario = await prisma.usuario.create({
      data: { email: `${randomUUID()}@x.example` },
    });
    const cliente = await prisma.cliente.create({
      data: {
        tallerId,
        usuarioId: usuario.id,
        nombre: 'Ana',
        aceptaTratamientoDatosEn: new Date(),
      },
    });
    return prisma.moto.create({
      data: {
        tallerId,
        clienteId: cliente.id,
        placa,
        marca: 'mxt',
        modelo: 'qtr',
        cilindraje: 125,
        kmActual: 0,
        kmActualEn: new Date(),
      },
    });
  }

  it('la misma placa puede existir en dos talleres', async () => {
    const a = await crearTaller('taller-a');
    const b = await crearTaller('taller-b');
    await crearMoto(a, 'XYZ98A');
    await crearMoto(b, 'XYZ98A');
    await expect(crearMoto(a, 'XYZ98A')).rejects.toThrow();
    expect(await prisma.moto.count({ where: { placa: 'XYZ98A' } })).toBe(2);
  });

  it('dos órdenes creadas a la vez en talleres distintos reciben el número 1 cada una', async () => {
    const tallerA = await crearTaller('taller-a');
    const tallerB = await crearTaller('taller-b');
    const motos = await Promise.all([crearMoto(tallerA, 'AAA11A'), crearMoto(tallerB, 'BBB22B')]);

    const numeros = await Promise.all(
      motos.map((moto) =>
        prisma.$transaction(async (tx) => {
          const numero = await siguienteNumeroOrden(tx, moto.tallerId);
          const orden = await tx.orden.create({
            data: {
              tallerId: moto.tallerId,
              numero,
              motoId: moto.id,
              estado: 'RECIBIDA',
              kmIngreso: 0,
              gasolinaIngreso: 50,
              firmaIngresoKey: 'firma',
            },
          });
          return orden.numero;
        }),
      ),
    );

    expect(numeros).toEqual([1, 1]);
  });
});
