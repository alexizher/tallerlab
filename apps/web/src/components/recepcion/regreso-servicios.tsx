'use client';

import {
  ajusteRegreso,
  type RegresoServicio,
  regresoServicio,
  type ResumenOrden,
  resumenOrden,
} from '@tallerlab/contracts';
import { ChevronDown } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { z } from 'zod';
import { CamposVida, leerVida } from '@/components/propuestas/campos-vida';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';
import { plazoDeRegreso } from './regresos';

interface Props {
  readonly orden: ResumenOrden;
  readonly alCambiar: (orden: ResumenOrden) => void;
}

/** Por cada servicio, cuándo debe volver el vehículo y si esa visita ya va incluida. */
export function RegresoServicios({ orden, alCambiar }: Props) {
  const { api, estado } = useSesion();
  const [servicios, setServicios] = useState<readonly RegresoServicio[]>([]);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const editable =
    estado.tipo === 'activa' &&
    ['ADMIN', 'SUPERADMIN', 'MECANICO'].includes(estado.sesion.usuario.rol) &&
    !['PAGADA', 'ENTREGADA', 'CANCELADA'].includes(orden.estado);

  useEffect(() => {
    let vigente = true;
    void api(`/ordenes/${orden.id}/servicios/regreso`, z.array(regresoServicio)).then(
      (lista) => vigente && setServicios(lista),
      () => vigente && setMensaje('No pudimos consultar cuándo debe volver.'),
    );
    return () => {
      vigente = false;
    };
  }, [api, orden.id, orden.version]);

  async function guardar(evento: FormEvent<HTMLFormElement>, lineaId: string) {
    evento.preventDefault();
    const form = new FormData(evento.currentTarget);
    const datos = ajusteRegreso.safeParse({
      version: orden.version,
      ...leerVida(form),
      sinCosto: form.get('sinCosto') === 'on',
    });
    if (!datos.success) {
      setMensaje(datos.error.issues[0]?.message ?? 'Revisa los números.');
      return;
    }
    setGuardando(true);
    try {
      await api(`/ordenes/${orden.id}/servicios/${lineaId}/regreso`, z.null(), {
        metodo: 'PUT',
        cuerpo: datos.data,
      });
      alCambiar(await api(`/ordenes/${orden.id}`, resumenOrden));
      setMensaje('Guardado. Al cliente le avisamos una semana antes y el día que le toque.');
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'No pudimos guardar cuándo vuelve.');
    } finally {
      setGuardando(false);
    }
  }

  const visibles = editable ? servicios : servicios.filter((s) => plazoDeRegreso(s) !== null);
  if (visibles.length === 0) return null;
  return (
    <section aria-label="Cuándo debe volver" className="flex flex-col gap-2 rounded-xl bg-card p-5">
      <h2 className="font-heading text-xl font-semibold">¿Debe volver por algún servicio?</h2>
      {editable && (
        <p className="text-sm text-muted-foreground">
          Toca el servicio y escribe el plazo que le dijiste al cliente.
        </p>
      )}
      <ul className="divide-y divide-border">
        {visibles.map((s) => {
          const plazo = plazoDeRegreso(s);
          const titulo = (
            <>
              <span className="font-medium">{s.descripcion}</span>
              <span className={plazo ? 'text-sm' : 'text-sm text-muted-foreground'}>
                {plazo ?? 'No tiene que volver'}
              </span>
            </>
          );
          return (
            <li key={s.lineaId}>
              {editable ? (
                <details className="group">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 py-2 [&::-webkit-details-marker]:hidden">
                    <span className="flex flex-1 flex-wrap items-center justify-between gap-x-4">
                      {titulo}
                    </span>
                    <ChevronDown
                      aria-hidden
                      className="size-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                    />
                  </summary>
                  <form
                    key={orden.version}
                    onSubmit={(e) => void guardar(e, s.lineaId)}
                    className="pb-4"
                  >
                    <fieldset
                      disabled={guardando}
                      className="flex flex-wrap items-end gap-3 disabled:opacity-60"
                    >
                      <CamposVida
                        vida={s}
                        etiquetas={{
                          km: 'Vuelve en cuántos km',
                          tiempo: 'Vuelve en cuánto tiempo',
                        }}
                      />
                      <label className="flex min-h-12 basis-full cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          name="sinCosto"
                          defaultChecked={s.sinCosto}
                          className="size-6"
                        />
                        Esa visita va sin costo
                      </label>
                      <Button type="submit" className="h-12 px-6 text-base">
                        {guardando ? 'Guardando…' : 'Guardar regreso'}
                      </Button>
                    </fieldset>
                  </form>
                </details>
              ) : (
                <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 py-2">
                  {titulo}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {mensaje && (
        <p role="status" className="text-sm">
          {mensaje}
        </p>
      )}
    </section>
  );
}
