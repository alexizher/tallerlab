'use client';

import { ejemploPlaca } from '@tallerlab/contracts';
import { useState } from 'react';
import { Campo } from '@/components/configuracion/campo';
import { useTaller } from '@/lib/taller';
import { CamposMarcaModelo } from './campos-marca-modelo';

/** Placa, marca, modelo, año, motor y cilindraje. La placa dice si es moto o carro. */
export function CamposVehiculo({
  placaInicial = '',
  anioOpcional = false,
}: {
  readonly placaInicial?: string;
  readonly anioOpcional?: boolean;
}) {
  const vehiculos = useTaller()?.vehiculos ?? 'AMBOS';
  const [placa, setPlaca] = useState(placaInicial);
  return (
    <>
      <Campo
        etiqueta="Placa"
        name="placa"
        placeholder={ejemploPlaca(vehiculos)}
        value={placa}
        onChange={(e) => setPlaca(e.target.value)}
        required
        autoCapitalize="characters"
        ayuda={
          vehiculos === 'CARROS' ? undefined : 'Moto vieja sin letra al final: escríbela así, ABC12'
        }
      />
      <CamposMarcaModelo placa={placa} anioOpcional={anioOpcional} />
    </>
  );
}
