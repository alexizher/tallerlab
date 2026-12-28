import { Inject, Injectable } from '@nestjs/common';
import {
  esPersonal,
  fechaColombia,
  RELOJ,
  type Reloj,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import { motivoCierre } from './dias-cerrados.js';
import { esCupoDelHorario } from '../domain/cupos.js';
import {
  DATOS_AGENDA,
  type DatosAgenda,
  RESERVA_REPOSITORIO,
  type ReservaRepositorio,
} from '../domain/puertos.js';
import type { ErrorCambioReserva } from '../domain/reserva.js';
import { asignarBahia } from './asignar-bahia.js';

export type ErrorAccesoReserva = 'NO_EXISTE' | 'PROHIBIDO';

@Injectable()
export class CambiarReserva {
  constructor(
    @Inject(DATOS_AGENDA) private readonly datos: DatosAgenda,
    @Inject(RESERVA_REPOSITORIO) private readonly reservas: ReservaRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async cancelar(
    actor: UsuarioAutenticado,
    id: string,
  ): Promise<Result<void, ErrorAccesoReserva | ErrorCambioReserva>> {
    const encontrada = await this.cargar(actor, id);
    if (!encontrada.ok) return encontrada;
    const { reserva } = encontrada.value;
    const resultado = reserva.cancelar(actor, this.reloj.ahora());
    if (!resultado.ok) return resultado;
    await this.reservas.guardar(reserva, false);
    return Result.ok(undefined);
  }

  async confirmar(
    actor: UsuarioAutenticado,
    id: string,
    inicioVisto: Date,
  ): Promise<Result<void, ErrorAccesoReserva | 'NO_ESTA_ACTIVA'>> {
    const encontrada = await this.cargar(actor, id);
    if (!encontrada.ok) return encontrada;
    const ahora = this.reloj.ahora();
    const confirmada =
      inicioVisto > ahora && (await this.reservas.confirmar(id, inicioVisto, ahora));
    return confirmada ? Result.ok(undefined) : Result.fail('NO_ESTA_ACTIVA');
  }

  async reprogramar(
    actor: UsuarioAutenticado,
    id: string,
    inicio: Date,
  ): Promise<
    Result<
      void,
      | ErrorAccesoReserva
      | ErrorCambioReserva
      | 'FUERA_DE_HORARIO'
      | 'DIA_CERRADO'
      | 'SIN_CUPO'
      | 'SIN_HORARIO'
    >
  > {
    const encontrada = await this.cargar(actor, id);
    if (!encontrada.ok) return encontrada;
    const actual = encontrada.value;
    const duracionMs = actual.fin.getTime() - actual.inicio.getTime();
    const fin = new Date(inicio.getTime() + duracionMs);
    const [horario, bahias] = await Promise.all([this.datos.horario(), this.datos.bahiasActivas()]);
    if (!horario) return Result.fail('SIN_HORARIO');
    if (!esCupoDelHorario(inicio, fechaColombia(inicio), horario, duracionMs / 60_000)) {
      return Result.fail('FUERA_DE_HORARIO');
    }
    // El día cerrado frena al cliente; el taller puede agendar si decide abrir.
    if (!esPersonal(actor) && (await motivoCierre(this.datos, fechaColombia(inicio)))) {
      return Result.fail('DIA_CERRADO');
    }
    const ahora = this.reloj.ahora();
    const permitido = actual.reserva.reprogramar(
      actor,
      { inicio, fin, bahiaId: actual.bahiaId },
      ahora,
    );
    if (!permitido.ok) return permitido;

    const ocupaciones = await this.reservas.ocupaciones(inicio, fin, id);
    const asignada = await asignarBahia({ inicio, fin }, bahias, ocupaciones, async (bahiaId) => {
      const intento = (await this.reservas.buscar(id))!.reserva;
      intento.reprogramar(actor, { inicio, fin, bahiaId }, ahora);
      await this.reservas.guardar(intento, false);
    });
    return asignada ? Result.ok(undefined) : Result.fail('SIN_CUPO');
  }

  private async cargar(actor: UsuarioAutenticado, id: string) {
    const encontrada = await this.reservas.buscar(id);
    if (!encontrada) return Result.fail('NO_EXISTE' as const);
    if (!esPersonal(actor) && encontrada.propietarioId !== actor.id) {
      return Result.fail('PROHIBIDO' as const);
    }
    return Result.ok(encontrada);
  }
}
