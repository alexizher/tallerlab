import { Inject, Injectable } from '@nestjs/common';
import {
  RELOJ,
  type Reloj,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import type { Orden } from '../domain/orden.js';
import type { Propuesta } from '../domain/propuesta.js';
import {
  ORDEN_REPOSITORIO,
  type OrdenRepositorio,
  PROPUESTA_REPOSITORIO,
  type PropuestaRepositorio,
  VersionDesactualizadaError,
} from '../domain/puertos.js';
import { estaTodo } from './avanzar-orden.js';
import { conReintento, REINTENTAR } from './con-reintento.js';
import { CERRADAS } from './corregir-propuesta.js';

export type ErrorRecibirPieza =
  | 'NO_EXISTE'
  | 'ORDEN_CERRADA'
  | 'NO_LA_TRAE_EL_CLIENTE'
  | 'YA_RESUELTA'
  | 'PIEZA_YA_RECIBIDA'
  | 'OCUPADO';

/** Mostrador recibe la pieza del cliente. Si no falta otra, la orden vuelve a reparación. */
@Injectable()
export class RecibirPiezaCliente {
  constructor(
    @Inject(ORDEN_REPOSITORIO) private readonly ordenes: OrdenRepositorio,
    @Inject(PROPUESTA_REPOSITORIO) private readonly propuestas: PropuestaRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  ejecutar(
    actor: UsuarioAutenticado,
    propuestaId: string,
  ): Promise<Result<void, ErrorRecibirPieza>> {
    return conReintento(() => this.intentar(actor, propuestaId));
  }

  private async intentar(
    actor: UsuarioAutenticado,
    propuestaId: string,
  ): Promise<Result<void, ErrorRecibirPieza> | typeof REINTENTAR> {
    const encontrada = await this.propuestas.buscar(propuestaId);
    const orden = encontrada && (await this.ordenes.cargar(encontrada.propuesta.datos.ordenId));
    if (!orden) return Result.fail('NO_EXISTE');
    if (CERRADAS.has(orden.estado)) return Result.fail('ORDEN_CERRADA');
    const recibida = encontrada.propuesta.recibirPieza(actor.id, this.reloj.ahora());
    if (!recibida.ok) return recibida;

    await this.reanudar(orden, recibida.value, actor);
    try {
      await this.propuestas.guardarPiezaRecibida(orden, recibida.value);
      return Result.ok(undefined);
    } catch (error) {
      if (error instanceof VersionDesactualizadaError) return REINTENTAR;
      throw error;
    }
  }

  private async reanudar(orden: Orden, recibida: Propuesta, actor: UsuarioAutenticado) {
    if (orden.estado !== 'ESPERANDO_REPUESTO') return;
    const aprobadas = (await this.propuestas.aprobadasDeLaRonda(orden.id)).map((p) =>
      p.datos.id === recibida.datos.id ? recibida : p,
    );
    if (await estaTodo(this.propuestas, aprobadas)) orden.ejecutar('INICIAR_REPARACION', actor);
  }
}
