import { Inject, Injectable } from '@nestjs/common';
import { fechaColombia } from '../../../shared/domain/hora-colombia.js';
import { MAX_DIAS_BUSQUEDA, proximoDiaAbierto, sumarDias } from '../domain/proximo-dia-abierto.js';
import { DATOS_AGENDA, type DatosAgenda } from '../domain/puertos.js';

/** Primer día que el taller atiende desde un instante, según su horario y sus días cerrados. */
@Injectable()
export class ProximoDiaAbierto {
  constructor(@Inject(DATOS_AGENDA) private readonly datos: DatosAgenda) {}

  async desde(instante: Date): Promise<string | null> {
    const primera = fechaColombia(instante);
    const [horario, bloqueados] = await Promise.all([
      this.datos.horario(),
      this.datos.diasBloqueados(primera, sumarDias(primera, MAX_DIAS_BUSQUEDA)),
    ]);
    return proximoDiaAbierto(instante, horario, bloqueados);
  }
}
