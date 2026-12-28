'use client';

import type { FichaClienteTaller } from '@tallerlab/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';

interface Props {
  readonly ficha: FichaClienteTaller;
  readonly alCambiar: (eliminado: boolean) => void;
}

export function QuitarCliente({ ficha, alCambiar }: Props) {
  const { api } = useSesion();
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(eliminar: boolean) {
    setEnviando(true);
    setError(null);
    const ruta = `/clientes/${ficha.id}`;
    try {
      if (eliminar) await api(ruta, z.null(), { metodo: 'DELETE' });
      else
        await api(`${ruta}/${ficha.archivado ? 'mostrar' : 'archivar'}`, z.null(), {
          metodo: 'POST',
        });
      setConfirmando(false);
      alCambiar(eliminar);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2 text-sm">
      {confirmando && ficha.sePuedeEliminar ? (
        <>
          <p>La ficha se eliminará de este taller de forma permanente.</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={enviando}
              onClick={() => void guardar(true)}
            >
              Sí, eliminar
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={enviando}
              onClick={() => setConfirmando(false)}
            >
              Cancelar
            </Button>
          </div>
        </>
      ) : (
        <>
          {ficha.archivado && <p>Este cliente está fuera de la lista principal.</p>}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={enviando}
              onClick={() => void guardar(false)}
            >
              {ficha.archivado ? 'Volver a mostrarlo' : 'Quitar de la lista'}
            </Button>
            {ficha.sePuedeEliminar && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={enviando}
                onClick={() => setConfirmando(true)}
              >
                Eliminar cliente
              </Button>
            )}
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
