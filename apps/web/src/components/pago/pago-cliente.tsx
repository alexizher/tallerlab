'use client';

import {
  configuracionTaller,
  type ConfiguracionTaller,
  type ResumenOrden,
  type ResumenPagos,
  resumenPagos,
} from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { PagoBreb } from '@/components/pago-breb';
import { useSesion } from '@/lib/sesion';
import { useQrTaller } from '@/lib/use-qr-taller';
import { reducirImagen } from '@/lib/reducir-imagen';
import { DetallePagos } from './resumen-pagos';
import { SubirComprobante } from './subir-comprobante';

/** Lo que ve el cliente cuando su moto está lista: cómo pagar y subir el comprobante. */
export function PagoCliente({ orden, alCambiar }: { orden: ResumenOrden; alCambiar: () => void }) {
  const { api } = useSesion();
  const [taller, setTaller] = useState<ConfiguracionTaller | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorTaller, setErrorTaller] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [pagos, setPagos] = useState<ResumenPagos | null>(null);
  const qrUrl = useQrTaller(taller?.tieneQr ?? false, 0);

  useEffect(() => {
    api(`/ordenes/${orden.id}/pagos`, resumenPagos).then(
      (p) => {
        setPagos(p);
        setError(null);
      },
      () => setError('No se pudieron cargar los pagos de la orden.'),
    );
  }, [api, orden.id, orden.version]);

  useEffect(() => {
    api('/configuracion', configuracionTaller).then(setTaller, () =>
      setErrorTaller('No se pudieron cargar los datos de pago del taller.'),
    );
  }, [api]);

  async function subir(archivo: File): Promise<boolean> {
    setSubiendo(true);
    setProgreso(0);
    setError(null);
    try {
      const datos = new FormData();
      datos.append('comprobante', await reducirImagen(archivo));
      await api(`/ordenes/${orden.id}/comprobante`, z.null(), {
        metodo: 'PUT',
        cuerpo: datos,
        alProgresar: setProgreso,
      });
      alCambiar();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo subir el comprobante');
      return false;
    } finally {
      setSubiendo(false);
    }
  }

  const falla = errorTaller ?? error;
  if (!taller || !pagos) return falla ? <p role="alert">{falla}</p> : null;

  if (pagos.saldo <= 0) {
    return (
      <section className="flex flex-col gap-3 rounded-xl bg-card p-4">
        <p className="font-medium">Ya pagaste todo con los anticipos.</p>
        <DetallePagos resumen={pagos} />
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      {pagos.pagos.length > 0 && (
        <div className="rounded-xl bg-card p-4">
          <DetallePagos resumen={pagos} />
        </div>
      )}
      <PagoBreb total={pagos.saldo} llave={taller.llaveBreb} banco={taller.banco} qrUrl={qrUrl} />
      <SubirComprobante
        tieneComprobante={orden.tieneComprobante}
        subiendo={subiendo}
        progreso={progreso}
        ayuda="Captura de pantalla o PDF de la transferencia. El taller confirma el pago."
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
