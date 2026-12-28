'use client';

import {
  type DatosPagoTaller,
  datosPagoTaller,
  type PagoEnEnlace,
  pagoEnEnlace,
} from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { PagoBreb } from '@/components/pago-breb';
import { peticion } from '@/lib/api';
import { reducirImagen } from '@/lib/reducir-imagen';
import { DetallePagos } from '@/components/pago/resumen-pagos';
import { SubirComprobante } from '@/components/pago/subir-comprobante';

interface Props {
  readonly token: string;
  /** Cambia cuando la vista se recarga, para ver si la moto ya quedó lista. */
  readonly version: number;
}

/** Cuando la moto está lista, el dueño paga y sube el comprobante desde el enlace. */
export function PagoEnlace({ token, version }: Props) {
  const [pago, setPago] = useState<PagoEnEnlace | null>(null);
  const [taller, setTaller] = useState<DatosPagoTaller | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const base = `/publico/motos/${encodeURIComponent(token)}/pago`;

  useEffect(() => {
    peticion(base, pagoEnEnlace.nullable()).then(setPago, () => undefined);
  }, [base, version]);

  useEffect(() => {
    if (pago && !taller)
      peticion('/configuracion/pago', datosPagoTaller).then(setTaller, () =>
        setError('No se pudieron cargar los datos de pago del taller.'),
      );
  }, [pago, taller]);

  async function subir(archivo: File): Promise<boolean> {
    setSubiendo(true);
    setProgreso(0);
    setError(null);
    try {
      const datos = new FormData();
      datos.append('comprobante', await reducirImagen(archivo));
      await peticion(`${base}/comprobante`, z.null(), {
        metodo: 'PUT',
        cuerpo: datos,
        alProgresar: setProgreso,
      });
      setPago((p) => (p ? { ...p, tieneComprobante: true } : p));
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo subir el comprobante');
      return false;
    } finally {
      setSubiendo(false);
    }
  }

  if (!pago) return null;
  if (!taller)
    return error ? (
      <p role="alert" className="text-destructive">
        {error}
      </p>
    ) : null;

  if (pago.saldo <= 0) {
    return (
      <section className="flex flex-col gap-3 rounded-xl bg-card p-4">
        <h2 className="font-heading text-xl font-semibold">Tu vehículo está listo</h2>
        <p>Los anticipos cubren la orden: no tienes saldo por pagar.</p>
        <DetallePagos resumen={pago} />
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-heading text-xl font-semibold">
        Tu vehículo está listo: paga para recogerlo
      </h2>
      {pago.pagos.length > 0 && (
        <div className="rounded-xl bg-card p-4">
          <DetallePagos resumen={pago} />
        </div>
      )}
      <PagoBreb
        total={pago.saldo}
        llave={taller.llaveBreb}
        banco={taller.banco}
        qrUrl={taller.tieneQr ? '/api/configuracion/qr' : null}
      />
      <SubirComprobante
        tieneComprobante={pago.tieneComprobante}
        subiendo={subiendo}
        progreso={progreso}
        ayuda="Captura de pantalla o PDF de la transferencia. El taller revisa que llegó y te entrega el vehículo."
        alElegir={subir}
      />
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
