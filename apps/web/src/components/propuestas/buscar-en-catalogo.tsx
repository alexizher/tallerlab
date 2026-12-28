'use client';

import {
  type CatalogoPartes,
  catalogoPartes,
  type PiezaSugerida,
  type SistemaCatalogo,
  sistemaCatalogo,
} from '@tallerlab/contracts';
import { useEffect, useId, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { formatoPesos } from '@/lib/formato';
import { useSesion } from '@/lib/sesion';

const SIN_ACENTOS = /[̀-ͯ]/g;
const plano = (t: string) => t.normalize('NFD').replace(SIN_ACENTOS, '').toLowerCase();

/** Piezas del sistema que contienen el texto buscado, en descripción o código. */
export function filtrarPiezas(piezas: readonly PiezaSugerida[], texto: string): PiezaSugerida[] {
  const buscado = plano(texto.trim());
  if (!buscado) return [...piezas];
  return piezas.filter((p) => plano(`${p.descripcion} ${p.codigo}`).includes(buscado));
}

/**
 * Catálogo de partes del fabricante: el mecánico elige el sistema (motor, frenos...) y la
 * pieza; si el inventario tiene ese código, trae el nombre, el precio y el stock.
 */
export function BuscarEnCatalogo({
  motoId,
  alElegir,
}: {
  readonly motoId: string;
  readonly alElegir: (pieza: PiezaSugerida) => void;
}) {
  const { api } = useSesion();
  const campoCatalogo = useId();
  const campoSistema = useId();
  const campoTexto = useId();
  const [catalogos, setCatalogos] = useState<readonly CatalogoPartes[] | null>(null);
  const [catalogoId, setCatalogoId] = useState('');
  const [sistemas, setSistemas] = useState<readonly SistemaCatalogo[] | null>(null);
  const [sistema, setSistema] = useState('');
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api(`/catalogos?motoId=${motoId}`, z.array(catalogoPartes)).then(
      (lista) => {
        setCatalogos(lista);
        setCatalogoId(lista[0]?.id ?? '');
      },
      () => setError('No se pudo cargar el catálogo.'),
    );
  }, [api, motoId]);

  useEffect(() => {
    if (!catalogoId) return;
    api(`/catalogos/${catalogoId}/sistemas`, z.array(sistemaCatalogo)).then(
      (lista) => {
        setSistemas(lista);
        setSistema(lista[0]?.sistema ?? '');
      },
      () => setError('No se pudo cargar el catálogo.'),
    );
  }, [api, catalogoId]);

  if (error)
    return (
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    );
  if (!catalogos) return <p className="text-sm text-muted-foreground">Cargando catálogo…</p>;
  if (catalogos.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        No hay catálogo de partes para la marca de este vehículo.
      </p>
    );

  const piezas = filtrarPiezas(sistemas?.find((s) => s.sistema === sistema)?.piezas ?? [], texto);
  const select = 'w-full rounded-md border border-input bg-card p-2 text-sm';

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label htmlFor={campoCatalogo} className="flex flex-col gap-1 text-sm font-medium">
          Catálogo
          <select
            id={campoCatalogo}
            className={select}
            value={catalogoId}
            onChange={(e) => setCatalogoId(e.target.value)}
          >
            {catalogos.map((c) => (
              <option key={c.id} value={c.id}>
                {c.marca} {c.modelo}
                {c.parecido === 2 ? ' (su modelo)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={campoSistema} className="flex flex-col gap-1 text-sm font-medium">
          Sistema
          <select
            id={campoSistema}
            className={select}
            value={sistema}
            disabled={!sistemas}
            onChange={(e) => setSistema(e.target.value)}
          >
            {sistemas?.map((s) => (
              <option key={s.sistema} value={s.sistema}>
                {s.sistema} ({s.piezas.length})
              </option>
            ))}
          </select>
        </label>
      </div>
      <label htmlFor={campoTexto} className="flex flex-col gap-1 text-sm font-medium">
        Buscar en el sistema
        <input
          id={campoTexto}
          className="rounded-md border border-input bg-transparent px-3 py-2 text-sm"
          placeholder="Pastilla, cadena, 5YP-…"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
      </label>
      <ul className="flex max-h-72 flex-col divide-y divide-border overflow-y-auto">
        {piezas.map((p) => (
          <li key={`${p.ref}-${p.codigo}`} className="flex items-center gap-3 py-2 text-sm">
            <div className="flex-1">
              <p className="font-medium">{p.descripcion}</p>
              <p className="text-muted-foreground">
                {p.codigo} · lleva {p.cantidad}
                {p.repuesto
                  ? ` · en inventario: ${p.repuesto.stock} a ${formatoPesos(p.repuesto.precioVenta)}`
                  : ' · no está en el inventario'}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => alElegir(p)}>
              Usar
            </Button>
          </li>
        ))}
        {piezas.length === 0 && (
          <li className="py-2 text-sm text-muted-foreground">Nada con ese texto.</li>
        )}
      </ul>
    </div>
  );
}
