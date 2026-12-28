import type {
  MEDIOS_RECEPCION,
  METODOS_DEVOLUCION,
  METODOS_PAGO,
  RegistrarDevolucion,
  ResumenPagos,
} from '@tallerlab/contracts';
import { formatoPesos } from './formato';

type Metodo = (typeof METODOS_PAGO)[number];

export const NOMBRE_METODO: Record<Metodo, string> = {
  BREB: 'Transferencia (Bre-B)',
  TARJETA: 'Tarjeta',
  EFECTIVO: 'Efectivo',
  OTRO: 'Otro medio',
  TRANSFERENCIA: 'Transferencia bancaria',
};

/** Medios con los que mostrador cobra el saldo al cierre. */
export const MEDIOS_CIERRE = [
  'BREB',
  'TRANSFERENCIA',
  'TARJETA',
  'EFECTIVO',
] as const satisfies readonly Metodo[];

/** Con saldo cero no hay nada que cobrar: se marca pagada sin medio ni comprobante. */
export function sinSaldo(resumen: Pick<ResumenPagos, 'saldo'>): boolean {
  return resumen.saldo <= 0;
}

export function textoBotonCobro(resumen: Pick<ResumenPagos, 'saldo'>): string {
  return sinSaldo(resumen) ? 'Marcar pagada' : `Registrar pago de ${formatoPesos(resumen.saldo)}`;
}

/**
 * La línea "Pagada con…" de una orden pagada. Sale de los pagos y no del resumen de la
 * orden, que trae `pago = null` cuando los anticipos cubrieron todo.
 */
export function textoPagada(resumen: ResumenPagos): string {
  const cierre = resumen.pagos.find((p) => p.tipo === 'CIERRE');
  if (cierre) return `Pagada con ${NOMBRE_METODO[cierre.metodo]}: ${formatoPesos(cierre.valor)}.`;
  return `Pagada con anticipos: ${formatoPesos(resumen.pagado)}.`;
}

type MedioRecepcion = (typeof MEDIOS_RECEPCION)[number];

export interface PagoRecepcion {
  readonly medioPrevisto: MedioRecepcion | null;
  /** Lo que escribió recepción; vacío si no deja anticipo. */
  readonly anticipo: string;
  readonly metodoAnticipo: MedioRecepcion;
}

/** Lo que la recepción agrega al cuerpo: el medio previsto y el anticipo, si lo hay. */
export function cuerpoPagoRecepcion(pago: PagoRecepcion): {
  medioPrevisto?: MedioRecepcion;
  anticipo?: { valor: number; metodo: MedioRecepcion };
} {
  const valor = Number(pago.anticipo.trim());
  return {
    ...(pago.medioPrevisto ? { medioPrevisto: pago.medioPrevisto } : {}),
    ...(Number.isFinite(valor) && valor > 0
      ? { anticipo: { valor: Math.round(valor * 100) / 100, metodo: pago.metodoAnticipo } }
      : {}),
  };
}

export type MedioDevolucion = (typeof METODOS_DEVOLUCION)[number];

/** Cuerpo de la devolución, o null si el valor escrito no es un número mayor que cero. */
export function cuerpoDevolucion(
  valor: string,
  metodo: MedioDevolucion,
  nota: string,
): RegistrarDevolucion | null {
  const numero = Number(valor.trim());
  if (!Number.isFinite(numero) || Math.round(numero * 100) <= 0) return null;
  const texto = nota.trim();
  return {
    valor: Math.round(numero * 100) / 100,
    metodo,
    ...(texto ? { nota: texto } : {}),
  };
}
