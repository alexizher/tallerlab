import { randomUUID } from 'node:crypto';
import { Client } from 'pg';

describe('esquema de cobro mensual', () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  const taller = randomUUID();
  const otro = randomUUID();

  beforeAll(async () => {
    await db.connect();
    await db.query(
      'INSERT INTO taller (id, slug, nombre, plan, estado) VALUES ($1, $3, $3, $5, $6), ($2, $4, $4, $5, $6)',
      [taller, otro, `cobro-${taller}`, `cobro-${otro}`, 'TALLER', 'ACTIVO'],
    );
  });

  afterAll(async () => {
    await db.query('DELETE FROM taller WHERE id IN ($1, $2)', [taller, otro]);
    await db.end();
  });

  function crearCobro(
    id: string,
    estado: string,
    bill: string,
    referencia: string | null,
    intento = 1,
  ) {
    return db.query(
      `INSERT INTO cobro
       (id, taller_id, periodo_inicio, periodo_fin, plan, valor_cop, intento, estado, bill, ref_pagosim)
       VALUES ($1, $2, '2026-12-20', '2027-01-20', 'TALLER', 119000, $6, $3, $4, $5)`,
      [randomUUID(), id, estado, bill, referencia, intento],
    );
  }

  it('impide duplicar un intento pendiente o aprobado, pero permite reintentar un rechazo', async () => {
    await crearCobro(taller, 'RECHAZADO', 'cobro-r', null);
    await crearCobro(taller, 'PENDIENTE', 'cobro-p', null, 2);
    await expect(crearCobro(taller, 'PENDIENTE', 'cobro-p2', null, 3)).rejects.toMatchObject({
      code: '23505',
      constraint: 'cobro_periodo_en_curso_o_aprobado',
    });

    await db.query("UPDATE cobro SET estado = 'APROBADO' WHERE bill = $1", ['cobro-p']);
    await expect(crearCobro(taller, 'PENDIENTE', 'cobro-p3', null, 3)).rejects.toMatchObject({
      code: '23505',
      constraint: 'cobro_periodo_en_curso_o_aprobado',
    });
    await expect(crearCobro(otro, 'PENDIENTE', 'cobro-otro', null)).resolves.toMatchObject({
      rowCount: 1,
    });
  });

  it('bill y referencia de pasarela son únicos entre talleres', async () => {
    await crearCobro(taller, 'FALLIDO', 'cobro-f', 'ref-f', 4);
    await expect(crearCobro(otro, 'FALLIDO', 'cobro-f', 'otra-ref')).rejects.toMatchObject({
      code: '23505',
      constraint: 'cobro_bill_key',
    });
    await expect(crearCobro(otro, 'FALLIDO', 'otro-bill', 'ref-f')).rejects.toMatchObject({
      code: '23505',
      constraint: 'cobro_ref_pagosim_key',
    });
  });

  it('el rol de negocio no puede consultar ni alterar las tablas de plataforma del cobro', async () => {
    for (const tabla of ['perfil_cobro', 'cobro', 'periodo_pagado']) {
      const { rows } = await db.query<{ leer: boolean; escribir: boolean }>(
        `SELECT has_table_privilege('tallerlab_app', $1, 'SELECT') AS leer,
                has_table_privilege('tallerlab_app', $1, 'INSERT,UPDATE,DELETE') AS escribir`,
        [tabla],
      );
      expect(rows).toEqual([{ leer: false, escribir: false }]);
    }
  });
});
