import { Inject, Injectable } from '@nestjs/common';
import { fechaColombia, instanteColombia } from '../../../shared/domain/index.js';
import { RESERVA_REPOSITORIO, type ReservaRepositorio } from '../domain/puertos.js';

const DIA_MS = 86_400_000;

/** Tarea diaria: deja en el outbox un recordatorio por cada cita activa de mañana. */
@Injectable()
export class RecordarCitas {
  constructor(@Inject(RESERVA_REPOSITORIO) private readonly reservas: ReservaRepositorio) {}

  ejecutar(ahora: Date): Promise<number> {
    const manana = fechaColombia(new Date(ahora.getTime() + DIA_MS));
    const desde = instanteColombia(manana, '00:00');
    return this.reservas.programarRecordatorios(desde, new Date(desde.getTime() + DIA_MS));
  }
}
