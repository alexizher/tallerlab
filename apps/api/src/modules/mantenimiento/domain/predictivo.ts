/**
 * Mantenimiento predictivo. Funciones puras: el reloj entra como parámetro.
 * Un repuesto toca cambio por km o por tiempo, lo que llegue primero.
 */

const DIA_MS = 86_400_000;
/** Avisar cuando falten estos días o menos. */
export const DIAS_AVISO = 15;
/** Avisar cuando quede este porcentaje de la vida en km o menos. */
export const FRACCION_KM_AVISO = 0.1;
/** No repetir el mismo aviso antes de estos días. */
export const DIAS_SIN_REPETIR = 7;
/** Si el km de la moto tiene más de estos días, se le pide al cliente el real. */
export const DIAS_PEDIR_KM = 30;
/** Avisos de SOAT y técnico-mecánica, en días antes del vencimiento. */
export const UMBRALES_DOCUMENTO = [3, 15, 30] as const;

export interface MotoParaCalculo {
  readonly kmActual: number;
  readonly kmActualEn: Date;
  readonly kmDiario: number | null;
}

export interface Instalacion {
  readonly kmInstalacion: number;
  readonly instaladoEn: Date;
}

export interface VidaUtil {
  readonly vidaKm: number | null;
  readonly vidaDias: number | null;
}

export interface EstadoRepuesto {
  readonly kmRestantes: number | null;
  readonly diasRestantes: number | null;
  readonly avisar: boolean;
}

const diasEntre = (desde: Date, hasta: Date): number =>
  Math.floor((hasta.getTime() - desde.getTime()) / DIA_MS);

export function kmEstimado(moto: MotoParaCalculo, hoy: Date): number {
  const dias = Math.max(0, diasEntre(moto.kmActualEn, hoy));
  return Math.round(moto.kmActual + (moto.kmDiario ?? 0) * dias);
}

export function estadoRepuesto(
  moto: MotoParaCalculo,
  instalado: Instalacion,
  vida: VidaUtil,
  hoy: Date,
): EstadoRepuesto {
  const kmRestantes =
    vida.vidaKm === null ? null : instalado.kmInstalacion + vida.vidaKm - kmEstimado(moto, hoy);
  const diasPorKm =
    kmRestantes !== null && moto.kmDiario ? Math.floor(kmRestantes / moto.kmDiario) : null;
  const diasPorTiempo =
    vida.vidaDias === null ? null : vida.vidaDias - diasEntre(instalado.instaladoEn, hoy);
  const candidatos = [diasPorKm, diasPorTiempo].filter((d): d is number => d !== null);
  const diasRestantes = candidatos.length > 0 ? Math.min(...candidatos) : null;
  const avisar =
    (diasRestantes !== null && diasRestantes <= DIAS_AVISO) ||
    (kmRestantes !== null &&
      vida.vidaKm !== null &&
      kmRestantes <= vida.vidaKm * FRACCION_KM_AVISO);
  return { kmRestantes, diasRestantes, avisar };
}

/** El regreso por un servicio se avisa dos veces: una semana antes y el día que toca. */
export const UMBRALES_REGRESO = [0, 7] as const;

export function avisoDeRegreso({ diasRestantes, kmRestantes }: EstadoRepuesto): number | null {
  if (kmRestantes !== null && kmRestantes <= 0) return 0;
  if (diasRestantes === null) return null;
  return UMBRALES_REGRESO.find((u) => diasRestantes <= u) ?? null;
}

export function puedeRepetir(ultimoAviso: Date | null, hoy: Date): boolean {
  return ultimoAviso === null || diasEntre(ultimoAviso, hoy) >= DIAS_SIN_REPETIR;
}

/**
 * Toca pedir el km real cuando el anotado tiene 30 días o más y no se pidió en los últimos 30.
 * El km estimado se desvía con el tiempo: el real corrige los cálculos de mantenimiento.
 */
export function tocaPedirKm(kmActualEn: Date, ultimoPedido: Date | null, hoy: Date): boolean {
  if (diasEntre(kmActualEn, hoy) < DIAS_PEDIR_KM) return false;
  return ultimoPedido === null || diasEntre(ultimoPedido, hoy) >= DIAS_PEDIR_KM;
}

/** Día de hoy en Colombia, AAAA-MM-DD. */
export function diaColombia(fecha: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(fecha);
}

/**
 * Umbral que toca avisar para un vencimiento (30, 15 o 3 días), o null si falta más
 * de 30 días o ya venció. Si un día no corrió la tarea, el siguiente lo alcanza.
 */
export function avisoDeDocumento(vence: string, hoy: Date): number | null {
  const dias = (Date.parse(vence) - Date.parse(diaColombia(hoy))) / DIA_MS;
  if (dias < 0) return null;
  return UMBRALES_DOCUMENTO.find((u) => dias <= u) ?? null;
}
