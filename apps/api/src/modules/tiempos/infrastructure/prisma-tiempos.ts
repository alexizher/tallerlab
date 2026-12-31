import type { OrdenDemorada } from '@tallerlab/contracts';
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { TiemposRepositorio } from '../domain/puertos.js';
import type { BaseEntrega, FilaTiempo } from '../domain/tiempos.js';

/**
 * Horas de cada orden en cada etapa que ya terminó. Si volvió a la misma etapa, suma las
 * dos veces. Las canceladas no cuentan: su tiempo no dice cuánto toma el trabajo.
 */
const POR_ORDEN = (desde: Date, hasta: Date) => Prisma.sql`
  estadia AS (
    SELECT h.orden_id, o.mecanico_id, h.a AS etapa, h.en AS entro,
           LEAD(h.en) OVER (PARTITION BY h.orden_id ORDER BY h.en, h.id) AS salio
    FROM historial_estado_orden h
    JOIN orden o ON o.id = h.orden_id
    WHERE o.estado <> 'CANCELADA'
  ),
  por_orden AS (
    SELECT orden_id, mecanico_id, etapa,
           SUM(EXTRACT(EPOCH FROM salio - entro) / 3600) AS horas,
           SUM(EXTRACT(EPOCH FROM salio - entro) / 3600)
             FILTER (WHERE salio >= ${desde} AND salio < ${hasta}) AS horas_mes
    FROM estadia
    WHERE salio IS NOT NULL
    GROUP BY orden_id, mecanico_id, etapa
  )`;

@Injectable()
export class PrismaTiempos implements TiemposRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  promedios(desde: Date, hasta: Date): Promise<FilaTiempo[]> {
    return this.prisma.$queryRaw<FilaTiempo[]>`
      WITH ${POR_ORDEN(desde, hasta)},
      promedio AS (
        SELECT etapa, mecanico_id, GROUPING(mecanico_id) = 1 AS del_taller,
               AVG(horas_mes)::float8 AS "horasMes", COUNT(horas_mes)::int AS "ordenesMes",
               AVG(horas)::float8 AS "horasTotal", COUNT(*)::int AS "ordenesTotal"
        FROM por_orden
        GROUP BY GROUPING SETS ((etapa), (etapa, mecanico_id))
      )
      SELECT p.etapa::text AS etapa, p.mecanico_id AS "mecanicoId",
             COALESCE(u.nombre, u.email) AS mecanico,
             p."horasMes", p."ordenesMes", p."horasTotal", p."ordenesTotal"
      FROM promedio p
      LEFT JOIN usuario u ON u.id = p.mecanico_id
      -- El grupo de las órdenes sin mecánico solo cuenta dentro del taller.
      WHERE p.del_taller OR p.mecanico_id IS NOT NULL`;
  }

  demoradas({
    ahora,
    minimo,
    veces,
    mecanicoId,
  }: Parameters<TiemposRepositorio['demoradas']>[0]): Promise<OrdenDemorada[]> {
    return this.prisma.$queryRaw<OrdenDemorada[]>`
      WITH ${POR_ORDEN(ahora, ahora)},
      promedio AS (
        SELECT etapa, AVG(horas) AS horas FROM por_orden GROUP BY etapa HAVING COUNT(*) >= ${minimo}
      ),
      -- Suma también las veces anteriores en la etapa, igual que el promedio.
      abierta AS (
        SELECT o.id, o.estado,
               SUM(EXTRACT(EPOCH FROM COALESCE(e.salio, ${ahora}::timestamp) - e.entro) / 3600) AS horas
        FROM orden o
        JOIN estadia e ON e.orden_id = o.id AND e.etapa = o.estado
        WHERE o.estado NOT IN ('ENTREGADA', 'CANCELADA')
          AND (${mecanicoId}::uuid IS NULL OR o.mecanico_id = ${mecanicoId}::uuid)
        GROUP BY o.id, o.estado
      )
      SELECT a.id AS "ordenId", a.estado::text AS etapa, a.horas::float8 AS horas, p.horas::float8 AS "promedioHoras"
      FROM abierta a
      JOIN promedio p ON p.etapa = a.estado
      WHERE a.horas > p.horas * ${veces}::int`;
  }

  async baseEntrega(ordenId: string): Promise<BaseEntrega | null> {
    const [fila] = await this.prisma.$queryRaw<BaseEntrega[]>`
      WITH actual AS (
        SELECT o.estado, MIN(h.en) AS entro
        FROM orden o
        JOIN historial_estado_orden h ON h.orden_id = o.id AND h.a = o.estado
        WHERE o.id = ${ordenId}::uuid
          AND o.estado NOT IN ('LISTA_PARA_ENTREGA', 'PAGADA', 'ENTREGADA', 'CANCELADA')
        GROUP BY o.estado
      ),
      terminada AS (
        SELECT MIN(h.en) FILTER (WHERE h.a = actual.estado) AS entro,
               MAX(h.en) FILTER (WHERE h.a = 'LISTA_PARA_ENTREGA') AS lista
        FROM actual
        JOIN orden o ON o.estado IN ('LISTA_PARA_ENTREGA', 'PAGADA', 'ENTREGADA')
        JOIN historial_estado_orden h ON h.orden_id = o.id
        GROUP BY o.id
      )
      SELECT actual.entro AS entro,
             COALESCE(AVG(EXTRACT(EPOCH FROM t.lista - t.entro) / 3600), 0)::float8 AS "horasHastaLista",
             COUNT(t.lista)::int AS ordenes
      FROM actual
      LEFT JOIN terminada t ON t.lista > t.entro
      GROUP BY actual.entro`;
    return fila ?? null;
  }
}
