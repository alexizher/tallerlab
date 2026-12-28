import { Inject, Injectable } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../shared/domain/index.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { ProgramadorDiario } from '../../../shared/infrastructure/programador-diario.js';
import { ListarTalleres } from '../../../shared/infrastructure/taller/listar-talleres.js';
import { RevisarMantenimiento } from '../application/revisar-mantenimiento.js';
import { TAREA_DIARIA_REPOSITORIO, type TareaDiariaRepositorio } from '../domain/puertos.js';

@Injectable()
export class ProgramadorMantenimiento extends ProgramadorDiario {
  protected readonly tarea = 'mantenimiento';
  protected readonly horaInicio = 7;

  constructor(
    @Inject(ENV) env: Env,
    @Inject(RELOJ) reloj: Reloj,
    @Inject(TAREA_DIARIA_REPOSITORIO) tareas: TareaDiariaRepositorio,
    private readonly revisar: RevisarMantenimiento,
    talleres: ListarTalleres,
  ) {
    super(env, reloj, tareas, talleres);
  }

  protected enTaller(ahora: Date): Promise<number> {
    return this.revisar.ejecutar(ahora);
  }
}
