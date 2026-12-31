import { randomUUID } from 'node:crypto';
import { Client } from 'pg';

/** Tablas de plataforma: las únicas sin taller_id obligatorio ni RLS. */
const TABLAS_DE_PLATAFORMA = [
  'taller',
  'catalogo_plan',
  'condiciones_prueba',
  'usuario',
  'membresia',
  'perfil_cobro',
  'cobro',
  'periodo_pagado',
  'aviso_suscripcion',
  'aviso_cobro',
  'aviso_renovacion',
  'refresh_token',
  'codigo_otp',
  'enlace_clave',
  'sesion_plataforma',
  'outbox',
  'evento_procesado',
  'auditoria',
  'tarea_diaria',
  'suscripcion_push',
  'notificacion',
  'telegram_intento',
  'telegram_limite',
  'registro_pendiente',
  'modelo_moto',
  'modelo_revisado',
  'catalogo_partes',
  'pieza_catalogo',
  '_prisma_migrations',
];

const POLITICA = 'taller_aislado';

type Tabla = {
  tabla: string;
  con_taller: boolean;
  rls: boolean;
  forzado: boolean;
  politica: string | null;
};

async function conectar(url: string | undefined): Promise<Client> {
  const db = new Client({ connectionString: url });
  await db.connect();
  return db;
}

