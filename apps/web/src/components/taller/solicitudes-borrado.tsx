'use client';

import { type SolicitudBorrado, solicitudBorrado } from '@tallerlab/contracts';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';

const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'long' });

/**
 * Clientes que pidieron borrar sus datos. Solo la administración lo ve.
 * Al borrar se quitan nombre, celular, correo y documento, y se cierra su acceso;
 * motos, órdenes y pagos se conservan por la contabilidad y las garantías.
 */
export function SolicitudesBorrado({ alBorrar }: { readonly alBorrar: () => void }) {
  const { api } = useSesion();
  const [solicitudes, setSolicitudes] = useState<readonly SolicitudBorrado[]>([]);
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  const cargar = useCallback(
    () =>
      api('/clientes/solicitudes-borrado', z.array(solicitudBorrado)).then(setSolicitudes, () =>
        setMensaje({ tipo: 'error', texto: 'No se pudieron cargar las solicitudes de borrado.' }),
      ),
    [api],
  );

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function borrar(s: SolicitudBorrado) {
    try {
      await api(`/clientes/${s.clienteId}/borrar-datos`, z.null(), { metodo: 'POST' });
      setConfirmando(null);
      setMensaje({ tipo: 'ok', texto: `Datos de ${s.nombre} borrados.` });
      await cargar();
      alBorrar();
    } catch {
      setMensaje({ tipo: 'error', texto: 'No se pudieron borrar los datos. Intenta de nuevo.' });
    }
  }

  if (solicitudes.length === 0 && !mensaje) return null;

  return (
    <section
      aria-labelledby="titulo-borrado"
      className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4"
    >
      <div>
        <h2 id="titulo-borrado" className="font-heading text-xl font-semibold">
          Solicitudes de borrado de datos ({solicitudes.length})
        </h2>
        <p className="text-sm text-muted-foreground">
          Por ley hay que atenderlas. Al borrar se quitan nombre, celular, correo y documento y el
          cliente pierde el acceso. Vehículos, órdenes y pagos se conservan para la contabilidad.
        </p>
      </div>
      <ul className="divide-y divide-border">
        {solicitudes.map((s) => (
          <li key={s.clienteId} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{s.nombre}</p>
              <p className="text-sm text-muted-foreground">
                Pedido el {fecha(s.solicitadoEn)}
                {s.telefono && ` · ${s.telefono}`}
                {s.placas.length > 0 && ` · ${s.placas.join(', ')}`}
              </p>
            </div>
            {confirmando === s.clienteId ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm">No se puede deshacer.</span>
                <Button type="button" variant="destructive" onClick={() => void borrar(s)}>
                  Sí, borrar datos
                </Button>
                <Button type="button" variant="outline" onClick={() => setConfirmando(null)}>
                  Cancelar
                </Button>
              </div>
            ) : (
              <Button type="button" variant="outline" onClick={() => setConfirmando(s.clienteId)}>
                Borrar datos
              </Button>
            )}
          </li>
        ))}
      </ul>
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
