import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { OutboxWriter } from '../../../shared/outbox/index.js';
import type { Ocupacion } from '../domain/cupos.js';
import {
  CupoOcupadoError,
  MotoConReservaError,
  type ReservaRepositorio,
  type ReservaVista,
} from '../domain/puertos.js';
import { CitaManana, NOMBRE_REVISION, Reserva } from '../domain/reserva.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

const INCLUIR = {
  moto: { select: { placa: true, cliente: { select: { usuarioId: true } } } },
  paquete: { select: { nombre: true } },
  bahia: { select: { nombre: true } },
} as const;

type Fila = Prisma.ReservaGetPayload<{ include: typeof INCLUIR }>;

function aVista(fila: Fila): ReservaVista {
  return {
    id: fila.id,
    motoId: fila.motoId,
    paqueteId: fila.paqueteId,
    motivo: fila.motivo,
    bahiaId: fila.bahiaId,
    inicio: fila.inicio,
    fin: fila.fin,
    estado: fila.estado,
    origen: fila.origen,
    confirmadaEn: fila.confirmadaEn,
    placa: fila.moto.placa,
    propietarioId: fila.moto.cliente.usuarioId,
    paquete: fila.paquete?.nombre ?? NOMBRE_REVISION,
    bahia: fila.bahia.nombre,
  };
}

/** Las restricciones de la migración reservas_sin_solape llegan como errores del driver. */
function restriccionViolada(error: unknown): string | null {
  const texto = JSON.stringify(error, Object.getOwnPropertyNames(error ?? {})) + String(error);
  if (texto.includes('reserva_bahia_sin_solape')) return 'solape';
  if (texto.includes('reserva_moto_activa_unica')) return 'moto';
  return null;
}

/** Postgres aborta una de dos transacciones que se cruzan (deadlock o conflicto de escritura). */
const INTENTOS = 3;

function esConflictoDeEscritura(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
}

@Injectable()
export class PrismaReservaRepositorio implements ReservaRepositorio {
  constructor(
    @Inject(PrismaTaller) private readonly prisma: PrismaTaller,
    private readonly outbox: OutboxWriter,
  ) {}

  async buscar(id: string): Promise<(ReservaVista & { reserva: Reserva }) | null> {
    const fila = await this.prisma.reserva.findUnique({ where: { id }, include: INCLUIR });
    if (!fila) return null;
    const vista = aVista(fila);
    return { ...vista, reserva: Reserva.desde(fila.id, vista) };
  }

  ocupaciones(desde: Date, hasta: Date, excepto?: string): Promise<Ocupacion[]> {
    return this.prisma.reserva.findMany({
      where: {
        estado: 'ACTIVA',
        inicio: { lt: hasta },
        fin: { gt: desde },
        ...(excepto ? { id: { not: excepto } } : {}),
      },
      select: { bahiaId: true, inicio: true, fin: true },
    });
  }

  async listar(filtro: {
    desde: Date;
    hasta: Date;
    propietarioId?: string;
  }): Promise<ReservaVista[]> {
    const filas = await this.prisma.reserva.findMany({
      where: {
        inicio: { gte: filtro.desde, lte: filtro.hasta },
        ...(filtro.propietarioId ? { moto: { cliente: { usuarioId: filtro.propietarioId } } } : {}),
      },
      include: INCLUIR,
      orderBy: { inicio: 'asc' },
    });
    return filas.map(aVista);
  }

  async marcarNoLlegaron(antesDe: Date): Promise<void> {
    await this.prisma.reserva.updateMany({
      where: { estado: 'ACTIVA', fin: { lt: antesDe } },
      data: { estado: 'NO_LLEGO' },
    });
  }

  async confirmar(id: string, inicioVisto: Date, ahora: Date): Promise<boolean> {
    const { count } = await this.prisma.reserva.updateMany({
      where: { id, estado: 'ACTIVA', inicio: inicioVisto },
      data: { confirmadaEn: ahora },
    });
    return count === 1;
  }

  async programarRecordatorios(desde: Date, hasta: Date): Promise<number> {
    const citas = await this.prisma.reserva.findMany({
      where: { estado: 'ACTIVA', inicio: { gte: desde, lt: hasta } },
      select: { id: true, motoId: true, inicio: true },
    });
    const eventos = citas.map(
      ({ id, motoId, inicio }) => new CitaManana(id, { motoId, inicio: inicio.toISOString() }),
    );
    await this.prisma.$transaction((tx) => this.outbox.append(tx, eventos));
    return eventos.length;
  }

  async guardar(reserva: Reserva, nueva: boolean): Promise<void> {
    const { motoId, paqueteId, motivo, bahiaId, inicio, fin, estado, origen, confirmadaEn } =
      reserva.estado;
    const eventos = reserva.pullEvents();
    try {
      await this.transaccionConReintento(async (tx) => {
        if (nueva) {
          await tx.reserva.create({
            data: {
              id: reserva.id,
              tallerId: ContextoTaller.actual(),
              motoId,
              paqueteId,
              motivo,
              bahiaId,
              inicio,
              fin,
              estado,
              origen,
            },
          });
        } else {
          await tx.reserva.update({
            where: { id: reserva.id },
            data: { bahiaId, inicio, fin, estado, confirmadaEn: confirmadaEn ?? null },
          });
        }
        await this.outbox.append(tx, eventos);
      });
    } catch (error) {
      const violada = restriccionViolada(error);
      if (violada === 'solape') throw new CupoOcupadoError();
      if (violada === 'moto') throw new MotoConReservaError();
      throw error;
    }
  }

  /**
   * Repite la transacción si Postgres la abortó por un cruce con otra. Al repetirla, la
   * restricción de solape decide quién se queda con el cupo. Si el cruce no cede, el cupo
   * está demasiado disputado y se responde como ocupado.
   */
  private async transaccionConReintento(
    trabajo: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<void> {
    for (let vuelta = 1; ; vuelta++) {
      try {
        return await this.prisma.$transaction(trabajo);
      } catch (error) {
        if (!esConflictoDeEscritura(error)) throw error;
        if (vuelta >= INTENTOS) throw new CupoOcupadoError();
      }
    }
  }
}
