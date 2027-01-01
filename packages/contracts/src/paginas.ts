import { z } from 'zod';

/** Filas por página en las listas del taller. */
export const FILAS_POR_PAGINA = 20;

/** Página pedida en la URL, desde 1. */
export const numeroDePagina = z.coerce.number().int().min(1).max(100_000).default(1);

export const paginaDe = <T extends z.ZodType>(fila: T) =>
  z.object({
    filas: z.array(fila),
    pagina: z.number().int().positive(),
    total: z.number().int().nonnegative(),
    porPagina: z.number().int().positive(),
  });

export interface Pagina<T> {
  readonly filas: readonly T[];
  readonly pagina: number;
  readonly total: number;
  readonly porPagina: number;
}
