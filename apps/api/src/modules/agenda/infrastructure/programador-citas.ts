import { Inject, Injectable } from '@nestjs/common';
import {
  RELOJ,
  type Reloj,
  TAREA_DIARIA_REPOSITORIO,
  type TareaDiariaRepositorio,
} from '../../../shared/domain/index.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { ProgramadorDiario } from '../../../shared/infrastructure/programador-diario.js';
import { ListarTalleres } from '../../../shared/infrastructure/taller/listar-talleres.js';
import { RecordarCitas } from '../application/recordar-citas.js';

@Injectable()
export class ProgramadorCitas extends ProgramadorDiario {
  protected readonly tarea = 'recordar-citas';
  protected readonly horaInicio = 9;

  constructor(
    @Inject(ENV) env: Env,
    @Inject(RELOJ) reloj: Reloj,
    @Inject(TAREA_DIARIA_REPOSITORIO) tareas: TareaDiariaRepositorio,
    private readonly recordar: RecordarCitas,
    talleres: ListarTalleres,
  ) {
    super(env, reloj, tareas, talleres);
  }

  protected enTaller(ahora: Date): Promise<number> {
    return this.recordar.ejecutar(ahora);
  }
}
