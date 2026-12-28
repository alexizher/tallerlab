import { Inject, Injectable } from '@nestjs/common';
import type { AccionOrden } from '@tallerlab/contracts';
import { esPersonal, Result, type UsuarioAutenticado } from '../../../shared/domain/index.js';
import type { TransicionInvalida } from '../domain/estados-orden.js';
import {
  ORDEN_REPOSITORIO,
  type OrdenRepositorio,
  VersionDesactualizadaError,
} from '../domain/puertos.js';

export type ErrorCambioEstado =
  'NO_EXISTE' | 'PROHIBIDO' | 'VERSION_DESACTUALIZADA' | TransicionInvalida;

/** Cancelar una orden afecta al cliente y al cobro: solo administración y recepción. */
const SOLO_MOSTRADOR: readonly AccionOrden[] = ['CANCELAR'];

@Injectable()
export class CambiarEstadoOrden {
  constructor(@Inject(ORDEN_REPOSITORIO) private readonly ordenes: OrdenRepositorio) {}

  async ejecutar(entrada: {
    actor: UsuarioAutenticado;
    ordenId: string;
    accion: AccionOrden;
    version: number;
  }): Promise<Result<void, ErrorCambioEstado>> {
    const { actor, accion } = entrada;
    if (!esPersonal(actor)) return Result.fail('PROHIBIDO');
    if (SOLO_MOSTRADOR.includes(accion) && actor.rol === 'MECANICO')
      return Result.fail('PROHIBIDO');

    const orden = await this.ordenes.cargar(entrada.ordenId);
    if (!orden) return Result.fail('NO_EXISTE');
    if (!orden.permiteA(actor)) return Result.fail('PROHIBIDO');
    if (orden.version !== entrada.version) return Result.fail('VERSION_DESACTUALIZADA');

    const resultado = orden.ejecutar(accion, actor);
    if (!resultado.ok) return resultado;
    try {
      await this.ordenes.guardarCambios(orden);
      return Result.ok(undefined);
    } catch (error) {
      if (error instanceof VersionDesactualizadaError) return Result.fail('VERSION_DESACTUALIZADA');
      throw error;
    }
  }
}
