'use client';

import { faltaPiezaDelCliente, type PropuestaRepuesto } from '@tallerlab/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { fechaLarga } from '@/components/taller/suscripcion/esquemas';
import { useSesion } from '@/lib/sesion';

/** Mostrador ve si la pieza que trae el cliente ya llegó, y la recibe. */
export function PiezaDelCliente({
  pieza,
  puedeRecibir,
  alRecibir,
}: {
  pieza: PropuestaRepuesto;
  puedeRecibir: boolean;
  alRecibir: () => void;
}) {
  const { api } = useSesion();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function recibir() {
    setGuardando(true);
    setError(null);
    try {
      await api(`/propuestas/${pieza.id}/pieza-recibida`, z.null(), { metodo: 'POST' });
      alRecibir();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo recibir la pieza');
    } finally {
      setGuardando(false);
    }
  }

  if (pieza.procedencia !== 'TRAIDO_POR_CLIENTE') return null;
  if (!faltaPiezaDelCliente(pieza))
    return (
      <p className="text-sm">
        El cliente entregó la pieza el {fechaLarga(pieza.piezaEntregadaEn!)}.
      </p>
    );
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-sm">Falta que el cliente entregue la pieza.</p>
      {puedeRecibir && (
        <Button type="button" size="lg" disabled={guardando} onClick={() => void recibir()}>
          {guardando ? 'Guardando…' : 'El cliente entregó la pieza'}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
