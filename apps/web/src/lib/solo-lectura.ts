type Oyente = () => void;

let soloLectura = false;
const oyentes = new Set<Oyente>();

/** La API respondió TALLER_SOLO_LECTURA: la banda de pago queda visible. */
export function avisarSoloLectura(): void {
  if (soloLectura) return;
  soloLectura = true;
  for (const oyente of oyentes) oyente();
}

export function estaEnSoloLectura(): boolean {
  return soloLectura;
}

export function suscribirSoloLectura(oyente: Oyente): () => void {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}
