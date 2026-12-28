'use client';

import { MAX_FOTOS_PROPUESTA } from '@tallerlab/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { reducirImagenes } from '@/lib/reducir-imagen';
import { useSesion } from '@/lib/sesion';

interface Props {
  readonly propuestaId: string;
  readonly alGuardar: () => void;
  readonly alCancelar: () => void;
}

/** Reemplaza todas las fotos de la propuesta: la que quedó movida o era de otra pieza. */
export function CambiarFotos({ propuestaId, alGuardar, alCancelar }: Props) {
  const { api } = useSesion();
  const [fotos, setFotos] = useState<readonly File[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar() {
    setEnviando(true);
    setError(null);
    const datos = new FormData();
    fotos.forEach((f, i) => datos.append(`foto_${i}`, f));
    try {
      await api(`/propuestas/${propuestaId}/fotos`, z.null(), {
        metodo: 'PUT',
        cuerpo: datos,
      });
      alGuardar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cambiar las fotos');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-3 text-sm">
      <label className="flex cursor-pointer flex-col gap-1 rounded-md bg-muted p-3">
        <span className="font-medium">
          Fotos nuevas ({fotos.length} de {MAX_FOTOS_PROPUESTA})
        </span>
        <span className="text-muted-foreground">
          Reemplazan todas las de ahora. El cliente ve las nuevas.
        </span>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          className="sr-only"
          onChange={(e) => {
            const nuevas = Array.from(e.target.files ?? []);
            void reducirImagenes(nuevas).then(
              (reducidas) =>
                setFotos((actual) => [...actual, ...reducidas].slice(0, MAX_FOTOS_PROPUESTA)),
              () => setError('No se pudieron preparar las fotos. Elige otra imagen.'),
            );
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={alCancelar}>
          Cancelar
        </Button>
        <Button
          type="button"
          disabled={fotos.length === 0 || enviando}
          onClick={() => void guardar()}
        >
          {enviando ? 'Guardando…' : 'Guardar fotos'}
        </Button>
      </div>
    </div>
  );
}
