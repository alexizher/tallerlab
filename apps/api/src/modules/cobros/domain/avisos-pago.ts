export type TipoAvisoPago = 'FALLO' | 'PENDIENTE' | 'ABANDONADO' | 'APROBADO';
/** Cobros más viejos no generan avisos: evita avisar por el historial al desplegar. */
export const VENTANA_AVISOS_MS = 7 * 24 * 60 * 60_000;
export const ESPERA_ABANDONO_MS = 2 * 60 * 60_000;

export function avisosDePago(
  estado: string,
  confirmado: boolean,
  creadoEn: Date,
  ahora: Date,
  enviados: readonly string[] = [],
): TipoAvisoPago[] {
  if (estado === 'RECHAZADO' || estado === 'FALLIDO')
    return enviados.includes('FALLO') ? [] : ['FALLO'];
  if (estado === 'APROBADO') return enviados.includes('APROBADO') ? [] : ['APROBADO'];
  if (estado !== 'PENDIENTE') return [];
  // Con confirmación de la pasarela el pago está en curso: solo PENDIENTE. Sin ella, el checkout
  // quedó a medias y se recuerda una vez pasada la espera.
  const tipo: TipoAvisoPago | null = confirmado
    ? 'PENDIENTE'
    : ahora.getTime() - creadoEn.getTime() >= ESPERA_ABANDONO_MS
      ? 'ABANDONADO'
      : null;
  return tipo && !enviados.includes(tipo) ? [tipo] : [];
}
