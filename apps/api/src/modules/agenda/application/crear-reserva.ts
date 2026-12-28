import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { OrigenReserva } from '@tallerlab/contracts';
import {
  esPersonal,
  fechaColombia,
  RELOJ,
  type Reloj,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import { motivoCierre } from './dias-cerrados.js';
import { esCupoDelHorario, respetaAnticipacion } from '../domain/cupos.js';
import {
  DATOS_AGENDA,
  type DatosAgenda,
  MotoConReservaError,
  RESERVA_REPOSITORIO,
  type ReservaRepositorio,
} from '../domain/puertos.js';
import { Reserva } from '../domain/reserva.js';
import { asignarBahia } from './asignar-bahia.js';
import { duracionReserva } from './duracion-reserva.js';
import { cerrarNoLlegaron } from './no-llegaron.js';

export type ErrorCrearReserva =
  | 'MOTO_NO_EXISTE'
  | 'PROHIBIDO'
  | 'PAQUETE_NO_DISPONIBLE'
  | 'SIN_HORARIO'
  | 'FUERA_DE_HORARIO'
  | 'DIA_CERRADO'
  | 'MUY_PRONTO'
  | 'SIN_CUPO'
  | 'MOTO_CON_RESERVA';

@Injectable()
export class CrearReserva {
  constructor(
    @Inject(DATOS_AGENDA) private readonly datos: DatosAgenda,
    @Inject(RESERVA_REPOSITORIO) private readonly reservas: ReservaRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async ejecutar(entrada: {
    actor: UsuarioAutenticado;
    motoId: string;
    paqueteId?: string | undefined;
    motivo?: string | undefined;
    inicio: Date;
    origen?: OrigenReserva | undefined;
  }): Promise<Result<string, ErrorCrearReserva>> {
    const { actor, motoId, inicio, origen = 'WEB' } = entrada;
    const paqueteId = entrada.paqueteId ?? null;
    const motivo = entrada.motivo || null;
    const moto = await this.datos.moto(motoId);
    if (!moto) return Result.fail('MOTO_NO_EXISTE');
    if (!esPersonal(actor) && moto.propietarioId !== actor.id) return Result.fail('PROHIBIDO');
    await cerrarNoLlegaron(this.reservas, this.reloj.ahora());

    const [duracion, horario, bahias] = await Promise.all([
      duracionReserva(this.datos, entrada.paqueteId),
      this.datos.horario(),
      this.datos.bahiasActivas(),
    ]);
    if (!duracion.ok) return duracion;
    const minutos = duracion.value;
    if (!horario) return Result.fail('SIN_HORARIO');
    if (!esCupoDelHorario(inicio, fechaColombia(inicio), horario, minutos)) {
      return Result.fail('FUERA_DE_HORARIO');
    }
    // El día cerrado frena al cliente; el taller puede agendar si decide abrir.
    if (!esPersonal(actor) && (await motivoCierre(this.datos, fechaColombia(inicio)))) {
      return Result.fail('DIA_CERRADO');
    }
    if (!esPersonal(actor) && !respetaAnticipacion(inicio, this.reloj.ahora())) {
      return Result.fail('MUY_PRONTO');
    }

    const fin = new Date(inicio.getTime() + minutos * 60_000);
    const ocupaciones = await this.reservas.ocupaciones(inicio, fin);
    const id = randomUUID();
    try {
      const asignada = await asignarBahia({ inicio, fin }, bahias, ocupaciones, (bahiaId) =>
        this.reservas.guardar(
          Reserva.programar(id, { motoId, paqueteId, motivo, bahiaId, inicio, fin, origen }),
          true,
        ),
      );
      return asignada ? Result.ok(id) : Result.fail('SIN_CUPO');
    } catch (error) {
      if (error instanceof MotoConReservaError) return Result.fail('MOTO_CON_RESERVA');
      throw error;
    }
  }
}