describe('RLS por taller (catálogo de la base)', () => {
  let duena: Client;
  let app: Client;
  const tallerA = randomUUID();
  const tallerB = randomUUID();
  const bahiaA = randomUUID();
  const bahiaB = randomUUID();
  const clienteA = randomUUID();
  const usuarioA = randomUUID();
  const motoA = randomUUID();
  const hashA = `tok-${randomUUID()}`;

  beforeAll(async () => {
    duena = await conectar(process.env.DATABASE_URL);
    app = await conectar(process.env.DATABASE_URL_APP);
    await duena.query(
      `INSERT INTO taller (id, nombre, slug, plan, estado)
       VALUES ($1, 'A', $3, 'BASICO', 'ACTIVO'), ($2, 'B', $4, 'BASICO', 'ACTIVO')`,
      [tallerA, tallerB, `a-${tallerA}`, `b-${tallerB}`],
    );
    await duena.query(
      `INSERT INTO bahia (id, nombre, taller_id) VALUES ($1, 'A1', $2), ($3, 'B1', $4)`,
      [bahiaA, tallerA, bahiaB, tallerB],
    );
    await duena.query(`INSERT INTO usuario (id) VALUES ($1)`, [usuarioA]);
    await duena.query(
      `INSERT INTO cliente (id, usuario_id, nombre, telefono_busqueda, acepta_tratamiento_datos_en, taller_id)
       VALUES ($1, $4, 'Ana', $2, now(), $3)`,
      [clienteA, `hmac-${clienteA}`, tallerA, usuarioA],
    );
    await duena.query(
      `INSERT INTO moto (id, cliente_id, placa, marca, modelo, cilindraje, km_actual, km_actual_en,
         enlace_hash, enlace_vence_en, taller_id)
       VALUES ($1, $2, 'RLS12A', 'mxt', 'qtr', 125, 0, now(), $3, (now() AT TIME ZONE 'UTC') + interval '1 day', $4)`,
      [motoA, clienteA, hashA, tallerA],
    );
  });

  afterAll(async () => {
    await duena.query(`DELETE FROM moto WHERE id = $1`, [motoA]);
    await duena.query(`DELETE FROM cliente WHERE id = $1`, [clienteA]);
    await duena.query(`DELETE FROM usuario WHERE id = $1`, [usuarioA]);
    await duena.query(`DELETE FROM bahia WHERE taller_id IN ($1, $2)`, [tallerA, tallerB]);
    await duena.query(`DELETE FROM taller WHERE id IN ($1, $2)`, [tallerA, tallerB]);
    await duena.end();
    await app.end();
  });

  it.each(['aviso_suscripcion', 'aviso_cobro', 'aviso_renovacion'])(
    'la aplicación de los talleres no puede leer ni escribir %s',
    async (tabla) => {
      const { rows } = await duena.query(
        `SELECT has_table_privilege('tallerlab_app', $1, 'SELECT, INSERT, UPDATE, DELETE') AS puede`,
        [tabla],
      );
      expect(rows).toEqual([{ puede: false }]);
    },
  );

  /** Corre `trabajo` como el rol de la aplicación con el taller fijado en la transacción. */
  async function comoTaller<T>(taller: string, trabajo: () => Promise<T>): Promise<T> {
    await app.query('BEGIN');
    try {
      await app.query(`SELECT set_config('app.taller_id', $1, true)`, [taller]);
      return await trabajo();
    } finally {
      await app.query('ROLLBACK');
    }
  }

  it('toda tabla fuera de la lista de plataforma tiene taller_id, RLS forzado y su política', async () => {
    const { rows } = await duena.query<Tabla>(
      `SELECT c.relname AS tabla,
              EXISTS (SELECT 1 FROM information_schema.columns k
                      WHERE k.table_schema = 'public' AND k.table_name = c.relname
                        AND k.column_name = 'taller_id' AND k.is_nullable = 'NO') AS con_taller,
              c.relrowsecurity AS rls,
              c.relforcerowsecurity AS forzado,
              (SELECT p.qual FROM pg_policies p
               WHERE p.schemaname = 'public' AND p.tablename = c.relname
                 AND p.policyname = $1 AND p.cmd = 'ALL'
                 AND p.with_check IS NOT DISTINCT FROM p.qual) AS politica
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT (c.relname = ANY($2))
       ORDER BY c.relname`,
      [POLITICA, TABLAS_DE_PLATAFORMA],
    );

    expect(rows.length).toBeGreaterThan(0);
    const malas = rows.filter(
      (t) =>
        !t.con_taller ||
        !t.rls ||
        !t.forzado ||
        !t.politica?.includes("current_setting('app.taller_id'::text, true)"),
    );
    expect(malas.map((t) => t.tabla)).toEqual([]);
  });

  it('con el rol de la aplicación y sin taller fijado no se ve ninguna fila', async () => {
    const { rows } = await app.query<{ n: string }>(
      `SELECT count(*) AS n FROM bahia WHERE id IN ($1, $2)`,
      [bahiaA, bahiaB],
    );

    expect(Number(rows[0]?.n)).toBe(0);
  });

  it('con el taller A fijado no se lee ni se escribe una fila del taller B', async () => {
    await comoTaller(tallerA, async () => {
      const leidas = await app.query<{ id: string }>(`SELECT id FROM bahia WHERE id IN ($1, $2)`, [
        bahiaA,
        bahiaB,
      ]);
      expect(leidas.rows.map((r) => r.id)).toEqual([bahiaA]);

      const cambiadas = await app.query(`UPDATE bahia SET nombre = 'X' WHERE id = $1`, [bahiaB]);
      expect(cambiadas.rowCount).toBe(0);

      const borradas = await app.query(`DELETE FROM bahia WHERE id = $1`, [bahiaB]);
      expect(borradas.rowCount).toBe(0);

      await app.query('SAVEPOINT intento');
      await expect(
        app.query(`INSERT INTO bahia (id, nombre, taller_id) VALUES ($1, 'Intrusa', $2)`, [
          randomUUID(),
          tallerB,
        ]),
      ).rejects.toThrow(/row-level security/);
      await app.query('ROLLBACK TO SAVEPOINT intento');
    });

    const { rows } = await duena.query<{ nombre: string }>(
      `SELECT nombre FROM bahia WHERE id = $1`,
      [bahiaB],
    );
    expect(rows).toEqual([{ nombre: 'B1' }]);
  });

  it('taller_de_enlace devuelve el taller de la moto y null si el hash no existe o venció', async () => {
    const encontrado = await app.query<{ taller: string | null }>(
      `SELECT taller_de_enlace($1) AS taller`,
      [hashA],
    );
    const ausente = await app.query<{ taller: string | null }>(
      `SELECT taller_de_enlace($1) AS taller`,
      ['no-existe'],
    );

    expect(encontrado.rows[0]?.taller).toBe(tallerA);
    expect(ausente.rows[0]?.taller).toBeNull();

    await duena.query(
      `UPDATE moto SET enlace_vence_en = (now() AT TIME ZONE 'UTC') - interval '1 second' WHERE id = $1`,
      [motoA],
    );
    const vencido = await app.query<{ taller: string | null }>(
      `SELECT taller_de_enlace($1) AS taller`,
      [hashA],
    );
    expect(vencido.rows[0]?.taller).toBeNull();
    await duena.query(
      `UPDATE moto SET enlace_vence_en = (now() AT TIME ZONE 'UTC') + interval '1 day' WHERE id = $1`,
      [motoA],
    );
  });

  it('taller_de_enlace tiene un dueño propio con BYPASSRLS, sin superusuario ni dueño de moto', async () => {
    const { rows } = await duena.query<{
      bypass: boolean;
      superusuario: boolean;
      duena_de_moto: boolean;
    }>(
      `SELECT r.rolbypassrls AS bypass, r.rolsuper AS superusuario,
              r.oid = (SELECT relowner FROM pg_class WHERE oid = 'public.moto'::regclass)
                AS duena_de_moto
       FROM pg_proc f JOIN pg_roles r ON r.oid = f.proowner
       WHERE f.proname = 'taller_de_enlace'`,
    );

    expect(rows).toEqual([{ bypass: true, superusuario: false, duena_de_moto: false }]);
  });

  it.each(['www', 'api', 'app', 'admin', 'tallerlab', 'soporte'])(
    'rechaza el slug reservado %s en taller',
    async (slug) => {
      await expect(
        duena.query(
          `INSERT INTO taller (id, nombre, slug, plan, estado)
           VALUES ($1, 'Reservado', $2, 'BASICO', 'ACTIVO')`,
          [randomUUID(), slug],
        ),
      ).rejects.toThrow(/taller_slug_valido/);
    },
  );
});
