'use client';

import { type FallaConocida, fallaConocida } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Atajos } from '@/components/propuestas/atajos';
import { coincide, MAX_SUGERENCIAS } from '@/components/propuestas/sugerencias';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useSesion } from '@/lib/sesion';

/**
 * Tras el diagnóstico, el mecánico deja la falla como conocida del modelo.
 * Al recibir otra moto de la misma marca y modelo, recepción ve el aviso.
 */
export function RegistrarFallaConocida({
  ordenId,
  motoId,
}: {
  readonly ordenId: string;
  readonly motoId: string;
}) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [descripcion, setDescripcion] = useState('');
  const [solucion, setSolucion] = useState('');
  const [vistas, setVistas] = useState<readonly FallaConocida[]>([]);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  useEffect(() => {
    if (!abierto) return;
    let vigente = true;
    // Es una ayuda: si la consulta falla, se escribe a mano.
    api(`/fallas-conocidas?motoId=${motoId}`, z.array(fallaConocida)).then(
      (fallas) => vigente && setVistas(fallas),
      () => undefined,
    );
    return () => {
      vigente = false;
    };
  }, [api, abierto, motoId]);

  const parecidas = vistas
    .filter((f) => f.descripcion !== descripcion && coincide(f.descripcion, descripcion))
    .slice(0, MAX_SUGERENCIAS);

  async function guardar() {
    try {
      await api('/fallas-conocidas', z.unknown(), {
        metodo: 'POST',
        cuerpo: {
          ordenId,
          descripcion: descripcion.trim(),
          ...(solucion.trim() ? { solucion: solucion.trim() } : {}),
        },
      });
      setAbierto(false);
      setDescripcion('');
      setSolucion('');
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
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              required
              minLength={5}
              maxLength={200}
              placeholder="Ej.: cadenilla de distribución floja"
            />
          </div>
          {parecidas.length > 0 && (
            <Atajos
              titulo="Ya vistas en este modelo"
              opciones={parecidas.map((f) => ({
                nombre: f.descripcion,
                alTocar: () => {
                  setDescripcion(f.descripcion);
                  setSolucion(f.solucion ?? '');
                },
              }))}
            />
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="falla-solucion">Cómo se arregla (opcional)</Label>
            <Input
              id="falla-solucion"
              name="solucion"
              value={solucion}
              onChange={(e) => setSolucion(e.target.value)}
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
