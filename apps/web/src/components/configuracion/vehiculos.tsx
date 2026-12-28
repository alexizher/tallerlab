'use client';

import { type ConfiguracionTaller, configuracionTaller } from '@tallerlab/contracts';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';
import { Aviso, type Mensaje, textoError } from './campo';
import { OpcionesVehiculos } from './opciones-vehiculos';

interface Props {
  readonly configuracion: ConfiguracionTaller;
  readonly alCambiar: (c: ConfiguracionTaller) => void;
}

export function VehiculosTaller({ configuracion, alCambiar }: Props) {
  const { api } = useSesion();
  const [vehiculos, setVehiculos] = useState(configuracion.vehiculos);
  const [mensaje, setMensaje] = useState<Mensaje>(null);
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    setGuardando(true);
    try {
      alCambiar(
        await api('/configuracion', configuracionTaller, {
          metodo: 'PATCH',
          cuerpo: { vehiculos },
        }),
      );
      setMensaje({ tipo: 'ok', texto: 'Cambio guardado.' });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section aria-labelledby="titulo-vehiculos" className="flex max-w-xl flex-col gap-6">
      <div>
        <h2 id="titulo-vehiculos" className="font-heading text-2xl font-bold">
          Vehículos
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          La placa dice si es moto o carro. El taller y sus clientes solo pueden registrar los tipos
          que escojas aquí. Los vehículos que ya están registrados se conservan.
        </p>
      </div>
      <OpcionesVehiculos valor={vehiculos} alCambiar={setVehiculos} />
      <Button
        type="button"
        className="self-start"
        disabled={guardando}
        onClick={() => void guardar()}
      >
        Guardar vehículos
      </Button>
      <Aviso mensaje={mensaje} />
    </section>
  );
}
