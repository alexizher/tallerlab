'use client';

import {
  cotizacionPublica,
  type CotizacionPublica,
  type DecisionCotizacion,
} from '@tallerlab/contracts';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DetalleCotizacion } from '@/components/cotizaciones/detalle';
import { peticion } from '@/lib/api';

export function CotizacionPorEnlace() {
  const { token } = useParams<{ token: string }>();
  const ruta = `/cotizaciones/enlace/${encodeURIComponent(token)}`;
  const [cotizacion, setCotizacion] = useState<CotizacionPublica | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let vigente = true;
    peticion(ruta, cotizacionPublica).then(
      (datos) => {
        if (vigente) setCotizacion(datos);
      },
      (fallo: unknown) => {
        if (vigente) setError(mensaje(fallo));
      },
    );
    return () => {
      vigente = false;
    };
  }, [ruta]);

  async function responder(decision: DecisionCotizacion) {
    setEnviando(true);
    setError(null);
    try {
      setCotizacion(
        await peticion(ruta, cotizacionPublica, { metodo: 'POST', cuerpo: { decision } }),
      );
    } catch (fallo) {
      setError(mensaje(fallo));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="space-y-4">
      <h1 className="font-heading text-3xl font-semibold">Tu cotización</h1>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!cotizacion && !error && <p role="status">Cargando cotización…</p>}
      {cotizacion && (
        <>
          <p className="text-lg">{cotizacion.vehiculo}</p>
          <DetalleCotizacion cotizacion={cotizacion} />
          {cotizacion.estado === 'ENVIADA' && (
            <div className="flex flex-wrap gap-2">
              <Button disabled={enviando} onClick={() => void responder('ACEPTADA')}>
                Aceptar cotización
              </Button>
              <Button
                variant="outline"
                disabled={enviando}
                onClick={() => void responder('RECHAZADA')}
              >
                Rechazar cotización
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function mensaje(fallo: unknown) {
  return fallo instanceof Error ? fallo.message : 'No se pudo consultar la cotización.';
}
