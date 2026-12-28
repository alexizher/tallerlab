'use client';

import { configuracionTaller, type ConfiguracionTaller } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { PagoBreb } from '@/components/pago-breb';
import { SubirComprobante } from '@/components/pago/subir-comprobante';
import { reducirImagen } from '@/lib/reducir-imagen';
import { useSesion } from '@/lib/sesion';
import { useQrTaller } from '@/lib/use-qr-taller';

interface Props {
  readonly propuestaId: string;
  readonly valor: number;
  readonly tieneComprobante: boolean;
  /** Se llama después de subir, para recargar la lista de repuestos. */
  readonly alSubir: () => void;
}

/** El dueño con cuenta aprobó un repuesto con pago anticipado: QR del taller y comprobante. */
export function AnticipoCuenta({ propuestaId, valor, tieneComprobante, alSubir }: Props) {
  const { api } = useSesion();
  const [taller, setTaller] = useState<ConfiguracionTaller | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [errorConfig, setErrorConfig] = useState<string | null>(null);
  const qrUrl = useQrTaller(taller?.tieneQr ?? false, 0);

  useEffect(() => {
    api('/configuracion', configuracionTaller).then(
      (t) => {
        setTaller(t);
        setErrorConfig(null);
      },
      () => setErrorConfig('No se pudieron cargar los datos de pago del taller.'),
    );
  }, [api]);

  async function subir(archivo: File): Promise<boolean> {
    setSubiendo(true);
    setProgreso(0);
    setError(null);
    try {
      const datos = new FormData();
      datos.append('comprobante', await reducirImagen(archivo));
      await api(`/propuestas/${propuestaId}/comprobante`, z.null(), {
        metodo: 'PUT',
        cuerpo: datos,
        alProgresar: setProgreso,
      });
      alSubir();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo subir el comprobante');
      return false;
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium">
        Paga este repuesto para que el taller lo pida. Cuando confirme el pago, sigue el trabajo.
      </p>
      {taller && (
        <PagoBreb total={valor} llave={taller.llaveBreb} banco={taller.banco} qrUrl={qrUrl} />
      )}
      <SubirComprobante
        tieneComprobante={tieneComprobante}
        subiendo={subiendo}
        progreso={progreso}
        ayuda="Captura de pantalla o PDF de la transferencia. El taller revisa que llegó."
        alElegir={subir}
      />
      {[errorConfig, error].map(
        (mensaje) =>
          mensaje && (
            <p key={mensaje} role="alert" className="text-destructive">
              {mensaje}
            </p>
          ),
      )}
    </div>
  );
}
