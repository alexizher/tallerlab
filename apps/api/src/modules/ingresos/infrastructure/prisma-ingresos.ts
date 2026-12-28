import { conceptoDePago } from '@tallerlab/contracts';
import { Inject, Injectable } from '@nestjs/common';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { IngresosRepositorio } from '../domain/puertos.js';
import type { FilaIngreso, MovimientoCajaFila } from '../domain/reporte.js';

type FilaCobro = Omit<MovimientoCajaFila, 'concepto'> & {
  readonly tipo: Parameters<typeof conceptoDePago>[0];
  readonly descripcionPropuesta: string | null;
};

@Injectable()
export class PrismaIngresos implements IngresosRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  vendidas(desde: Date, hasta: Date): Promise<FilaIngreso[]> {
    return this.prisma.$queryRaw<FilaIngreso[]>`
      SELECT COALESCE(u.nombre, u.email) AS mecanico,
             u.email AS "mecanicoEmail",
             p.nombre AS paquete,
             COALESCE(l."manoObra", 0)::float8 AS "manoObra",
             COALESCE(l.repuestos, 0)::float8 AS repuestos,
             COALESCE(c.costo, 0)::float8 AS "costoRepuestos",
             e.estrellas::int AS estrellas
      FROM orden o
      LEFT JOIN encuesta_orden e ON e.orden_id = o.id
      LEFT JOIN usuario u ON u.id = o.mecanico_id
      LEFT JOIN reserva r ON r.id = o.reserva_id
      LEFT JOIN paquete_servicio p ON p.id = r.paquete_id
      LEFT JOIN LATERAL (
        SELECT SUM(cantidad * precio_unitario) FILTER (WHERE tipo = 'MANO_OBRA') AS "manoObra",
               SUM(cantidad * precio_unitario) FILTER (WHERE tipo = 'REPUESTO') AS repuestos
        FROM linea_orden WHERE orden_id = o.id
      ) l ON true
      LEFT JOIN LATERAL (
        SELECT SUM(cantidad * costo_unitario) AS costo
        FROM movimiento_inventario WHERE orden_id = o.id AND tipo = 'SALIDA'
      ) c ON true
      JOIN LATERAL (
        SELECT MIN(en) AS en FROM historial_estado_orden WHERE orden_id = o.id AND a = 'PAGADA'
      ) pg ON true
      WHERE o.estado IN ('PAGADA', 'ENTREGADA') AND pg.en >= ${desde} AND pg.en < ${hasta}`;
  }

  async cobros(desde: Date, hasta: Date): Promise<MovimientoCajaFila[]> {
    const filas = await this.prisma.$queryRaw<FilaCobro[]>`
      SELECT pg.registrado_en AS "registradoEn",
             o.numero::int AS "ordenNumero",
             pg.tipo::text AS tipo,
             pr.descripcion AS "descripcionPropuesta",
             pg.metodo::text AS metodo,
             -- Una devolución es plata que salió de la caja: resta.
             (CASE WHEN pg.tipo = 'DEVOLUCION' THEN -pg.valor ELSE pg.valor END)::float8 AS valor,
             COALESCE(u.nombre, u.email, '') AS "registradoPor"
      FROM pago pg
      JOIN orden o ON o.id = pg.orden_id
      JOIN usuario u ON u.id = pg.registrado_por
      LEFT JOIN propuesta_repuesto pr ON pr.id = pg.propuesta_id
      WHERE pg.registrado_en >= ${desde} AND pg.registrado_en < ${hasta}
      ORDER BY pg.registrado_en, o.numero`;
    return filas.map(({ tipo, descripcionPropuesta, ...fila }) => ({
      ...fila,
      concepto: conceptoDePago(tipo, descripcionPropuesta),
    }));
  }
}
