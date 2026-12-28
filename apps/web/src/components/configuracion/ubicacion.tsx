'use client';

import {
  type ConfiguracionTaller,
  configuracionTaller,
  type UbicacionTaller as Ubicacion,
} from '@tallerlab/contracts';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';
import { Aviso, type Mensaje, textoError } from './campo';

const ESPERA_GPS_MS = 20_000;
/** Con un error mayor, el taller saldría a varias cuadras de donde está. */
const PRECISION_MAXIMA_M = 500;

const ERROR_GPS: Readonly<Record<number, string>> = {
  1: 'El navegador no tiene permiso para ver tu ubicación. Actívalo en los ajustes del sitio.',
  2: 'No se encontró tu ubicación. Prueba desde un celular con el GPS encendido.',
  3: 'El GPS tardó mucho en responder. Inténtalo otra vez cerca de una ventana.',
};

function ubicacionActual(): Promise<Ubicacion> {
  return new Promise((resolver, rechazar) => {
    if (!('geolocation' in navigator)) {
      rechazar(new Error('Este navegador no puede dar tu ubicación.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        coords.accuracy <= PRECISION_MAXIMA_M
          ? resolver({ latitud: coords.latitude, longitud: coords.longitude })
          : rechazar(
              new Error('La ubicación no es exacta. Prueba desde un celular con el GPS encendido.'),
            ),
      (e) => rechazar(new Error(ERROR_GPS[e.code] ?? 'No se encontró tu ubicación.')),
      { enableHighAccuracy: true, timeout: ESPERA_GPS_MS },
    );
  });
}

interface Props {
  readonly configuracion: ConfiguracionTaller;
  readonly alCambiar: (c: ConfiguracionTaller) => void;
}

export function UbicacionTaller({ configuracion, alCambiar }: Props) {
  const { api } = useSesion();
  const [mensaje, setMensaje] = useState<Mensaje>(null);
  const [ocupado, setOcupado] = useState(false);
  const { ubicacion } = configuracion;

  async function guardar(obtener: () => Promise<Ubicacion | null>, texto: string) {
    setOcupado(true);
    setMensaje(null);
    try {
      const nueva = await obtener();
      alCambiar(
        await api('/configuracion', configuracionTaller, {
          metodo: 'PATCH',
          cuerpo: { ubicacion: nueva },
        }),
      );
      setMensaje({ tipo: 'ok', texto });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section
      aria-labelledby="titulo-ubicacion"
      className="flex max-w-lg flex-col items-start gap-4"
    >
      <h2 id="titulo-ubicacion" className="font-heading text-2xl font-bold">
        Ubicación
      </h2>
      <p className="text-muted-foreground">
        Si la guardas, tu taller aparece cuando alguien busca talleres cercanos en el bot de
        Telegram. Hazlo desde un celular, dentro del taller.
      </p>
      {ubicacion ? (
        <p>
          Tu taller aparece en la búsqueda.{' '}
          <a
            href={`https://www.google.com/maps?q=${ubicacion.latitud},${ubicacion.longitud}`}
            target="_blank"
            rel="noreferrer"
            className="text-primary underline"
          >
            Ver el punto en el mapa
          </a>
        </p>
      ) : (
        <p>Tu taller no aparece en la búsqueda.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={ocupado}
          onClick={() => void guardar(ubicacionActual, 'Ubicación guardada')}
        >
          {ubicacion ? 'Actualizar con mi ubicación' : 'Usar mi ubicación actual'}
        </Button>
        {ubicacion && (
          <Button
            type="button"
            variant="outline"
            disabled={ocupado}
            onClick={() => void guardar(() => Promise.resolve(null), 'Ubicación quitada')}
          >
            Dejar de aparecer
          </Button>
        )}
      </div>
      <Aviso mensaje={mensaje} />
    </section>
  );
}
