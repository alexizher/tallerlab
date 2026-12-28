import type {
  Compra,
  DetalleCompra,
  FiltroCompras,
  NuevaCompra,
  PedidosSugeridos,
} from '@tallerlab/contracts';
import type { Result } from '../../../shared/domain/index.js';

export type ErrorCompra = 'PROVEEDOR_NO_EXISTE' | 'REPUESTO_NO_EXISTE' | 'FACTURA_DUPLICADA';
export const COMPRAS = Symbol('ComprasRepositorio');

export interface ComprasRepositorio {
  registrar(
    id: string,
    actor: string,
    datos: NuevaCompra,
    archivoKey: string | null,
  ): Promise<Result<DetalleCompra, ErrorCompra>>;
  listar(filtro: FiltroCompras): Promise<{ compras: Compra[]; hayMas: boolean }>;
  buscar(id: string): Promise<DetalleCompra | null>;
  archivo(id: string): Promise<string | null>;
  pagar(id: string, actor: string): Promise<DetalleCompra | null>;
  pedidos(): Promise<PedidosSugeridos>;
}
