import {
  fechaEnColombia,
  fechaUtc,
  finDelDia,
  inicioDelDia,
} from '../../../shared/domain/fecha-colombia.js';
import {
  cierreCaja,
  type AperturaCaja,
  type CajaDiaria,
  type CerrarCaja,
  type ConsultaIngresos,
  type RegistrarEgresoCaja,
  type ReabrirCaja,
} from '@tallerlab/contracts';
import { Inject, Injectable } from '@nestjs/common';
import { Prisma, type MetodoPago } from '../../../generated/prisma/client.js';
import { Result } from '../../../shared/domain/result.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import type { CajaRepositorio, ErrorCaja } from '../domain/caja-repositorio.js';
import { calcularEsperado, conciliar } from '../domain/conciliacion.js';

const nombreUsuario = { select: { nombre: true, email: true } } as const;
const detalle = {
  abiertaPor: nombreUsuario,
  egresos: { include: { registradoPor: nombreUsuario }, orderBy: { registradoEn: 'asc' } },
} satisfies Prisma.CajaDiariaInclude;
type FilaCaja = Prisma.CajaDiariaGetPayload<{ include: typeof detalle }>;
type TotalDia = { fecha: string; metodo: MetodoPago; total: number };

const nombre = (usuario: { nombre: string | null; email: string | null }) =>
  usuario.nombre ?? usuario.email ?? 'Usuario';
const diaDe = (fila: FilaCaja) => fila.fecha.toISOString().slice(0, 10);

function detalleCaja(fila: FilaCaja, pagos: readonly TotalDia[]): CajaDiaria {
  const baseEfectivo = fila.baseEfectivo.toNumber();
  const egresos = fila.egresos.map((egreso) => ({
    id: egreso.id,
    valor: egreso.valor.toNumber(),
    motivo: egreso.motivo,
    registradoPor: nombre(egreso.registradoPor),
    registradoEn: egreso.registradoEn.toISOString(),
  }));
  const cierre = fila.cierre === null ? null : cierreCaja.parse(fila.cierre);
  return {
    id: fila.id,
    fecha: diaDe(fila),
    baseEfectivo,
    abiertaPor: nombre(fila.abiertaPor),
    abiertaEn: fila.abiertaEn.toISOString(),
    esperado: cierre?.esperado ?? calcularEsperado(baseEfectivo, egresos, pagos),
    egresos,
    cierre,
  };
}

function pagosDelRango(tx: Prisma.TransactionClient, desde: string, hasta: string) {
  return tx.$queryRaw<TotalDia[]>`
    SELECT ((registrado_en AT TIME ZONE 'UTC') AT TIME ZONE 'America/Bogota')::date::text AS fecha,
           metodo, SUM(CASE WHEN tipo = 'DEVOLUCION' THEN -valor ELSE valor END)::float8 AS total
    FROM pago
    WHERE registrado_en >= ${inicioDelDia(desde)} AND registrado_en < ${finDelDia(hasta)}
    GROUP BY 1, 2`;
}

async function cargarCaja(tx: Prisma.TransactionClient, fila: FilaCaja): Promise<CajaDiaria> {
  const fecha = diaDe(fila);
  const pagos = fila.cierre === null ? await pagosDelRango(tx, fecha, fecha) : [];
  return detalleCaja(fila, pagos);
}

