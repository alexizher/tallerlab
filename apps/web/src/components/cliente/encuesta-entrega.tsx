'use client';

import { configuracionTaller, type ResumenOrden, resumenOrden } from '@tallerlab/contracts';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';
import { FormularioEncuesta, InvitacionResena } from './formulario-encuesta';

const CLAVE_OMITIDA = 'encuesta-omitida:';

interface EncuestaEntregaProps {
  orden: ResumenOrden;
  alResponder: (orden: ResumenOrden) => void;
}

const sinSuscripcion = () => () => undefined;

function leerOmitida(ordenId: string): boolean {
  try {
    return localStorage.getItem(CLAVE_OMITIDA + ordenId) === '1';
  } catch {
    return false;
  }
}

function guardarOmitida(ordenId: string): void {
  try {
    localStorage.setItem(CLAVE_OMITIDA + ordenId, '1');
  } catch {
    // Sin almacenamiento solo se pierde el recuerdo de "ahora no".
  }
}

function EncuestaRespondida({ estrellas }: { readonly estrellas: number }) {
  const { api } = useSesion();
  const [resenaUrl, setResenaUrl] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    api('/configuracion', configuracionTaller).then(
      (c) => vigente && setResenaUrl(c.resenaUrl),
      // La invitación es opcional: si no carga, queda el agradecimiento.
      () => undefined,
    );
    return () => {
      vigente = false;
    };
  }, [api]);

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-card p-4">
      <p>Calificaste el servicio con {estrellas} de 5. Gracias por contarnos.</p>
      <InvitacionResena url={resenaUrl} />
    </div>
  );
}

/** Encuesta opcional al recibir la moto. "Ahora no" la esconde en este navegador. */
export function EncuestaEntrega({ orden, alResponder }: EncuestaEntregaProps) {
  const { api } = useSesion();
  // En el servidor no hay localStorage: se asume omitida para no mostrarla y luego quitarla.
  const omitidaAntes = useSyncExternalStore(
    sinSuscripcion,
    () => leerOmitida(orden.id),
    () => true,
  );
  const [omitidaAhora, setOmitidaAhora] = useState(false);

  if (orden.encuesta) return <EncuestaRespondida estrellas={orden.encuesta.estrellas} />;
  if (omitidaAntes || omitidaAhora) return null;

  return (
    <section
      aria-labelledby="encuesta-titulo"
      className="flex flex-col gap-4 rounded-xl border-l-4 border-primary bg-card p-5"
    >
      <div>
        <h2 id="encuesta-titulo" className="font-heading text-xl font-semibold">
          ¿Cómo te atendimos?
        </h2>
        <p className="text-sm text-muted-foreground">Es opcional y toma un momento.</p>
      </div>
      <FormularioEncuesta
        enviar={async (cuerpo) =>
          alResponder(
            await api(`/ordenes/${orden.id}/encuesta`, resumenOrden, { metodo: 'POST', cuerpo }),
          )
        }
      >
        <Button
          variant="outline"
          onClick={() => {
            guardarOmitida(orden.id);
            setOmitidaAhora(true);
          }}
        >
          Ahora no
        </Button>
      </FormularioEncuesta>
    </section>
  );
}
