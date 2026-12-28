import { Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import {
  fechaColombia,
  horaColombia,
  type Reloj,
  type TareaDiariaRepositorio,
} from '../domain/index.js';
import type { Env } from './config/env.js';
import { ContextoTaller } from './taller/contexto-taller.js';
import type { ListarTalleres } from './taller/listar-talleres.js';

const REVISAR_CADA_MS = 10 * 60_000;

/**
 * Cada 10 minutos mira si ya es la hora de Colombia de la tarea y si la de hoy no ha corrido.
 * La fila del día en la base evita que dos instancias la corran a la vez. Una vez reclamado el
 * día, revisa cada taller activo dentro de su propio contexto.
 */
export abstract class ProgramadorDiario implements OnApplicationBootstrap, OnApplicationShutdown {
  protected abstract readonly tarea: string;
  /** Hora de Colombia desde la que corre la tarea del día. */
  protected abstract readonly horaInicio: number;

  private readonly logger = new Logger(this.constructor.name);
  private timer: NodeJS.Timeout | undefined;

  protected constructor(
    private readonly env: Env,
    private readonly reloj: Reloj,
    private readonly tareas: TareaDiariaRepositorio,
    private readonly talleres: ListarTalleres,
  ) {}

  /** Trabajo de un taller. Devuelve cuántos avisos dejó en el outbox. */
  protected abstract enTaller(ahora: Date): Promise<number>;

  onApplicationBootstrap(): void {
    if (this.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.tick(), REVISAR_CADA_MS);
    void this.tick();
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  async correrSiToca(ahora: Date): Promise<boolean> {
    if (horaColombia(ahora) < this.horaInicio) return false;
    const dia = fechaColombia(ahora);
    if (!(await this.tareas.reclamar(this.tarea, dia))) return false;
    let avisos = 0;
    for (const tallerId of await this.talleres.ids()) {
      // Un taller que falle no deja sin revisión a los demás: el día ya está reclamado.
      try {
        avisos += await ContextoTaller.ejecutar(tallerId, () => this.enTaller(ahora));
      } catch (error) {
        this.logger.error(
          `Tarea ${this.tarea} del taller ${tallerId}: ${error instanceof Error ? error.stack : String(error)}`,
        );
      }
    }
    this.logger.log(`Tarea ${this.tarea} del ${dia}: ${avisos} avisos`);
    return true;
  }

  private async tick(): Promise<void> {
    try {
      await this.correrSiToca(this.reloj.ahora());
    } catch (error) {
      this.logger.error(error instanceof Error ? error.stack : String(error));
    }
  }
}
