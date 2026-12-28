export type Canal = 'correo' | 'telegram' | 'whatsapp' | 'push';

export interface MensajeCapturado {
  readonly id: number;
  readonly canal: Canal;
  readonly para: string;
  readonly asunto: string;
  readonly texto: string;
  readonly recibidoEn: string;
  /** Lo que mandó la aplicación, sin cambios. */
  readonly original: unknown;
}

/** Tope en memoria: una suite larga no debe agotar el proceso. */
const MAXIMO_MENSAJES = 1_000;

/** Guarda en memoria lo que en un sistema real saldría hacia una persona. */
export class Bandeja {
  private mensajes: readonly MensajeCapturado[] = [];
  private siguiente = 1;

  guardar(datos: Omit<MensajeCapturado, 'id' | 'recibidoEn'>): MensajeCapturado {
    const mensaje = { ...datos, id: this.siguiente++, recibidoEn: new Date().toISOString() };
    this.mensajes = [mensaje, ...this.mensajes].slice(0, MAXIMO_MENSAJES);
    return mensaje;
  }

  /** Del más reciente al más antiguo. */
  buscar(
    filtro: { canal?: string | null; para?: string | null } = {},
  ): readonly MensajeCapturado[] {
    return this.mensajes.filter(
      (m) =>
        (!filtro.canal || m.canal === filtro.canal) &&
        (!filtro.para || m.para.toLowerCase() === filtro.para.toLowerCase()),
    );
  }

  vaciar(): void {
    this.mensajes = [];
  }
}
