import type {
  AjusteInventario,
  CrearProveedor,
  CrearRepuesto,
  EntradaCompra,
  FilaInventario,
  ResultadoImportacion,
  MovimientoKardex,
  Proveedor,
  RepuestoInventario,
  VidaRepuesto,
} from '@tallerlab/contracts';
import type { Result } from '../../../shared/domain/index.js';

export type ErrorInventario = 'NO_EXISTE' | 'SKU_DUPLICADO' | 'STOCK_INSUFICIENTE';

export interface InventarioRepositorio {
  listar(busqueda?: string): Promise<RepuestoInventario[]>;
  crear(dto: CrearRepuesto): Promise<Result<RepuestoInventario, ErrorInventario>>;
  /** Null si el repuesto no existe. */
  cambiarVida(id: string, vida: VidaRepuesto): Promise<RepuestoInventario | null>;
  proveedores(): Promise<Proveedor[]>;
  crearProveedor(dto: CrearProveedor): Promise<Proveedor>;
  cambiarCorreoProveedor(id: string, correo: string | null): Promise<boolean>;
  entrada(
    usuarioId: string,
    repuestoId: string,
    dto: EntradaCompra,
  ): Promise<Result<void, ErrorInventario>>;
  ajuste(
    usuarioId: string,
    repuestoId: string,
    dto: AjusteInventario,
  ): Promise<Result<void, ErrorInventario>>;
  /** Revisa el archivo y, si no es simulación y no hay errores, guarda todo junto. */
  importar(
    usuarioId: string,
    filas: readonly FilaInventario[],
    simular: boolean,
  ): Promise<ResultadoImportacion>;
  kardex(repuestoId: string): Promise<Result<MovimientoKardex[], ErrorInventario>>;
}

export const INVENTARIO = Symbol('Inventario');
