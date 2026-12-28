import { Inject, Injectable } from '@nestjs/common';
import type { ReciboOrden } from '@tallerlab/contracts';
import { Result, type UsuarioAutenticado } from '../../../shared/domain/index.js';
import {
  ENLACES_DE_ORDENES,
  RECIBO_REPOSITORIO,
  type EnlacesDeOrdenes,
  type ReciboRepositorio,
} from '../domain/puertos.js';
import { ConsultarOrden } from './consultar-orden.js';

type ErrorRecibo = 'NO_EXISTE' | 'PROHIBIDO';

/** El recibo existe solo cuando la orden ya se entregó. */
@Injectable()
export class ConsultarRecibo {
  constructor(
    @Inject(RECIBO_REPOSITORIO) private readonly recibos: ReciboRepositorio,
    @Inject(ENLACES_DE_ORDENES) private readonly enlaces: EnlacesDeOrdenes,
    private readonly consultar: ConsultarOrden,
  ) {}

  /** Mismo acceso que la orden: el personal del taller o el dueño de la moto. */
  async paraUsuario(
    actor: UsuarioAutenticado,
    ordenId: string,
  ): Promise<Result<ReciboOrden, ErrorRecibo>> {
    const resumen = await this.consultar.resumen(actor, ordenId);
    if (!resumen.ok) return resumen;
    if (resumen.value.estado !== 'ENTREGADA') return Result.fail('NO_EXISTE');
    const recibo = await this.recibos.armar(ordenId);
    return recibo ? Result.ok(recibo) : Result.fail('NO_EXISTE');
  }

  /** Con el enlace de la moto el dueño ve sus recibos sin cuenta. */
  async porEnlace(token: string, numero: number): Promise<Result<ReciboOrden, ErrorRecibo>> {
    const orden = await this.enlaces.ordenPorNumero(token, numero);
    if (!orden) return Result.fail('NO_EXISTE');
    const dueno: UsuarioAutenticado = {
      id: orden.propietarioId,
      rol: 'CLIENTE',
      tallerId: orden.tallerId,
    };
    return this.paraUsuario(dueno, orden.ordenId);
  }
}
