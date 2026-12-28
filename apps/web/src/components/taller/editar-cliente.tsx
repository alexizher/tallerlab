'use client';

import { type FichaClienteTaller, perfilCliente } from '@tallerlab/contracts';
import { useState } from 'react';
import { Campo } from '@/components/configuracion/campo';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';

interface Props {
  readonly ficha: FichaClienteTaller;
  readonly alGuardar: () => void;
}

/** Corrige datos mal digitados. Correo o cédula vacíos se borran. */
export function EditarCliente({ ficha, alGuardar }: Props) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(f: FormData) {
    try {
      await api(`/clientes/${ficha.id}`, perfilCliente, {
        metodo: 'PATCH',
        cuerpo: {
          nombre: f.get('nombre'),
          telefono: f.get('telefono'),
          email: f.get('email'),
          documento: f.get('documento'),
        },
      });
      setError(null);
      setAbierto(false);
      alGuardar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
    }
  }

  if (!abierto) {
    return (
      <Button variant="outline" size="sm" className="self-start" onClick={() => setAbierto(true)}>
        Corregir datos
      </Button>
    );
  }

  return (
    <form
      key={ficha.id}
      action={guardar}
      className="grid gap-3 rounded-xl bg-card p-4 sm:grid-cols-2"
    >
      <Campo etiqueta="Nombre" name="nombre" defaultValue={ficha.nombre} required minLength={2} />
      <Campo
        etiqueta="Celular"
        name="telefono"
        type="tel"
        inputMode="tel"
        defaultValue={ficha.telefono ?? ''}
        required
      />
      <Campo
        etiqueta="Correo (opcional)"
        name="email"
        type="email"
        defaultValue={ficha.email ?? ''}
      />
      <Campo
        etiqueta="Cédula (opcional)"
        name="documento"
        inputMode="numeric"
        defaultValue={ficha.documento ?? ''}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {error}
        </p>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit">Guardar</Button>
        <Button type="button" variant="ghost" onClick={() => setAbierto(false)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
