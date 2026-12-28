import { Inject, Injectable } from '@nestjs/common';
import type {
  EncuestaPorEnlace,
  EncuestaRespondida,
  RespuestaEncuesta,
} from '@tallerlab/contracts';
import {
  RELOJ,
  type Reloj,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import { Encuesta, type ErrorEncuesta } from '../domain/encuesta.js';
import type { NombreEstado } from '../domain/estados-orden.js';
import {
  CALIFICACIONES_REPOSITORIO,
  type CalificacionesRepositorio,
  EncuestaYaRespondidaError,
  ORDEN_REPOSITORIO,
  type OrdenRepositorio,
} from '../domain/puertos.js';

export type ErrorResponderEncuesta = 'NO_EXISTE' | 'PROHIBIDO' | 'YA_RESPONDIDA' | ErrorEncuesta;

/**
 * El dueño de la moto califica la orden entregada, con su cuenta o con el enlace que recibió.
 * Puede no hacerlo nunca.
 */
@Injectable()
export class ResponderEncuesta {
  constructor(
    @Inject(ORDEN_REPOSITORIO) private readonly ordenes: OrdenRepositorio,
    @Inject(CALIFICACIONES_REPOSITORIO) private readonly calificaciones: CalificacionesRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    actor: UsuarioAutenticado,
    ordenId: string,
    respuesta: RespuestaEncuesta,
  ): Promise<Result<void, ErrorResponderEncuesta>> {
    const orden = await this.ordenes.resumen(ordenId);
    if (!orden) return Result.fail('NO_EXISTE');
    if (orden.propietarioId !== actor.id) return Result.fail('PROHIBIDO');
    if (orden.encuesta) return Result.fail('YA_RESPONDIDA');
    return this.guardar(ordenId, orden.estado, respuesta);
  }

  async abrirEnlace(token: string): Promise<Result<EncuestaPorEnlace, 'NO_EXISTE'>> {
    const orden = await this.calificaciones.porCalificar(token, this.reloj.ahora());
    return orden ? Result.ok({ vehiculo: orden.vehiculo }) : Result.fail('NO_EXISTE');
  }

  /** La invitación a reseñar no depende de las estrellas: Google prohíbe elegir a quién se invita. */
  async porEnlace(
    token: string,
    respuesta: RespuestaEncuesta,
  ): Promise<Result<EncuestaRespondida, ErrorResponderEncuesta>> {
    const orden = await this.calificaciones.porCalificar(token, this.reloj.ahora());
    if (!orden) return Result.fail('NO_EXISTE');
    const guardada = await this.guardar(orden.ordenId, orden.estado, respuesta);
    if (!guardada.ok) return guardada;
    return Result.ok({ resenaUrl: await this.calificaciones.resenaUrl() });
  }

  private async guardar(
    ordenId: string,
    estado: NombreEstado,
    respuesta: RespuestaEncuesta,
  ): Promise<Result<void, 'YA_RESPONDIDA' | ErrorEncuesta>> {
    const encuesta = Encuesta.responder(estado, respuesta.estrellas, respuesta.comentario ?? null);
    if (!encuesta.ok) return encuesta;
    try {
      await this.ordenes.guardarEncuesta(ordenId, encuesta.value);
      return Result.ok(undefined);
    } catch (error) {
      if (error instanceof EncuestaYaRespondidaError) return Result.fail('YA_RESPONDIDA');
      throw error;
    }
  }
}
