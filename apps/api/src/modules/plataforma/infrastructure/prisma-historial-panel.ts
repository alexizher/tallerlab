import type { AvisoPanel, AvisosPanel, CambiosPanel, CobrosPanel } from '@tallerlab/contracts';
import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import { aIntervencion, PREFIJO_PLATAFORMA } from '../domain/intervenciones.js';
import type { HistorialPanelPlataforma } from '../domain/panel-plataforma.js';

const POR_PAGINA = 10;
const tramo = (pagina: number) => ({ skip: (pagina - 1) * POR_PAGINA, take: POR_PAGINA });

interface FilaAviso extends Omit<AvisoPanel, 'enviadoEn'> {
  readonly enviadoEn: Date;
}

/** Avisos de la prueba, de los cobros y de la renovación; los canales de un mismo aviso van en una sola fila. */
const avisosDe = (tallerId: string) => Prisma.sql`
  SELECT tipo, bill, array_agg(canal ORDER BY canal) AS canales, max(enviado_en) AS "enviadoEn"
  FROM (
    SELECT replace(tipo, 'TELEGRAM:', '') AS tipo, NULL AS bill, NULL::timestamp AS fecha,
      CASE WHEN tipo LIKE 'TELEGRAM:%' THEN 'TELEGRAM' ELSE 'TALLER' END AS canal, enviado_en
    FROM aviso_suscripcion WHERE taller_id = ${tallerId}::uuid
    UNION ALL
    SELECT a.tipo, c.bill, NULL, a.canal, a.enviado_en
    FROM aviso_cobro a JOIN cobro c ON c.id = a.cobro_id WHERE c.taller_id = ${tallerId}::uuid
    UNION ALL
    SELECT tipo, NULL, fecha, canal, enviado_en
    FROM aviso_renovacion WHERE taller_id = ${tallerId}::uuid
  ) envio
  GROUP BY tipo, bill, fecha
`;

@Injectable()
export class PrismaHistorialPanel implements HistorialPanelPlataforma {
  constructor(private readonly prisma: PrismaPlataforma) {}

  async cobros(tallerId: string, pagina: number): Promise<CobrosPanel> {
    const where = { tallerId };
    const [total, filas] = await this.prisma.$transaction([
      this.prisma.cobro.count({ where }),
      this.prisma.cobro.findMany({
        where,
        orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
        ...tramo(pagina),
        select: {
          bill: true,
          estado: true,
          plan: true,
          valorCop: true,
          periodoInicio: true,
          periodoFin: true,
          creadoEn: true,
        },
      }),
    ]);
    return {
      pagina,
      total,
      porPagina: POR_PAGINA,
      filas: filas.map((c) => ({
        ...c,
        creadoEn: c.creadoEn.toISOString(),
        periodoInicio: c.periodoInicio.toISOString(),
        periodoFin: c.periodoFin.toISOString(),
      })),
    };
  }

  async avisos(tallerId: string, pagina: number): Promise<AvisosPanel> {
    const { skip, take } = tramo(pagina);
    const avisos = avisosDe(tallerId);
    const [conteo, filas] = await this.prisma.$transaction([
      this.prisma.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total FROM (${avisos}) a`,
      this.prisma.$queryRaw<FilaAviso[]>`
        SELECT * FROM (${avisos}) a
        ORDER BY "enviadoEn" DESC, tipo, bill LIMIT ${take} OFFSET ${skip}
      `,
    ]);
    return {
      pagina,
      total: conteo[0]?.total ?? 0,
      porPagina: POR_PAGINA,
      filas: filas.map((aviso) => ({ ...aviso, enviadoEn: aviso.enviadoEn.toISOString() })),
    };
  }

  async cambios(tallerId: string, pagina: number): Promise<CambiosPanel> {
    const where = {
      tallerId,
      entidad: 'taller',
      accion: { startsWith: PREFIJO_PLATAFORMA },
    } satisfies Prisma.AuditoriaWhereInput;
    const [total, filas] = await this.prisma.$transaction([
      this.prisma.auditoria.count({ where }),
      this.prisma.auditoria.findMany({
        where,
        orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
        ...tramo(pagina),
        select: {
          id: true,
          accion: true,
          creadoEn: true,
          datos: true,
          usuario: { select: { email: true } },
        },
      }),
    ]);
    return { pagina, total, porPagina: POR_PAGINA, filas: filas.map(aIntervencion) };
  }
}
