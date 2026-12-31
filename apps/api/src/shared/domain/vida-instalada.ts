const DIA = 86_400_000;
export type UnidadVida = 'DIAS' | 'MESES' | 'ANIOS';

export function diasVida(desde: Date, cantidad: number | null, unidad: UnidadVida): number | null {
  if (cantidad === null) return null;
  if (unidad === 'DIAS') return cantidad;
  const fin = new Date(desde);
  const meses = cantidad * (unidad === 'ANIOS' ? 12 : 1);
  const dia = fin.getUTCDate();
  fin.setUTCDate(1);
  fin.setUTCMonth(fin.getUTCMonth() + meses);
  const ultimo = new Date(Date.UTC(fin.getUTCFullYear(), fin.getUTCMonth() + 1, 0)).getUTCDate();
  fin.setUTCDate(Math.min(dia, ultimo));
  return Math.round((fin.getTime() - desde.getTime()) / DIA);
}

export function promedioVisitas(
  visitas: readonly { kmIngreso: number; creadaEn: Date }[],
): number | null {
  const [actual, anterior] = visitas;
  if (!actual || !anterior) return null;
  const dias = (actual.creadaEn.getTime() - anterior.creadaEn.getTime()) / DIA;
  if (dias < 1 || actual.kmIngreso < anterior.kmIngreso) return null;
  return Math.round(((actual.kmIngreso - anterior.kmIngreso) / dias) * 100) / 100;
}

export interface VidaInstalada {
  readonly kmInstalacion: number;
  readonly instaladoEn: Date;
  readonly vidaKm: number | null;
  readonly vidaTiempo: number | null;
  readonly vidaUnidad: UnidadVida;
}

const UNIDADES = {
  DIAS: ['día', 'días'],
  MESES: ['mes', 'meses'],
  ANIOS: ['año', 'años'],
} as const;

const enTiempo = (cantidad: number, unidad: UnidadVida): string =>
  `en ${cantidad} ${UNIDADES[unidad][cantidad === 1 ? 0 : 1]}`;

/** "Alineación: vuelve en 45 días, sin costo". null si no se dejó dicho cuándo volver. */
export function cuandoVuelve(
  servicio: string,
  i: Pick<VidaInstalada, 'kmInstalacion' | 'vidaKm' | 'vidaTiempo' | 'vidaUnidad'>,
  sinCosto: boolean,
): string | null {
  const partes = [
    i.vidaTiempo !== null && enTiempo(i.vidaTiempo, i.vidaUnidad),
    i.vidaKm !== null && `a los ${(i.kmInstalacion + i.vidaKm).toLocaleString('es-CO')} km`,
  ].filter((p): p is string => Boolean(p));
  if (partes.length === 0) return null;
  const plazo = partes.join(' o ') + (partes.length > 1 ? ', lo que llegue primero' : '');
  return `${servicio}: vuelve ${plazo}${sinCosto ? ', sin costo' : ''}`;
}

export function proximoCambio(i: VidaInstalada, kmDiario: number | null): string | null {
  const partes: string[] = [];
  if (i.vidaKm !== null)
    partes.push(`a los ${(i.kmInstalacion + i.vidaKm).toLocaleString('es-CO')} km`);
  if (i.vidaTiempo !== null) partes.push(enTiempo(i.vidaTiempo, i.vidaUnidad));
  if (!partes.length) return null;
  let resultado = `Próximo cambio ${partes.join(' o ')}${partes.length > 1 ? ', lo que llegue primero' : ''}`;
  const porTiempo = diasVida(i.instaladoEn, i.vidaTiempo, i.vidaUnidad);
  const porKm = i.vidaKm !== null && kmDiario !== null && kmDiario > 0 ? i.vidaKm / kmDiario : null;
  if (porKm !== null) {
    const dias = Math.min(porKm, porTiempo ?? Infinity);
    const fecha = new Date(i.instaladoEn.getTime() + dias * DIA);
    resultado += `; hacia el ${fecha.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric' })}`;
  }
  return resultado;
}
