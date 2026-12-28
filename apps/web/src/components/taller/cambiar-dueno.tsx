'use client';

import { type ClienteEnTaller, clienteEnTaller, moto as esquemaMoto } from '@tallerlab/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSesion } from '@/lib/sesion';

interface Props {
  readonly motoId: string;
  readonly placa: string;
  readonly duenoActualId: string;
  readonly alTerminar: () => void;
  readonly alCancelar: () => void;
}

/** Pasa la moto a su dueño real, por ejemplo si quedó registrada a nombre del mecánico. */
export function CambiarDueno({ motoId, placa, duenoActualId, alTerminar, alCancelar }: Props) {
  const { api } = useSesion();
  const [resultados, setResultados] = useState<readonly ClienteEnTaller[] | null>(null);
  const [elegido, setElegido] = useState<ClienteEnTaller | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function buscar(f: FormData) {
    const q = String(f.get('q') ?? '').trim();
    if (q.length < 2) return;
    try {
      const lista = await api(`/clientes?q=${encodeURIComponent(q)}`, z.array(clienteEnTaller));
      setResultados(lista.filter((c) => c.id !== duenoActualId));
      setElegido(null);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo buscar');
    }
  }

  async function pasar() {
    if (!elegido) return;
    setEnviando(true);
    try {
      await api(`/motos/${motoId}/dueno`, esquemaMoto, {
        metodo: 'POST',
        cuerpo: { clienteId: elegido.id },
      });
      alTerminar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cambiar el dueño');
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-3">
      <form action={buscar} className="flex flex-wrap gap-2">
        <Input
          name="q"
          aria-label="Buscar al dueño real por nombre o celular"
          placeholder="Nombre o celular del dueño real"
          className="min-w-0 flex-1"
          minLength={2}
          required
        />
        <Button type="submit" variant="outline">
          Buscar
        </Button>
      </form>
      {resultados?.length === 0 && (
        <p className="text-sm">
          No aparece. Regístralo primero con &quot;Registrar cliente&quot; y vuelve aquí.
        </p>
      )}
      {resultados && resultados.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {resultados.map((c) => (
            <li key={c.id}>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`dueno-${motoId}`}
                  checked={elegido?.id === c.id}
                  onChange={() => setElegido(c)}
                />
                {c.nombre}
                {c.telefono && <span className="text-muted-foreground">· {c.telefono}</span>}
              </label>
            </li>
          ))}
        </ul>
      )}
      {elegido && (
        <p className="text-sm">
          El vehículo {placa} pasa a {elegido.nombre} con todo su historial. El enlace que se haya
          compartido deja de funcionar.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button disabled={!elegido || enviando} onClick={() => void pasar()}>
          {enviando ? 'Guardando…' : 'Pasar el vehículo'}
        </Button>
        <Button variant="ghost" onClick={alCancelar}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
