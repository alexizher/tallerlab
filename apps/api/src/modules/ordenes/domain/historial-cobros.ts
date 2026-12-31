import type { ConsultaHistorialCobros, HistorialCobros } from '@tallerlab/contracts';
import { fechaEnColombia } from '../../../shared/domain/fecha-colombia.js';
import { type ModeloMoto, modeloNormalizado, normalizarModelo } from './falla-conocida.js';

const MAX_MARCAS = 6;

/** Una línea ya cobrada por el taller, con el vehículo en que se hizo. */
export interface LineaCobrada {
  readonly descripcion: string;
  readonly marca: string | null;
  /** Precio cero: la trajo el cliente o fue cortesía. */
  readonly precioUnitario: number;
  readonly fecha: Date;
  readonly moto: ModeloMoto;
}

export interface HistorialCobrosRepositorio {
  modeloDeMoto(motoId: string): Promise<ModeloMoto | null>;
  /** Las más recientes primero, sin órdenes canceladas. */
  lineasCobradas(
    consulta: Pick<ConsultaHistorialCobros, 'tipo' | 'descripcion'>,
  ): Promise<readonly LineaCobrada[]>;
}

export const HISTORIAL_COBROS = Symbol('HistorialCobros');

function marcasMasUsadas(lineas: readonly LineaCobrada[]): string[] {
  const usos = new Map<string, { nombre: string; veces: number }>();
  for (const { marca } of lineas) {
    const nombre = marca?.trim();
    if (!nombre) continue;
    const clave = nombre.toLowerCase();
    const previa = usos.get(clave);
    usos.set(clave, { nombre: previa?.nombre ?? nombre, veces: (previa?.veces ?? 0) + 1 });
  }
  return [...usos.values()]
    .sort((a, b) => b.veces - a.veces)
    .slice(0, MAX_MARCAS)
    .map((m) => m.nombre);
}

/** El precio sale del mismo modelo si lo hay; si no, del último vehículo, que se nombra. */
export function resumirCobros(
  lineas: readonly LineaCobrada[],
  descripcion: string,
  moto: ModeloMoto,
): HistorialCobros {
  const buscada = normalizarModelo(descripcion);
  const iguales = lineas.filter((l) => normalizarModelo(l.descripcion) === buscada);
  const cobradas = iguales.filter((l) => l.precioUnitario > 0);
  const { marca, modelo } = modeloNormalizado(moto);
  const delModelo = cobradas.find((l) => {
    const suyo = modeloNormalizado(l.moto);
    return suyo.marca === marca && suyo.modelo === modelo;
  });
  const ultimo = delModelo ?? cobradas[0];
  return {
    ultimo: ultimo
      ? {
          precioUnitario: Math.round(ultimo.precioUnitario),
          fecha: fechaEnColombia(ultimo.fecha),
          vehiculo: `${ultimo.moto.marca} ${ultimo.moto.modelo}`,
        }
      : null,
    marcas: marcasMasUsadas(iguales),
  };
}
