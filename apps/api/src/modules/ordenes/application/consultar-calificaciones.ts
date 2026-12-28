import { Inject, Injectable } from '@nestjs/common';
import type { ConsultaCalificaciones, ResumenCalificaciones } from '@tallerlab/contracts';
import { finDelDia, inicioDelDia } from '../../../shared/domain/fecha-colombia.js';
import { CALIFICACIONES_REPOSITORIO, type CalificacionesRepositorio } from '../domain/puertos.js';

@Injectable()
export class ConsultarCalificaciones {
  constructor(
    @Inject(CALIFICACIONES_REPOSITORIO) private readonly calificaciones: CalificacionesRepositorio,
  ) {}

  /** Calificaciones recibidas en el rango, por día de Colombia. */
  ejecutar({ desde, hasta }: ConsultaCalificaciones): Promise<ResumenCalificaciones> {
    return this.calificaciones.resumen(inicioDelDia(desde), finDelDia(hasta));
  }
}
