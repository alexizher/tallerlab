import {
  type CambioAnotado,
  esAceiteDeMotor,
  type PiezasDeFicha,
  type RevisionDeFicha,
} from '@tallerlab/contracts';

/** Una moto que llega un poco antes ya viene por esa revisión. */
const MARGEN_KM = 500;

const enKm = (km: number) => `${km.toLocaleString('es-CO')} km`;

export interface RevisionesCercanas {
  readonly actual: RevisionDeFicha | null;
  readonly siguiente: RevisionDeFicha | null;
}

/**
 * La revisión de la tabla que corresponde a ese kilometraje y la que sigue. Pasada la última de la
 * tabla no se dice nada: el manual no llega hasta ahí.
 */
export function revisionesCercanas(
  plan: readonly RevisionDeFicha[],
  km: number,
): RevisionesCercanas {
  const vacio = { actual: null, siguiente: null };
  if (!Number.isFinite(km) || km < 0) return vacio;
  const siguiente = plan.find((r) => r.km > km + MARGEN_KM) ?? null;
  const actual = plan.findLast((r) => r.km <= km + MARGEN_KM) ?? null;
  if (!siguiente && actual && km > actual.km + MARGEN_KM) return vacio;
  return { actual, siguiente };
}

const normal = (texto: string) => texto.trim().toLowerCase();

/** El aceite de motor cuenta como la misma pieza aunque cambie la marca. */
function esLaMisma(anotado: CambioAnotado, pieza: string): boolean {
  if (esAceiteDeMotor(pieza)) return esAceiteDeMotor(anotado.descripcion);
  return `${normal(anotado.descripcion)} `.startsWith(`${normal(pieza)} `);
}

export const tocaA = ({ kmInstalacion, vidaKm }: CambioAnotado): number => kmInstalacion + vidaKm;

export const yaToca = (anotado: CambioAnotado, km: number): boolean =>
  km + MARGEN_KM >= tocaA(anotado);

const CAMBIO = /^(?:Cambiar|Reemplazar) ([^(]+)/;

/** El manual no manda sobre lo que el mecánico ya puso y anotó: esos cambios salen de su lista. */
export function sinLoAnotado(
  trabajos: readonly string[],
  anotados: readonly CambioAnotado[],
): string[] {
  return trabajos.filter((trabajo) => {
    const pieza = CAMBIO.exec(trabajo)?.[1]?.trim();
    return !pieza || !anotados.some((a) => esLaMisma(a, pieza));
  });
}

/** "Aceite 10W40 Lubrio", sin repetir la marca si ya va en el nombre. */
export function conMarca({ descripcion, marca }: CambioAnotado): string {
  return marca && !normal(descripcion).includes(normal(marca))
    ? `${descripcion} ${marca}`
    : descripcion;
}

/**
 * Texto para el cliente. Si el taller anotó esa pieza al ponerla, cuenta desde ahí; si no, vale el
 * plan de la ficha. null si no se sabe cada cuánto o todavía no le toca.
 */
export function motivoDeCambio(
  ficha: PiezasDeFicha | null,
  anotados: readonly CambioAnotado[],
  descripcion: string,
  km: number,
): string | null {
  const puesta = descripcion.trim() && anotados.find((a) => esLaMisma(a, descripcion));
  if (puesta) {
    if (!yaToca(puesta, km)) return null;
    return `Esta pieza se puso a los ${enKm(puesta.kmInstalacion)}, dura ${enKm(puesta.vidaKm)} y tu vehículo ya tiene ${enKm(km)}.`;
  }
  const vidaKm = ficha?.repuestos.find((r) => r.nombre === descripcion)?.vidaKm;
  if (!ficha || !vidaKm || km < vidaKm) return null;
  return `El plan de mantenimiento de la ${ficha.modelo} manda cambiar esta pieza cada ${enKm(vidaKm)} y tu moto tiene ${enKm(km)}.`;
}
