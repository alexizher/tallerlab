'use client';

import type { ModeloSugerido } from '@tallerlab/contracts';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Campo } from '@/components/configuracion/campo';
import { motoresDelModelo, nombreVehiculo, sugerirVehiculos } from '@/lib/sugerir-vehiculos';

const LETRAS_PARA_AVISAR = 4;
/** Las que caben en un celular sin deslizar. */
const PRIMERAS = 6;

/** Un solo campo para escribir parte del nombre y tocar el vehículo, sin llenar lo demás. */
export function BuscarVehiculo({
  catalogo,
  ejemplo,
  alEscoger,
}: {
  /** Null mientras carga. */
  readonly catalogo: readonly ModeloSugerido[] | null;
  readonly ejemplo: string;
  readonly alEscoger: (modelo: ModeloSugerido) => void;
}) {
  const [texto, setTexto] = useState('');
  const [escogido, setEscogido] = useState(false);
  const [todas, setTodas] = useState(false);
  const sugeridos = escogido ? [] : sugerirVehiculos(catalogo ?? [], texto);
  const visibles = todas ? sugeridos : sugeridos.slice(0, PRIMERAS);
  const ocultas = sugeridos.length - visibles.length;
  const sinResultados =
    catalogo !== null &&
    !escogido &&
    sugeridos.length === 0 &&
    texto.trim().length >= LETRAS_PARA_AVISAR;

  function escoger(modelo: ModeloSugerido) {
    setTexto(nombreVehiculo(modelo));
    setEscogido(true);
    alEscoger(modelo);
  }

  // Sin catálogo (no cargó) no hay qué buscar: quedan los campos para escribir.
  if (catalogo?.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 sm:col-span-full">
      <Campo
        etiqueta="¿Qué vehículo es?"
        name="buscar-vehiculo"
        type="search"
        autoComplete="off"
        placeholder={`Escribe y escoge: ${ejemplo}`}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setEscogido(false);
          setTodas(false);
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          if (sugeridos[0]) escoger(sugeridos[0]);
        }}
      />
      {sugeridos.length > 0 && (
        <ul
          aria-label="Vehículos sugeridos"
          className="divide-y overflow-hidden rounded-lg border bg-background"
        >
          {visibles.map((m) => (
            <li key={`${m.tipo}|${nombreVehiculo(m)}`}>
              <button
                type="button"
                onClick={() => escoger(m)}
                className="flex min-h-12 w-full flex-wrap items-center justify-between gap-x-3 px-3 py-2 text-left outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset active:bg-muted"
              >
                <span className="font-medium">{nombreVehiculo(m)}</span>
                <span className="text-sm text-muted-foreground">{motoresDelModelo(m)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {ocultas > 0 && (
        <Button type="button" variant="outline" className="h-11" onClick={() => setTodas(true)}>
          Ver {ocultas} más
        </Button>
      )}
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {sinResultados && 'No está en la lista. Escribe abajo cómo se llama.'}
      </p>
    </div>
  );
}
