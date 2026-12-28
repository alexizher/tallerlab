'use client';

import { useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useSesion } from '@/lib/sesion';

/**
 * Tras el diagnóstico, el mecánico deja la falla como conocida del modelo.
 * Al recibir otra moto de la misma marca y modelo, recepción ve el aviso.
 */
export function RegistrarFallaConocida({ ordenId }: { readonly ordenId: string }) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  async function guardar(f: FormData) {
    const solucion = String(f.get('solucion') ?? '').trim();
    try {
      await api('/fallas-conocidas', z.unknown(), {
        metodo: 'POST',
        cuerpo: {
          ordenId,
          descripcion: String(f.get('descripcion') ?? '').trim(),
          ...(solucion ? { solucion } : {}),
        },
      });
      setAbierto(false);
      setMensaje({ tipo: 'ok', texto: 'Quedó registrada para este modelo.' });
    } catch {
      setMensaje({
        tipo: 'error',
        texto: 'No se pudo registrar. Revisa el texto e intenta de nuevo.',
      });
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl bg-card p-4">
      {abierto ? (
        <form action={guardar} className="flex flex-col gap-3">
          <h2 className="font-heading text-xl font-semibold">Falla conocida del modelo</h2>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="falla-descripcion">Qué falla tiene</Label>
            <Input
              id="falla-descripcion"
              name="descripcion"
              required
              minLength={5}
              maxLength={200}
              placeholder="Ej.: cadenilla de distribución floja"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="falla-solucion">Cómo se arregla (opcional)</Label>
            <Input
              id="falla-solucion"
              name="solucion"
              maxLength={500}
              placeholder="Ej.: cambiar el tensor"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Guardar</Button>
            <Button type="button" variant="outline" onClick={() => setAbierto(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" onClick={() => setAbierto(true)}>
            Registrar como falla conocida del modelo
          </Button>
          <span className="text-sm text-muted-foreground">
            Se avisa al recibir otro vehículo de la misma marca y modelo.
          </span>
        </div>
      )}
      {mensaje && (
        <p
          role={mensaje.tipo === 'error' ? 'alert' : 'status'}
          className={mensaje.tipo === 'error' ? 'text-sm text-destructive' : 'text-sm'}
        >
          {mensaje.texto}
        </p>
      )}
    </section>
  );
}
