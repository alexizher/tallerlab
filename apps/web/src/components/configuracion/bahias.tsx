'use client';

import { type Bahia, bahia } from '@tallerlab/contracts';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSesion } from '@/lib/sesion';
import { Aviso, type Mensaje, textoError } from './campo';

export function Bahias({ iniciales }: { readonly iniciales: readonly Bahia[] }) {
  const { api } = useSesion();
  const [bahias, setBahias] = useState(iniciales);
  const [mensaje, setMensaje] = useState<Mensaje>(null);

  async function agregar(formulario: FormData) {
    try {
      const nueva = await api('/bahias', bahia, {
        metodo: 'POST',
        cuerpo: { nombre: formulario.get('nombre') },
      });
      setBahias((actual) => [...actual, nueva]);
      setMensaje(null);
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  async function alternar(b: Bahia) {
    try {
      const actualizada = await api(`/bahias/${b.id}`, bahia, {
        metodo: 'PATCH',
        cuerpo: { activa: !b.activa },
      });
      setBahias((actual) => actual.map((x) => (x.id === b.id ? actualizada : x)));
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  return (
    <section aria-labelledby="titulo-bahias" className="flex max-w-lg flex-col gap-4">
      <div>
        <h2 id="titulo-bahias" className="font-heading text-2xl font-bold">
          Bahías
        </h2>
        <p className="text-muted-foreground">
          Cada bahía atiende un vehículo a la vez. Las inactivas no reciben reservas.
        </p>
      </div>
      {bahias.length === 0 ? (
        <p className="text-muted-foreground">
          Agrega la primera bahía para poder recibir reservas.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg bg-card">
          {bahias.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className={b.activa ? '' : 'text-muted-foreground line-through'}>
                {b.nombre}
              </span>
              <Button type="button" variant="outline" size="sm" onClick={() => void alternar(b)}>
                {b.activa ? 'Desactivar' : 'Activar'}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form action={agregar} className="flex gap-2">
        <Input
          name="nombre"
          aria-label="Nombre de la bahía"
          placeholder="Bahía 3"
          required
          maxLength={40}
        />
        <Button type="submit">Agregar bahía</Button>
      </form>
      <Aviso mensaje={mensaje} />
    </section>
  );
}
