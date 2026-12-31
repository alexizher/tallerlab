import type { KitDelTaller } from './kit-arrastre.js';
import type { PiezaLeida } from './lector-catalogo.js';

export interface CatalogoGuardado {
  readonly id: string;
  readonly marca: string;
  readonly modelo: string;
  readonly piezas: number;
}

export interface PiezaConInventario extends PiezaLeida {
  readonly repuesto: {
    readonly id: string;
    readonly nombre: string;
    readonly precioVenta: number;
    readonly vidaKm: number | null;
    readonly vidaDias: number | null;
    readonly stock: number;
  } | null;
}

export interface CatalogosRepositorio {
  /** Placa, marca y modelo del vehículo, sin importar mayúsculas en la marca. */
  moto(motoId: string): Promise<{ placa: string; marca: string; modelo: string } | null>;
  /** Marca y modelo de cada vehículo que atiende el taller, sin repetir. */
  modelosDelTaller(): Promise<readonly { placa: string; marca: string; modelo: string }[]>;
  nombresDeInventario(): Promise<readonly string[]>;
  deMarca(marca: string): Promise<readonly CatalogoGuardado[]>;
  /** Piezas del catálogo en orden de lámina, con el repuesto del inventario de igual código. */
  piezas(catalogoId: string): Promise<readonly PiezaConInventario[] | null>;
  /** La pieza de cualquier catálogo con ese código, sin importar guiones ni mayúsculas. */
  piezaPorCodigo(codigo: string): Promise<{ codigo: string; descripcion: string } | null>;
  /** Kits corregidos por el taller, por id de ficha. */
  kitsDelTaller(fichaIds: readonly string[]): Promise<ReadonlyMap<string, KitDelTaller>>;
  guardarKit(fichaId: string, kit: KitDelTaller, usuarioId: string): Promise<void>;
}

export const CATALOGOS_REPOSITORIO = Symbol('CatalogosRepositorio');
