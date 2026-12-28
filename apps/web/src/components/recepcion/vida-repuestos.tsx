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
        if (vigente) setMensaje('No pudimos consultar la vida de los repuestos.');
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
      setMensaje('Revisa la vida: usa valores positivos y como máximo cien años.');
      return;
    }
    setGuardando(lineaId);
    try {
      await api(`/ordenes/${orden.id}/repuestos/${lineaId}/vida`, z.null(), {
        metodo: 'PUT',
        cuerpo: datos.data,
      });
      alCambiar(await api(`/ordenes/${orden.id}`, resumenOrden));
      setMensaje(
        'Vida del repuesto guardada. Se incluirá en el próximo mantenimiento al entregar.',
      );
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'No pudimos guardar la vida del repuesto.');
    } finally {
      setGuardando(null);
    }
  }

  if (!vidas.length && !mensaje) return null;
  return (
    <section className="flex flex-col gap-4 rounded-xl bg-card p-5">
      <h2 className="font-heading text-xl font-semibold">Vida de los repuestos que instalaste</h2>
      <p className="text-sm text-muted-foreground">
        Viene sugerida del catálogo. Ajusta según lo que pusiste: por km, tiempo o lo que llegue
        primero. Deja ambos vacíos si no se cambia por uso. Guarda antes de confirmar el pago.
      </p>
      {vidas.map((v) => (
        <form
          key={v.lineaId}
          onSubmit={(e) => void guardar(e, v.lineaId)}
          className="flex flex-col gap-3 border-t pt-3"
        >
          <h3 className="font-medium">{v.descripcion}</h3>
          <fieldset
            disabled={!editable || guardando !== null}
            className="flex flex-wrap items-end gap-3 disabled:opacity-60"
          >
            <CamposVida vida={v} />
            {editable && (
              <Button type="submit">
                {guardando === v.lineaId ? 'Guardando…' : 'Guardar vida'}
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
