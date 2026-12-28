import {
  movimientosComision,
  type MovimientoComision,
  type TarifaComision,
} from '@tallerlab/contracts';
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { Result } from '../../../shared/domain/result.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import { fechaEnColombia, fechaUtc, inicioDelDia } from '../../../shared/domain/fecha-colombia.js';
import type { ComisionesRepositorio } from '../domain/comisiones.js';

const editable = (estado: string) => estado !== 'ENTREGADA' && estado !== 'CANCELADA';

function finDeMes(mes: string): Date {
  const siguiente = fechaUtc(`${mes}-01`);
  siguiente.setUTCMonth(siguiente.getUTCMonth() + 1);
  return inicioDelDia(siguiente.toISOString().slice(0, 10));
}

/**
 * Servicios vendidos en el mes. Las devoluciones no cuentan: el taller solo puede devolver lo que
 * el cliente pagó por encima del total, así que el trabajo del mecánico vale lo mismo.
 */
async function calcular(tx: Prisma.TransactionClient, mes: string): Promise<MovimientoComision[]> {
  const inicio = inicioDelDia(`${mes}-01`);
  const fin = finDeMes(mes);
  const ordenes = await tx.orden.findMany({
    where: {
      estado: 'ENTREGADA',
      entregadaEn: { lt: fin },
      OR: [
        { entregadaEn: { gte: inicio } },
        { pagos: { some: { tipo: 'CIERRE', registradoEn: { gte: inicio, lt: fin } } } },
      ],
    },
    select: {
      id: true,
      numero: true,
      entregadaEn: true,
      total: true,
      historial: { where: { a: 'PAGADA' }, orderBy: { en: 'desc' }, take: 1, select: { en: true } },
      pagos: {
        where: { tipo: 'CIERRE' },
        select: { registradoEn: true },
        orderBy: { registradoEn: 'desc' },
        take: 1,
      },
      lineas: {
        where: { tipo: 'MANO_OBRA', mecanicoId: { not: null } },
        select: {
          id: true,
          descripcion: true,
          cantidad: true,
          precioUnitario: true,
          mecanico: { select: { id: true, nombre: true, email: true } },
        },
      },
    },
  });
  const tarifas = new Map((await tx.tarifaComision.findMany()).map((t) => [t.mecanicoId, t]));
  const movimientos = ordenes.flatMap((orden): MovimientoComision[] => {
    const pagoEn = orden.historial[0]?.en ?? orden.pagos[0]?.registradoEn;
    if (!orden.entregadaEn || !pagoEn) return [];
    const fecha = new Date(Math.max(orden.entregadaEn.getTime(), pagoEn.getTime()));
    if (fechaEnColombia(fecha).slice(0, 7) !== mes) return [];
    return orden.lineas.flatMap((linea) => {
      if (!linea.mecanico) return [];
      const tarifa = tarifas.get(linea.mecanico.id);
      const manoObra = linea.precioUnitario.mul(linea.cantidad);
      const comision =
        tarifa?.tipo === 'FIJA'
          ? tarifa.valor.mul(linea.cantidad)
          : manoObra.mul(tarifa?.valor ?? 0).div(100);
      return [
        {
          lineaId: linea.id,
          ordenId: orden.id,
          numeroOrden: orden.numero,
          mecanicoId: linea.mecanico.id,
          mecanico: linea.mecanico.nombre ?? linea.mecanico.email ?? 'Mecánico',
          descripcion: linea.descripcion,
          tipo: 'SERVICIO',
          fecha: fecha.toISOString(),
          totalOrden: orden.total.toNumber(),
          manoObra: manoObra.toDecimalPlaces(2).toNumber(),
          comision: comision.toDecimalPlaces(2).toNumber(),
        },
      ];
    });
  });
  return movimientos.sort(
    (a, b) =>
      a.fecha.localeCompare(b.fecha) ||
      a.numeroOrden - b.numeroOrden ||
      a.lineaId.localeCompare(b.lineaId),
  );
}

@Injectable()
export class PrismaComisiones implements ComisionesRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async tarifas(personal: ReadonlyArray<{ id: string; nombre: string }>) {
    const tarifas = await this.prisma.tarifaComision.findMany();
    const porMecanico = new Map(tarifas.map((t) => [t.mecanicoId, t]));
    return personal.map((m) => {
      const tarifa = porMecanico.get(m.id);
      return {
        ...m,
        tarifa: tarifa ? { tipo: tarifa.tipo, valor: tarifa.valor.toNumber() } : null,
      };
    });
  }

  async guardarTarifa(mecanicoId: string, tarifa: TarifaComision) {
    const tallerId = ContextoTaller.actual();
    await this.prisma.tarifaComision.upsert({
      where: { tallerId_mecanicoId: { tallerId, mecanicoId } },
      create: { tallerId, mecanicoId, ...tarifa },
      update: tarifa,
    });
  }

  async asignaciones(ordenId: string) {
    const orden = await this.prisma.orden.findUnique({
      where: { id: ordenId },
      select: {
        estado: true,
        lineas: {
          where: { tipo: 'MANO_OBRA' },
          orderBy: [{ descripcion: 'asc' }, { id: 'asc' }],
          select: { id: true, descripcion: true, mecanicoId: true },
        },
      },
    });
    return orden ? { editable: editable(orden.estado), lineas: orden.lineas } : null;
  }

  asignar(ordenId: string, lineaId: string, mecanicoId: string | null) {
    return this.prisma.$transaction(async (tx) => {
      const [orden] = await tx.$queryRaw<
        { estado: string }[]
      >`SELECT estado::text FROM orden WHERE id = ${ordenId}::uuid FOR UPDATE`;
      if (!orden) return Result.fail('NO_EXISTE' as const);
      if (!editable(orden.estado)) return Result.fail('ORDEN_CERRADA' as const);
      const { count } = await tx.lineaOrden.updateMany({
        where: { id: lineaId, ordenId, tipo: 'MANO_OBRA' },
        data: { mecanicoId },
      });
      return count === 1 ? Result.ok(undefined) : Result.fail('NO_EXISTE' as const);
    });
  }

  consultar(mes: string, mecanicoId?: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const liquidacion = await tx.liquidacionComision.findFirst({
          where: { mes: fechaUtc(`${mes}-01`) },
        });
        const movimientos = liquidacion
          ? movimientosComision.parse(liquidacion.movimientos)
          : await calcular(tx, mes);
        return {
          mes,
          liquidadoEn: liquidacion?.liquidadaEn.toISOString() ?? null,
          movimientos: mecanicoId
            ? movimientos.filter((m) => m.mecanicoId === mecanicoId)
            : movimientos,
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  liquidar(mes: string, actorId: string) {
    const mesDb = fechaUtc(`${mes}-01`);
    const tallerId = ContextoTaller.actual();
    return this.prisma.$transaction(async (tx) => {
      const movimientos = await calcular(tx, mes);
      const [fila] = await tx.liquidacionComision.createManyAndReturn({
        data: { tallerId, mes: mesDb, liquidadaPor: actorId, movimientos },
        skipDuplicates: true,
        select: { liquidadaEn: true },
      });
      return fila
        ? Result.ok({ mes, liquidadoEn: fila.liquidadaEn.toISOString(), movimientos })
        : Result.fail('LIQUIDADO' as const);
    });
  }
}
