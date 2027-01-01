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
  ConsultaRepuestos,
  Pagina,
} from '@tallerlab/contracts';
import type { Result } from '../../../shared/domain/index.js';

export type ErrorInventario = 'NO_EXISTE' | 'SKU_DUPLICADO' | 'STOCK_INSUFICIENTE';

/** Con el nombre del repuesto que ya tiene el código, para decírselo a quien lo escribe. */
export type ErrorCodigo =
  | { readonly tipo: 'NO_EXISTE' | 'MUCHOS_CODIGOS' }
  | { readonly tipo: 'CODIGO_EN_USO'; readonly nombre: string };

export interface InventarioRepositorio {
  /** Búsqueda rápida, con tope; la lista completa va por páginas. */
  listar(busqueda?: string): Promise<RepuestoInventario[]>;
  pagina(consulta: ConsultaRepuestos): Promise<Pagina<RepuestoInventario>>;
  crear(dto: CrearRepuesto): Promise<Result<RepuestoInventario, ErrorInventario>>;
  /** Null si el repuesto no existe. */
  cambiarVida(id: string, vida: VidaRepuesto): Promise<RepuestoInventario | null>;
  agregarCodigo(id: string, codigo: string): Promise<Result<RepuestoInventario, ErrorCodigo>>;
  /** Null si el repuesto no tiene ese código. */
  quitarCodigo(id: string, codigo: string): Promise<RepuestoInventario | null>;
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
