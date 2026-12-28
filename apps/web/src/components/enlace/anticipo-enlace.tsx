'use client';

import { type DatosPagoTaller, datosPagoTaller } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { PagoBreb } from '@/components/pago-breb';
import { SubirComprobante } from '@/components/pago/subir-comprobante';
import { peticion } from '@/lib/api';
import { reducirImagen } from '@/lib/reducir-imagen';

interface Props {
  /** Ruta pública de la propuesta: /publico/motos/:token/propuestas/:id */
  readonly ruta: string;
  readonly valor: number;
  readonly tieneComprobante: boolean;
  readonly alSubir: () => void;
}

/** El dueño aprobó un repuesto con pago anticipado: QR del taller y comprobante. */
export function AnticipoEnlace({ ruta, valor, tieneComprobante, alSubir }: Props) {
  const [taller, setTaller] = useState<DatosPagoTaller | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    peticion('/configuracion/pago', datosPagoTaller).then(setTaller, () =>
      setError('No se pudieron cargar los datos de pago del taller.'),
    );
  }, []);

  async function subir(archivo: File): Promise<boolean> {
    setSubiendo(true);
    setProgreso(0);
    setError(null);
    try {
      const datos = new FormData();
      datos.append('comprobante', await reducirImagen(archivo));
      await peticion(`${ruta}/comprobante`, z.null(), {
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
        <PagoBreb
          total={valor}
          llave={taller.llaveBreb}
          banco={taller.banco}
          qrUrl={taller.tieneQr ? '/api/configuracion/qr' : null}
        />
      )}
      <SubirComprobante
        tieneComprobante={tieneComprobante}
        subiendo={subiendo}
        progreso={progreso}
        ayuda="Captura de pantalla o PDF de la transferencia. El taller revisa que llegó."
        alElegir={subir}
      />
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
