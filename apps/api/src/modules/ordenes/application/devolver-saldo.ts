import { Inject, Injectable } from '@nestjs/common';
import type { RegistrarDevolucion, ResumenPagos } from '@tallerlab/contracts';
import { esAdmin, Result, type UsuarioAutenticado } from '../../../shared/domain/index.js';
import {
  CIERRE_REPOSITORIO,
  type CierreRepositorio,
  ORDEN_REPOSITORIO,
  type OrdenRepositorio,
  VersionDesactualizadaError,
} from '../domain/puertos.js';
import { saldoDe } from '../domain/saldo.js';
import { conReintento, REINTENTAR } from './con-reintento.js';
import { resumenDePagos } from './resumen-pagos.js';

export type ErrorDevolucion =
  | 'NO_EXISTE'
  | 'PROHIBIDO'
  | 'VALOR_INVALIDO'
  | 'SIN_SALDO_A_FAVOR'
  | 'SUPERA_SALDO_A_FAVOR'
  | 'OCUPADO';

const aCentavos = (valor: number): number => Math.round(valor * 100);

/**
 * Registro manual de la plata que mostrador devuelve al cliente cuando lo pagado por anticipado
 * supera el total. No mueve dinero por pasarela: solo deja constancia y baja el saldo a favor.
 */
@Injectable()
export class DevolverSaldo {
  constructor(
    @Inject(ORDEN_REPOSITORIO) private readonly ordenes: OrdenRepositorio,
    @Inject(CIERRE_REPOSITORIO) private readonly cierre: CierreRepositorio,
  ) {}

  /**
   * Dos devoluciones a la vez chocan por la versión de la orden: la que pierde se repite con los
   * pagos frescos y falla si ya no queda tanto a favor.
   */
  async ejecutar(
    actor: UsuarioAutenticado,
    ordenId: string,
    datos: RegistrarDevolucion,
  ): Promise<Result<ResumenPagos, ErrorDevolucion>> {
    if (!esAdmin(actor) && actor.rol !== 'RECEPCION') return Result.fail('PROHIBIDO');
    if (!Number.isFinite(datos.valor) || aCentavos(datos.valor) <= 0)
      return Result.fail('VALOR_INVALIDO');
    const valor = aCentavos(datos.valor) / 100;
    const resultado = await conReintento<void, ErrorDevolucion>(async () => {
      const orden = await this.ordenes.cargar(ordenId);
      const total = await this.cierre.total(ordenId);
      if (!orden || total === null) return Result.fail('NO_EXISTE');
      const { aFavor } = saldoDe(total, await this.cierre.pagos(ordenId));
      if (aFavor <= 0) return Result.fail('SIN_SALDO_A_FAVOR');
      if (aCentavos(valor) > aCentavos(aFavor)) return Result.fail('SUPERA_SALDO_A_FAVOR');
      try {
        await this.cierre.guardarDevolucion(orden, {
          valor,
          metodo: datos.metodo,
          nota: datos.nota ? datos.nota : null,
          registradoPor: actor.id,
        });
      } catch (error) {
        if (error instanceof VersionDesactualizadaError) return REINTENTAR;
        throw error;
      }
      return Result.ok(undefined);
    });
    if (!resultado.ok) return resultado;
    const total = await this.cierre.total(ordenId);
    if (total === null) return Result.fail('NO_EXISTE');
    return Result.ok(resumenDePagos(total, await this.cierre.pagos(ordenId)));
  }
}
