import { Inject, Injectable } from '@nestjs/common';
import {
  esAdmin,
  esPersonal,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import { RepuestoAprobado, RepuestoRechazado } from '../domain/propuesta.js';
import {
  ORDEN_REPOSITORIO,
  type OrdenRepositorio,
  PROPUESTA_REPOSITORIO,
  type PropuestaRepositorio,
  PropuestaYaResueltaError,
  VersionDesactualizadaError,
} from '../domain/puertos.js';
import { avanzarSiNoQuedanPendientes } from './avanzar-orden.js';
import { conReintento, REINTENTAR } from './con-reintento.js';

export type ErrorDecision = 'NO_EXISTE' | 'PROHIBIDO' | 'YA_RESUELTA' | 'PRECIO_CAMBIO' | 'OCUPADO';

/**
 * El cliente (o recepción por teléfono) aprueba o rechaza una propuesta.
 * Si la propuesta exige pago anticipado, aprobarla la deja esperando el pago. Cuando ya no queda nada pendiente, la orden sigue: a reparar si hay stock
 * de todo lo aprobado, o a esperar el repuesto.
 */
@Injectable()
export class ResolverPropuesta {
  constructor(
    @Inject(ORDEN_REPOSITORIO) private readonly ordenes: OrdenRepositorio,
    @Inject(PROPUESTA_REPOSITORIO) private readonly propuestas: PropuestaRepositorio,
  ) {}

  async ejecutar(
    actor: UsuarioAutenticado,
    propuestaId: string,
    aprobar: boolean,
    porEnlace = false,
    totalVisto?: number,
  ): Promise<Result<void, ErrorDecision>> {
    return conReintento(() => this.intentar(actor, propuestaId, aprobar, porEnlace, totalVisto));
  }

  private async intentar(
    actor: UsuarioAutenticado,
    propuestaId: string,
    aprobar: boolean,
    porEnlace: boolean,
    totalVisto: number | undefined,
  ): Promise<Result<void, ErrorDecision> | typeof REINTENTAR> {
    const encontrada = await this.propuestas.buscar(propuestaId);
    if (!encontrada) return Result.fail('NO_EXISTE');
    // El mecánico propone; decide el dueño, o recepción si el cliente aprueba por teléfono.
    const puedeDecidir = esPersonal(actor)
      ? esAdmin(actor) || actor.rol === 'RECEPCION'
      : encontrada.propietarioId === actor.id;
    if (!puedeDecidir) return Result.fail('PROHIBIDO');

    if (
      encontrada.propuesta.datos.estado === 'PENDIENTE' &&
      aprobar &&
      totalVisto !== undefined &&
      Math.abs(encontrada.propuesta.total - totalVisto) >= 0.01
    ) {
      return Result.fail('PRECIO_CAMBIO');
    }

    const resuelta = encontrada.propuesta.resolver(aprobar);
    if (!resuelta.ok) return Result.fail('YA_RESUELTA');
    const propuesta = resuelta.value;
    const ordenId = propuesta.datos.ordenId;
    const orden = await this.ordenes.cargar(ordenId);
    if (!orden) return Result.fail('NO_EXISTE');

    // Con pago anticipado no hay evento ni línea hasta confirmar el pago, y la orden no avanza.
    const esperaPago = propuesta.esperaPago;
    if (!esperaPago) {
      orden.registrar(
        aprobar
          ? new RepuestoAprobado(ordenId, {
              propuestaId,
              repuestoId: propuesta.datos.repuestoId,
              cantidad: propuesta.datos.cantidad,
            })
          : new RepuestoRechazado(ordenId, { propuestaId }),
      );
    }

    if (!esperaPago) await avanzarSiNoQuedanPendientes(this.propuestas, orden, propuesta, actor.id);

    try {
      await this.propuestas.guardarResolucion(orden, propuesta, actor.id, porEnlace);
      return Result.ok(undefined);
    } catch (error) {
      if (error instanceof PropuestaYaResueltaError) return Result.fail('YA_RESUELTA');
      if (error instanceof VersionDesactualizadaError) return REINTENTAR;
      throw error;
    }
  }
}