@Injectable()
export class PrismaCaja implements CajaRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  listar({ desde, hasta }: ConsultaIngresos): Promise<CajaDiaria[]> {
    return this.prisma.$transaction(
      async (tx) => {
        const filas = await tx.cajaDiaria.findMany({
          where: { fecha: { gte: fechaUtc(desde), lte: fechaUtc(hasta) } },
          orderBy: { fecha: 'desc' },
          include: detalle,
        });
        const abiertas = filas.filter((fila) => fila.cierre === null);
        const ultima = abiertas[0];
        const primera = abiertas.at(-1);
        const pagos =
          primera && ultima ? await pagosDelRango(tx, diaDe(primera), diaDe(ultima)) : [];
        const porFecha = new Map<string, TotalDia[]>();
        for (const pago of pagos) {
          const delDia = porFecha.get(pago.fecha);
          if (delDia) delDia.push(pago);
          else porFecha.set(pago.fecha, [pago]);
        }
        return filas.map((fila) => detalleCaja(fila, porFecha.get(diaDe(fila)) ?? []));
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  abrir(
    actorId: string,
    { fecha, baseEfectivo }: AperturaCaja,
  ): Promise<Result<CajaDiaria, ErrorCaja>> {
    if (fecha > fechaEnColombia(new Date())) return Promise.resolve(Result.fail('FECHA_FUTURA'));
    return this.prisma.$transaction(async (tx) => {
      const filas = await tx.cajaDiaria.createManyAndReturn({
        data: {
          fecha: fechaUtc(fecha),
          baseEfectivo,
          abiertaPorId: actorId,
          tallerId: ContextoTaller.actual(),
        },
        skipDuplicates: true,
        include: { abiertaPor: nombreUsuario },
      });
      const fila = filas[0];
      return fila
        ? Result.ok(await cargarCaja(tx, { ...fila, egresos: [] }))
        : Result.fail('YA_ABIERTA');
    });
  }

  egreso(id: string, actorId: string, { valor, motivo }: RegistrarEgresoCaja) {
    return this.modificar(id, async (tx, fila) => {
      if (fila.cierre !== null) return Result.fail('CERRADA');
      const egreso = await tx.egresoCaja.create({
        data: { cajaId: id, tallerId: fila.tallerId, valor, motivo, registradoPorId: actorId },
        include: { registradoPor: nombreUsuario },
      });
      return Result.ok(await cargarCaja(tx, { ...fila, egresos: [...fila.egresos, egreso] }));
    });
  }

  cerrar(id: string, actorId: string, datos: CerrarCaja) {
    return this.modificar(id, async (tx, fila) => {
      if (fila.cierre !== null) return Result.fail('CERRADA');
      const caja = await cargarCaja(tx, fila);
      const conciliacion = conciliar(caja.esperado, datos);
      if (!conciliacion.ok) return conciliacion;
      const actor = await tx.usuario.findUniqueOrThrow({
        where: { id: actorId },
        ...nombreUsuario,
      });
      const cierre = {
        ...conciliacion.value,
        usuarioId: actorId,
        por: nombre(actor),
        en: new Date().toISOString(),
      };
      await tx.cajaDiaria.update({ where: { id }, data: { cierre } });
      return Result.ok({ ...caja, cierre });
    });
  }

  reabrir(id: string, actorId: string, { motivo }: ReabrirCaja) {
    return this.modificar(id, async (tx, fila) => {
      if (fila.cierre === null) return Result.fail('ABIERTA');
      await tx.auditoria.create({
        data: {
          tallerId: fila.tallerId,
          usuarioId: actorId,
          accion: 'REABRIR_CAJA',
          entidad: 'caja_diaria',
          entidadId: id,
          datos: { motivo, fecha: diaDe(fila), cierre: fila.cierre },
        },
      });
      await tx.cajaDiaria.update({ where: { id }, data: { cierre: Prisma.DbNull } });
      return Result.ok(await cargarCaja(tx, { ...fila, cierre: null }));
    });
  }

  private modificar(
    id: string,
    ejecutar: (
      tx: Prisma.TransactionClient,
      fila: FilaCaja,
    ) => Promise<Result<CajaDiaria, ErrorCaja>>,
  ): Promise<Result<CajaDiaria, ErrorCaja>> {
    return this.prisma.$transaction(async (tx) => {
      // Cierre, egresos y reapertura se excluyen entre sí para la misma caja.
      const [visible] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM caja_diaria WHERE id = ${id}::uuid FOR UPDATE`;
      if (!visible) return Result.fail('NO_EXISTE');
      return ejecutar(
        tx,
        await tx.cajaDiaria.findUniqueOrThrow({ where: { id }, include: detalle }),
      );
    });
  }
}
