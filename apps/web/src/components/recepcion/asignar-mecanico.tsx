'use client';

import {
  type MecanicoAsignable,
  mecanicoAsignable,
  type ResumenOrden,
  resumenOrden,
} from '@tallerlab/contracts';
import { useEffect, useId, useState } from 'react';
import { z } from 'zod';
import { useSesion } from '@/lib/sesion';

const SIN_MECANICO = '';

interface AsignarMecanicoProps {
  orden: ResumenOrden;
  alCambiar: (orden: ResumenOrden) => void;
}

/** Solo el admin la ve: elige qué mecánico trabaja la orden. */
export function AsignarMecanico({ orden, alCambiar }: AsignarMecanicoProps) {
  const { api } = useSesion();
  const campo = useId();
  const [mecanicos, setMecanicos] = useState<readonly MecanicoAsignable[] | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    api('/ordenes/mecanicos', z.array(mecanicoAsignable)).then(setMecanicos, () =>
      setAviso('No se pudo cargar la lista de mecánicos.'),
    );
  }, [api]);

  const actual = orden.mecanicoId ?? SIN_MECANICO;

  async function asignar(mecanicoId: string) {
    setGuardando(true);
    try {
      alCambiar(
        await api(`/ordenes/${orden.id}/mecanico`, resumenOrden, {
          metodo: 'PATCH',
          cuerpo: { mecanicoId: mecanicoId || null, version: orden.version },
        }),
      );
      setAviso(null);
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se pudo asignar el mecánico');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="flex flex-col gap-2">
      <label htmlFor={campo} className="font-heading text-lg font-semibold">
        Mecánico
      </label>
      <select
        id={campo}
        className="max-w-xs rounded-md border bg-card p-2"
        value={actual}
        disabled={!mecanicos || guardando}
        onChange={(e) => void asignar(e.target.value)}
      >
        <option value={SIN_MECANICO}>Sin asignar</option>
        {mecanicos?.map((m) => (
          <option key={m.id} value={m.id}>
            {m.nombre}
          </option>
        ))}
      </select>
      {mecanicos?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No hay mecánicos activos. Agrégalos en Configuración, Personal.
        </p>
      )}
      {aviso && (
        <p role="alert" className="text-destructive">
          {aviso}
        </p>
      )}
    </section>
  );
}
