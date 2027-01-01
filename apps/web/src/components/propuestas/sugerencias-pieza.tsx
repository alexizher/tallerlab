'use client';

import {
  catalogoPartes,
  type PiezaSugerida,
  type RepuestoInventario,
  repuestoInventario,
  sistemaCatalogo,
} from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Atajos } from './atajos';
import { formatoPesos } from '@/lib/formato';
import { useSesion } from '@/lib/sesion';
import {
  PAUSA_MS,
  type PiezaDeFicha,
  seBusca,
  type Sugerencia,
  unirSugerencias,
} from './sugerencias';
import { usePiezasDeFicha } from './use-piezas-de-ficha';

interface Props {
  readonly motoId: string;
  readonly texto: string;
  readonly alElegirFicha: (pieza: PiezaDeFicha) => void;
  readonly alElegirInventario: (pieza: RepuestoInventario) => void;
  readonly alElegirCatalogo: (pieza: PiezaSugerida) => void;
}

/** Piezas parecidas a lo que se escribe. Son una ayuda: si la consulta falla, se sigue a mano. */
export function SugerenciasPieza({
  motoId,
  texto,
  alElegirFicha,
  alElegirInventario,
  alElegirCatalogo,
}: Props) {
  const ficha = usePiezasDeFicha(motoId);
  const catalogo = usePiezasDelModelo(motoId);
  const inventario = useInventario(texto);
  const sugerencias = unirSugerencias(inventario, catalogo, texto, ficha?.repuestos);
  if (sugerencias.length === 0) return null;

  function elegir(s: Sugerencia) {
    if (s.origen === 'ficha') alElegirFicha(s.pieza);
    else if (s.origen === 'inventario') alElegirInventario(s.pieza);
    else alElegirCatalogo(s.pieza);
  }

  if (!texto.trim()) {
    return (
      <Atajos
        titulo={`Lo que usa ${ficha?.modelo}`}
        opciones={sugerencias.map((s) => ({ nombre: nombreDe(s), alTocar: () => elegir(s) }))}
      />
    );
  }

  return (
    <section aria-label="Piezas parecidas" className="flex flex-col gap-1 sm:col-span-2">
      <p className="text-sm text-muted-foreground">
        Toca una para llenar sus datos, o sigue escribiendo.
      </p>
      <ul className="flex flex-col divide-y divide-border rounded-lg border">
        {sugerencias.map((s) => (
          <li key={claveDe(s)}>
            <button
              type="button"
              className="flex min-h-11 w-full flex-col px-3 py-2 text-left text-sm hover:bg-muted"
              onClick={() => elegir(s)}
            >
              <span className="font-medium">{nombreDe(s)}</span>
              <span className="text-muted-foreground">{detalle(s)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const nombreDe = (s: Sugerencia): string =>
  s.origen === 'catalogo' ? s.pieza.descripcion : s.pieza.nombre;

function claveDe(s: Sugerencia): string {
  if (s.origen === 'inventario') return s.pieza.id;
  return s.origen === 'ficha' ? s.pieza.nombre : s.pieza.codigo;
}

function detalle(s: Sugerencia): string {
  if (s.origen === 'ficha') {
    const { nota, vidaKm } = s.pieza;
    const cambio = vidaKm && `se cambia cada ${vidaKm.toLocaleString('es-CO')} km`;
    return ['Ficha del modelo', nota, cambio].filter(Boolean).join(', ');
  }
  const enInventario = s.origen === 'inventario' ? s.pieza : s.pieza.repuesto;
  if (enInventario)
    return `Inventario: ${enInventario.stock} a ${formatoPesos(enInventario.precioVenta)}`;
  return `Catálogo del modelo: ${s.origen === 'catalogo' ? s.pieza.codigo : ''}, sin precio`;
}

function useInventario(texto: string): readonly RepuestoInventario[] {
  const { api } = useSesion();
  const [resultado, setResultado] = useState<{ q: string; piezas: readonly RepuestoInventario[] }>({
    q: '',
    piezas: [],
  });
  const q = texto.trim();

  useEffect(() => {
    if (!seBusca(q)) return;
    let vigente = true;
    const espera = setTimeout(() => {
      void api(
        `/inventario/repuestos?q=${encodeURIComponent(q)}`,
        z.array(repuestoInventario),
      ).then(
        (piezas) => vigente && setResultado({ q, piezas }),
        () => vigente && setResultado({ q, piezas: [] }),
      );
    }, PAUSA_MS);
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [api, q]);

  // Lo encontrado para otro texto ya no corresponde a lo que se ve escrito.
  return resultado.q === q ? resultado.piezas : [];
}

/** Las piezas del catálogo más parecido al modelo. Se piden una vez, al abrir el formulario. */
function usePiezasDelModelo(motoId: string): readonly PiezaSugerida[] {
  const { api } = useSesion();
  const [piezas, setPiezas] = useState<readonly PiezaSugerida[]>([]);

  useEffect(() => {
    let vigente = true;
    async function cargar() {
      const [parecido] = await api(`/catalogos?motoId=${motoId}`, z.array(catalogoPartes));
      if (!parecido) return;
      const sistemas = await api(`/catalogos/${parecido.id}/sistemas`, z.array(sistemaCatalogo));
      if (vigente) setPiezas(sistemas.flatMap((s) => s.piezas));
    }
    cargar().catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [api, motoId]);

  return piezas;
}
