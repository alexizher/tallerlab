import { Inject, Injectable } from '@nestjs/common';
import type { ResumenCalificaciones } from '@tallerlab/contracts';
import { hashDeTokenEnlace, tokenEnlaceValido } from '../../../shared/domain/index.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { CalificacionesRepositorio, OrdenPorCalificar } from '../domain/puertos.js';

/** Tope de comentarios que se muestran: para ver más se acorta el rango. */
const MAX_COMENTARIOS = 200;

const mecanico = { select: { nombre: true, email: true } } as const;

function nombreDe(m: { nombre: string | null; email: string | null } | null): string | null {
  return m && (m.nombre ?? m.email);
}

interface FilaPromedio {
  readonly mecanico: string | null;
  readonly suma: number;
  readonly encuestas: number;
}

/** Promedio con un decimal, o null si nadie respondió. */
function agrupar(filas: readonly FilaPromedio[]) {
  const encuestas = filas.reduce((total, f) => total + f.encuestas, 0);
  const suma = filas.reduce((total, f) => total + f.suma, 0);
  return { promedio: encuestas === 0 ? null : Math.round((suma / encuestas) * 10) / 10, encuestas };
}

@Injectable()
export class PrismaCalificaciones implements CalificacionesRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async porCalificar(token: string, ahora: Date): Promise<OrdenPorCalificar | null> {
    if (!tokenEnlaceValido(token)) return null;
    const enlace = await this.prisma.enlaceEncuesta.findFirst({
      where: {
        hash: hashDeTokenEnlace(token),
        venceEn: { gt: ahora },
        orden: { encuesta: null },
      },
      select: {
        ordenId: true,
        orden: { select: { estado: true, moto: { select: { marca: true, modelo: true } } } },
      },
    });
    if (!enlace) return null;
    const { estado, moto } = enlace.orden;
    return { ordenId: enlace.ordenId, estado, vehiculo: `${moto.marca} ${moto.modelo}` };
  }

  async resenaUrl(): Promise<string | null> {
    const fila = await this.prisma.configuracionTaller.findFirst({ select: { resenaUrl: true } });
    return fila?.resenaUrl ?? null;
  }

  async resumen(desde: Date, hasta: Date): Promise<ResumenCalificaciones> {
    const [promedios, comentarios] = await Promise.all([
      this.prisma.$queryRaw<FilaPromedio[]>`
        SELECT COALESCE(u.nombre, u.email) AS mecanico,
               SUM(e.estrellas)::int AS suma,
               COUNT(*)::int AS encuestas
        FROM encuesta_orden e
        JOIN orden o ON o.id = e.orden_id
        LEFT JOIN usuario u ON u.id = o.mecanico_id
        WHERE e.creada_en >= ${desde} AND e.creada_en < ${hasta}
        GROUP BY u.id
        ORDER BY AVG(e.estrellas) DESC, mecanico`,
      this.prisma.encuestaOrden.findMany({
        where: { creadaEn: { gte: desde, lt: hasta }, comentario: { not: null } },
        select: {
          ordenId: true,
          estrellas: true,
          comentario: true,
          creadaEn: true,
          orden: { select: { numero: true, moto: { select: { placa: true } }, mecanico } },
        },
        orderBy: [{ creadaEn: 'desc' }, { ordenId: 'asc' }],
        take: MAX_COMENTARIOS,
      }),
    ]);
    return {
      ...agrupar(promedios),
      porMecanico: promedios.map((fila) => ({ mecanico: fila.mecanico, ...agrupar([fila]) })),
      comentarios: comentarios.map((c) => ({
        ordenId: c.ordenId,
        ordenNumero: c.orden.numero,
        placa: c.orden.moto.placa,
        mecanico: nombreDe(c.orden.mecanico),
        estrellas: c.estrellas,
        comentario: c.comentario ?? '',
        creadaEn: c.creadaEn.toISOString(),
      })),
    };
  }
}
