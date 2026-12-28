import { Inject, Injectable } from '@nestjs/common';
import { RELOJ, type Reloj, Result, instanteColombia } from '../../../shared/domain/index.js';
import { motivoCierre } from './dias-cerrados.js';
import { cierreFijo } from '../domain/dias-cerrados.js';
import { duracionReserva } from './duracion-reserva.js';
import { cuposDisponibles, type Intervalo } from '../domain/cupos.js';
import {
  DATOS_AGENDA,
  type DatosAgenda,
  RESERVA_REPOSITORIO,
  type ReservaRepositorio,
} from '../domain/puertos.js';

const DIA_MS = 86_400_000;

@Injectable()
export class ConsultarDisponibilidad {
  constructor(
    @Inject(DATOS_AGENDA) private readonly datos: DatosAgenda,
    @Inject(RESERVA_REPOSITORIO) private readonly reservas: ReservaRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    paqueteId: string | undefined,
    fecha: string,
  ): Promise<Result<Intervalo[], 'PAQUETE_NO_DISPONIBLE' | 'SIN_HORARIO' | 'SIN_BAHIAS'>> {
    const [duracion, horario, bahias] = await Promise.all([
      duracionReserva(this.datos, paqueteId),
      this.datos.horario(),
      this.datos.bahiasActivas(),
    ]);
    if (!duracion.ok) return duracion;
    if (!horario) return Result.fail('SIN_HORARIO');
    if (bahias.length === 0) return Result.fail('SIN_BAHIAS');
    if (await motivoCierre(this.datos, fecha)) return Result.ok([]);
    const ocupaciones = await this.reservas.ocupaciones(
      instanteColombia(fecha, '00:00'),
      instanteColombia(fecha, '23:59'),
    );
    return Result.ok(
      cuposDisponibles({
        fecha,
        horario,
        duracionMin: duracion.value,
        bahias,
        ocupaciones,
        ahora: this.reloj.ahora(),
      }),
    );
  }

  /**
   * Fechas del rango con al menos una hora libre, para pintar el calendario del mes.
   * La ruta es pública: carga horario, bahías, cierres y ocupaciones una sola vez para todo
   * el rango y calcula cada día en memoria.
   */
  async diasConCupo(
    paqueteId: string | undefined,
    desde: string,
    hasta: string,
  ): Promise<Result<string[], 'PAQUETE_NO_DISPONIBLE' | 'SIN_HORARIO' | 'SIN_BAHIAS'>> {
    const [duracion, horario, bahias, bloqueados, ocupaciones] = await Promise.all([
      duracionReserva(this.datos, paqueteId),
      this.datos.horario(),
      this.datos.bahiasActivas(),
      this.datos.diasBloqueados(desde, hasta),
      this.reservas.ocupaciones(instanteColombia(desde, '00:00'), instanteColombia(hasta, '23:59')),
    ]);
    if (!duracion.ok) return duracion;
    if (!horario) return Result.fail('SIN_HORARIO');
    if (bahias.length === 0) return Result.fail('SIN_BAHIAS');
    const ahora = this.reloj.ahora();
    const fechas: string[] = [];
    for (let t = Date.parse(desde); t <= Date.parse(hasta); t += DIA_MS) {
      fechas.push(new Date(t).toISOString().slice(0, 10));
    }
    return Result.ok(
      fechas.filter(
        (fecha) =>
          !cierreFijo(fecha) &&
          !bloqueados.has(fecha) &&
          cuposDisponibles({
            fecha,
            horario,
            duracionMin: duracion.value,
            bahias,
            ocupaciones,
            ahora,
          }).length > 0,
      ),
    );
  }
}
