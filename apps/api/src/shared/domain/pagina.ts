import { FILAS_POR_PAGINA, type Pagina } from '@tallerlab/contracts';

/** Filas que tocan en esa página, para la consulta. */
export const tramo = (pagina: number) => ({
  skip: (pagina - 1) * FILAS_POR_PAGINA,
  take: FILAS_POR_PAGINA,
});

export const paginaCon = <T>(filas: readonly T[], pagina: number, total: number): Pagina<T> => ({
  filas,
  pagina,
  total,
  porPagina: FILAS_POR_PAGINA,
});
