'use client';

import { type HistorialCobros, historialCobros } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { formatoDiaCorto } from '@/lib/fechas';
import { formatoPesos } from '@/lib/formato';
import { useSesion } from '@/lib/sesion';
import { Atajos } from './atajos';
import { PAUSA_MS, seBusca } from './sugerencias';

interface Props {
  readonly motoId: string;
  readonly tipo: 'REPUESTO' | 'MANO_OBRA';
  readonly descripcion: string;
  /** Sin esta función no se propone precio: es del inventario o la pieza la trae el cliente. */
  readonly alElegirPrecio?: ((precio: number) => void) | undefined;
  readonly alElegirMarca?: ((marca: string) => void) | undefined;
}

/** Precio y marcas de la última vez que el taller hizo lo mismo. Sin red se sigue a mano. */
export function CobrosAnteriores({
  motoId,
  tipo,
  descripcion,
  alElegirPrecio,
  alElegirMarca,
}: Props) {
  const historial = useHistorial(motoId, tipo, descripcion);
  const { ultimo, marcas } = historial ?? { ultimo: null, marcas: [] };
  return (
    <>
      {alElegirMarca && marcas.length > 0 && (
        <Atajos
          titulo="Marcas que ya usaste"
          opciones={marcas.map((nombre) => ({ nombre, alTocar: () => alElegirMarca(nombre) }))}
        />
      )}
      {alElegirPrecio && ultimo && (
        <Atajos
          titulo="Lo que cobraste la última vez"
          opciones={[
            {
              nombre: `${formatoPesos(ultimo.precioUnitario)}, ${ultimo.vehiculo}, ${formatoDiaCorto(ultimo.fecha)}`,
              alTocar: () => alElegirPrecio(ultimo.precioUnitario),
            },
          ]}
        />
      )}
    </>
  );
}

function useHistorial(
  motoId: string,
  tipo: Props['tipo'],
  descripcion: string,
): HistorialCobros | null {
  const { api } = useSesion();
  const [resultado, setResultado] = useState<{ clave: string; datos: HistorialCobros } | null>(
    null,
  );
  const texto = descripcion.trim();
  const clave = `/historial-cobros?${new URLSearchParams({ motoId, tipo, descripcion: texto })}`;

  useEffect(() => {
    if (!seBusca(texto)) return;
    let vigente = true;
    const espera = setTimeout(() => {
      api(clave, historialCobros).then(
        (datos) => vigente && setResultado({ clave, datos }),
        () => undefined,
      );
    }, PAUSA_MS);
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [api, clave, texto]);

  // Lo encontrado para otro texto ya no corresponde a lo que se ve escrito.
  return resultado?.clave === clave ? resultado.datos : null;
}
