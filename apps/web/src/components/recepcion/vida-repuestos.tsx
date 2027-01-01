'use client';

import {
  ajusteVidaRepuesto,
  vidaRepuestoOrden,
  resumenOrden,
  type ResumenOrden,
  type VidaRepuestoOrden,
} from '@tallerlab/contracts';
import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { useSesion } from '@/lib/sesion';
import { CamposVida, leerVida } from '@/components/propuestas/campos-vida';
import { Button } from '@/components/ui/button';

export function VidaRepuestos({
  orden,
  alCambiar,
}: {
  orden: ResumenOrden;
  alCambiar: (o: ResumenOrden) => void;
}) {
  const { api, estado } = useSesion();
  const [vidas, setVidas] = useState<readonly VidaRepuestoOrden[]>([]);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [guardando, setGuardando] = useState<string | null>(null);
  const editable =
    estado.tipo === 'activa' &&
    ['ADMIN', 'SUPERADMIN', 'MECANICO'].includes(estado.sesion.usuario.rol) &&
    !['PAGADA', 'ENTREGADA', 'CANCELADA'].includes(orden.estado);
  useEffect(() => {
    let vigente = true;
    void api(`/ordenes/${orden.id}/repuestos/vida`, z.array(vidaRepuestoOrden)).then(
      (v) => {
        if (vigente) setVidas(v);
      },
      () => {
        if (vigente) setMensaje('No pudimos consultar cada cuánto se cambian las piezas.');
      },
    );
    return () => {
      vigente = false;
    };
  }, [api, orden.id, orden.version]);

  async function guardar(evento: FormEvent<HTMLFormElement>, lineaId: string) {
    evento.preventDefault();
    const form = new FormData(evento.currentTarget);
    const datos = ajusteVidaRepuesto.safeParse({ version: orden.version, ...leerVida(form) });
    if (!datos.success) {
      setMensaje('Revisa los números: deben ser mayores que cero y de máximo cien años.');
      return;
    }
    setGuardando(lineaId);
    try {
      await api(`/ordenes/${orden.id}/repuestos/${lineaId}/vida`, z.null(), {
        metodo: 'PUT',
        cuerpo: datos.data,
      });
      alCambiar(await api(`/ordenes/${orden.id}`, resumenOrden));
      setMensaje('Guardado. Al entregar el vehículo empieza a contar.');
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'No pudimos guardar el cambio.');
    } finally {
      setGuardando(null);
    }
  }

  if (!vidas.length && !mensaje) return null;
  return (
    <section className="flex flex-col gap-4 rounded-xl bg-card p-5">
      <h2 className="font-heading text-xl font-semibold">¿Cada cuánto se cambia lo que pusiste?</h2>
      <p className="text-sm text-muted-foreground">
        El número que ves es una sugerencia. Escribe el de la pieza que pusiste: por km, por tiempo
        o ambos, y cuenta lo que llegue primero. Con eso se le avisa al cliente. Guarda antes de
        confirmar el pago.
      </p>
      {vidas.map((v) => (
        <form
          key={v.lineaId}
          onSubmit={(e) => void guardar(e, v.lineaId)}
          className="flex flex-col gap-3 border-t pt-3"
        >
          <h3 className="font-medium">{v.descripcion}</h3>
          {v.vidaKm === null && v.vidaTiempo === null && (
            <p className="text-sm text-muted-foreground">
              Sin km ni tiempo no se le avisará al cliente cuándo cambiarla.
            </p>
          )}
          <fieldset
            disabled={!editable || guardando !== null}
            className="flex flex-wrap items-end gap-3 disabled:opacity-60"
          >
            <CamposVida vida={v} />
            {editable && (
              <Button type="submit" className="h-12 px-6 text-base">
                {guardando === v.lineaId ? 'Guardando…' : 'Guardar'}
              </Button>
            )}
          </fieldset>
        </form>
      ))}
      {mensaje && (
        <p role="status" className="text-sm">
          {mensaje}
        </p>
      )}
    </section>
  );
}
