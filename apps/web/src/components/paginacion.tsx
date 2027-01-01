'use client';

import { FILAS_POR_PAGINA } from '@tallerlab/contracts';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

/** No se muestra cuando todo cabe en una página. */
export function Paginacion({
  nombre,
  pagina,
  total,
  porPagina,
  alIr,
}: {
  readonly nombre: string;
  readonly pagina: number;
  readonly total: number;
  readonly porPagina: number;
  readonly alIr: (pagina: number) => void;
}) {
  const paginas = Math.ceil(total / porPagina);
  if (paginas <= 1 && pagina === 1) return null;
  return (
    <nav
      aria-label={nombre}
      className="flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-sm"
    >
      <p className="text-muted-foreground tabular-nums">
        Página {pagina} de {Math.max(paginas, 1)} · {total} en total
      </p>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={pagina === 1}
          onClick={() => alIr(pagina - 1)}
        >
          Anterior
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pagina >= paginas}
          onClick={() => alIr(pagina + 1)}
        >
          Siguiente
        </Button>
      </div>
    </nav>
  );
}

/** Páginas de una lista que ya está completa en el navegador. */
export function usePaginas<T>(filas: readonly T[], porPagina = FILAS_POR_PAGINA) {
  const [pedida, setPedida] = useState(1);
  // Al filtrar o quitar filas la página pedida puede dejar de existir.
  const pagina = Math.min(pedida, Math.max(1, Math.ceil(filas.length / porPagina)));
  return {
    visibles: filas.slice((pagina - 1) * porPagina, pagina * porPagina),
    paginacion: { pagina, total: filas.length, porPagina, alIr: setPedida },
  };
}
