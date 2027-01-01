import type { ReciboOrden } from '@tallerlab/contracts';

export const ANCHOS_TIRILLA = [58, 80] as const;
export type AnchoTirilla = (typeof ANCHOS_TIRILLA)[number];

type Pago = ReciboOrden['pagos'][number];

const MEDIO: Record<Pago['metodo'], string> = {
  EFECTIVO: 'Efectivo',
  BREB: 'Bre-B',
  TARJETA: 'Tarjeta',
  OTRO: 'Otro medio',
  TRANSFERENCIA: 'Transferencia bancaria',
};

const CONCEPTO: Record<Pago['tipo'], string> = {
  ABONO_RECEPCION: 'Abono al recibir',
  ANTICIPO_PROPUESTA: 'Anticipo de repuesto',
  CIERRE: 'Pago al entregar',
  DEVOLUCION: 'Devolución al cliente',
};

/** Bre-B: la referencia si mostrador la anotó; si no, avisa que hay comprobante. */
export function textoMedio(pago: Pick<Pago, 'metodo' | 'conComprobante' | 'referencia'>): string {
  if (pago.metodo === 'BREB' && pago.referencia) return `Bre-B, referencia ${pago.referencia}`;
  if (pago.metodo === 'BREB' && pago.conComprobante) return 'Bre-B (comprobante adjunto)';
  return MEDIO[pago.metodo];
}

export function textoConcepto(tipo: Pago['tipo']): string {
  return CONCEPTO[tipo];
}

const fechaHoraBogota = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function fechaYHora(iso: string): string {
  return fechaHoraBogota.format(new Date(iso));
}

const diaCompleto = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** Día AAAA-MM-DD de una columna de fecha, sin correrlo por la zona horaria. */
export function diaEnPalabras(dia: string): string {
  return diaCompleto.format(new Date(`${dia}T00:00:00Z`));
}

/** Regla de impresión para la tirilla: el ancho del papel y sin márgenes de página. */
export function reglaDePagina(ancho: AnchoTirilla): string {
  return `@page { size: ${ancho}mm auto; margin: 2mm; }`;
}
