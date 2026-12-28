export const SERVICIOS = [
  'correo',
  'telegram',
  'whatsapp',
  'push',
  'turnstile',
  'pagosim',
] as const;
export type Servicio = (typeof SERVICIOS)[number];

export const esServicio = (valor: unknown): valor is Servicio =>
  SERVICIOS.some((servicio) => servicio === valor);

/** Fallos programados: las próximas `veces` peticiones a un servicio responden `estado`. */
export class Fallos {
  private readonly pendientes = new Map<Servicio, { estado: number; veces: number }>();

  programar(servicio: Servicio, estado: number, veces: number): void {
    this.pendientes.set(servicio, { estado, veces });
  }

  /** Consume un fallo y devuelve su estado HTTP, o null si el servicio responde normal. */
  consumir(servicio: Servicio): number | null {
    const fallo = this.pendientes.get(servicio);
    if (!fallo) return null;
    if (fallo.veces <= 1) this.pendientes.delete(servicio);
    else this.pendientes.set(servicio, { ...fallo, veces: fallo.veces - 1 });
    return fallo.estado;
  }

  limpiar(): void {
    this.pendientes.clear();
  }
}
