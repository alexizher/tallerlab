import { DomainEvent } from './domain-event.js';

export class StockBajoMinimo extends DomainEvent<{
  nombre: string;
  sku: string;
  stock: number;
  stockMinimo: number;
}> {
  readonly type = 'inventario.stock_bajo';
}
