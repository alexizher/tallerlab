import { EnviarAvisosPago } from './enviar-avisos-pago.js';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import {
  fechaColombia,
  RELOJ,
  TAREA_DIARIA_REPOSITORIO,
  type Reloj,
  type TareaDiariaRepositorio,
} from '../../../shared/domain/index.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { ListarTalleres } from '../../../shared/infrastructure/taller/listar-talleres.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import { EnviarAvisoSuscripcion } from '../application/enviar-aviso-suscripcion.js';
import {
  SERVICIO_CHECKOUT_SUSCRIPCION,
  type ServicioCheckoutSuscripcion,
} from '../domain/checkout.js';
import { HORA_COBRO } from '../domain/reglas-cobro.js';
import { EnviarRecordatorios } from './enviar-recordatorios.js';
import { ProcesarRenovacion } from './procesar-renovacion.js';

const TAREA = 'cobros';
const TAREA_AVISOS = 'avisos-suscripcion';
const REVISAR_CADA_MS = 10 * 60_000;
const AVISAR_APROBADOS_CADA_MS = 60_000;

const horaColombia = (fecha: Date): number =>
  Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Bogota',
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(fecha),
  );

@Injectable()
export class ProgramadorCobros implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ProgramadorCobros.name);
  private timer: NodeJS.Timeout | undefined;
  private timerAprobados: NodeJS.Timeout | undefined;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(TAREA_DIARIA_REPOSITORIO) private readonly tareas: TareaDiariaRepositorio,
    private readonly renovar: ProcesarRenovacion,
    private readonly avisos: EnviarAvisoSuscripcion,
    private readonly talleres: ListarTalleres,
    private readonly avisosPago: EnviarAvisosPago,
    private readonly recordatorios: EnviarRecordatorios,
    @Inject(SERVICIO_CHECKOUT_SUSCRIPCION) private readonly checkout: ServicioCheckoutSuscripcion,
  ) {}

  onApplicationBootstrap(): void {
    if (this.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.tick(), REVISAR_CADA_MS);
    void this.tick();
    this.timerAprobados = setInterval(
      () => void this.avisarAprobados(this.reloj.ahora()),
      AVISAR_APROBADOS_CADA_MS,
    );
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
    clearInterval(this.timerAprobados);
  }

  async correrSiToca(ahora: Date): Promise<boolean> {
    if (this.env.PAYMENTS_PROVIDER !== 'pagosim') return false;
    // Antes de los avisos: así el correo de esta misma corrida lleva el estado nuevo.
    await this.conciliar();
    for (const tallerId of await this.talleres.ids()) await this.avisarPagos(tallerId, ahora);
    if (horaColombia(ahora) < HORA_COBRO) return false;
    const dia = fechaColombia(ahora);
    const cobrar = await this.tareas.reclamar(TAREA, dia);
    const avisar = await this.tareas.reclamar(TAREA_AVISOS, dia);
    if (!cobrar && !avisar) return false;
    for (const tallerId of await this.talleres.ids()) {
      await ContextoTaller.ejecutar(tallerId, async () => {
        if (cobrar) await this.renovarTaller(tallerId, ahora);
        if (avisar) {
          await this.avisarTaller(tallerId, ahora);
          await this.recordarTaller(tallerId, ahora);
        }
      });
    }
    return true;
  }

  /** Quien acaba de pagar está esperando: su correo sale en cerca de un minuto. */
  async avisarAprobados(ahora: Date): Promise<void> {
    if (this.env.PAYMENTS_PROVIDER !== 'pagosim') return;
    try {
      for (const tallerId of await this.avisosPago.talleresPorAvisar(ahora))
        await this.avisarPagos(tallerId, ahora);
    } catch (error) {
      this.logger.error(
        `Avisos de pagos aprobados: ${error instanceof Error ? error.stack : String(error)}`,
      );
    }
  }

  private avisarPagos(tallerId: string, ahora: Date): Promise<void> {
    return ContextoTaller.ejecutar(tallerId, async () => {
      try {
        await this.avisosPago.ejecutar(tallerId, ahora);
      } catch (error) {
        this.logger.error(
          `Avisos de pago de ${tallerId}: ${error instanceof Error ? error.stack : String(error)}`,
        );
      }
    });
  }

  private async conciliar(): Promise<void> {
    try {
      await this.checkout.conciliarPendientes();
    } catch (error) {
      this.logger.error(
        `Revisión de pagos pendientes: ${error instanceof Error ? error.stack : String(error)}`,
      );
    }
  }

  private async renovarTaller(tallerId: string, ahora: Date): Promise<void> {
    try {
      await this.renovar.ejecutar(tallerId, ahora);
    } catch (error) {
      this.logger.error(
        `Renovación del taller ${tallerId}: ${error instanceof Error ? error.stack : String(error)}`,
      );
    }
  }

  private async avisarTaller(tallerId: string, ahora: Date): Promise<void> {
    try {
      const resultado = await this.avisos.ejecutar(tallerId, ahora);
      if (!resultado.ok && resultado.error === 'SIN_DESTINATARIO') {
        this.logger.warn(
          `Aviso de suscripción omitido para ${tallerId}: sin correo de administrador`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Aviso de suscripción del taller ${tallerId}: ${error instanceof Error ? error.stack : String(error)}`,
      );
    }
  }

  private async recordarTaller(tallerId: string, ahora: Date): Promise<void> {
    try {
      await this.recordatorios.ejecutar(tallerId, ahora);
    } catch (error) {
      this.logger.error(
        `Recordatorio de renovación del taller ${tallerId}: ${error instanceof Error ? error.stack : String(error)}`,
      );
    }
  }

  private async tick(): Promise<void> {
    try {
      await this.correrSiToca(this.reloj.ahora());
    } catch (error) {
      this.logger.error(error instanceof Error ? error.stack : String(error));
    }
  }
}
