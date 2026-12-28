import { Inject, Injectable } from '@nestjs/common';
import {
  esPersonal,
  instanteColombia,
  RELOJ,
  type Reloj,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import {
  RESERVA_REPOSITORIO,
  type ReservaRepositorio,
  type ReservaVista,
} from '../domain/puertos.js';
import { cerrarNoLlegaron } from './no-llegaron.js';

@Injectable()
export class ListarReservas {
  constructor(
    @Inject(RESERVA_REPOSITORIO) private readonly reservas: ReservaRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  /** El personal ve todas las del rango; el cliente solo las de sus motos. */
  async ejecutar(
    actor: UsuarioAutenticado,
    desde: string,
    hasta: string,
  ): Promise<readonly ReservaVista[]> {
    await cerrarNoLlegaron(this.reservas, this.reloj.ahora());
    return this.reservas.listar({
      desde: instanteColombia(desde, '00:00'),
      hasta: instanteColombia(hasta, '23:59'),
      ...(esPersonal(actor) ? {} : { propietarioId: actor.id }),
    });
  }
}
