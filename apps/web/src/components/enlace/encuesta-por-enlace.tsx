'use client';

import {
  type EncuestaPorEnlace as Encuesta,
  encuestaPorEnlace,
  type EncuestaRespondida,
  encuestaRespondida,
} from '@tallerlab/contracts';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { FormularioEncuesta, InvitacionResena } from '@/components/cliente/formulario-encuesta';
import { peticion } from '@/lib/api';

/** El cliente califica la orden entregada con el enlace que recibió, sin cuenta. */
export function EncuestaPorEnlace() {
  const { token } = useParams<{ token: string }>();
  const ruta = `/publico/encuestas/${encodeURIComponent(token)}`;
  const [encuesta, setEncuesta] = useState<Encuesta | null>(null);
  const [respondida, setRespondida] = useState<EncuestaRespondida | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    peticion(ruta, encuestaPorEnlace).then(
      (datos) => vigente && setEncuesta(datos),
      (e: unknown) =>
        vigente && setError(e instanceof Error ? e.message : 'No se pudo abrir la encuesta.'),
    );
    return () => {
      vigente = false;
    };
  }, [ruta]);

  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-heading text-3xl font-semibold">¿Cómo te atendimos?</h1>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!encuesta && !error && <p role="status">Cargando…</p>}
      {respondida && (
        <div role="status" className="flex flex-col gap-2">
          <p>Gracias por contarnos.</p>
          <InvitacionResena url={respondida.resenaUrl} />
        </div>
      )}
      {encuesta && !respondida && (
        <>
          <p>Califica el servicio de tu {encuesta.vehiculo}.</p>
          <FormularioEncuesta
            enviar={async (cuerpo) =>
              setRespondida(await peticion(ruta, encuestaRespondida, { metodo: 'POST', cuerpo }))
            }
          />
        </>
      )}
    </section>
  );
}
