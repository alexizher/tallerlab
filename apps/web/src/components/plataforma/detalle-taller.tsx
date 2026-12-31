'use client';

import {
  type AccionPanelTaller,
  type FichaPanelPlataforma,
  fichaPanelPlataforma,
} from '@tallerlab/contracts';
import { ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ErrorApi, peticion } from '@/lib/api';
import { RUTA, textoError } from './comun';
import { Ficha } from './ficha-taller';
import type { VistaTaller } from './ubicacion-panel';

/** Página de un taller. Se monta con `key` por taller. */
export function DetalleTaller({
  id,
  vista,
  token,
  salir,
  alVer,
  alVolver,
  alCambiar,
}: {
  readonly id: string;
  readonly vista: VistaTaller;
  readonly token: string;
  readonly salir: () => void;
  readonly alVer: (vista: VistaTaller) => void;
  readonly alVolver: () => void;
  /** Avisa a la lista: puede haber cambiado el estado o el plan. */
  readonly alCambiar: () => void;
}) {
  const [ficha, setFicha] = useState<FichaPanelPlataforma | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    peticion(`${RUTA}/talleres/${id}`, fichaPanelPlataforma, { token }).then(
      (datos) => {
        if (!vigente) return;
        setFicha(datos);
        setError(null);
      },
      (fallo: unknown) => {
        if (!vigente) return;
        if (fallo instanceof ErrorApi && fallo.status === 401) salir();
        else setError(textoError(fallo));
      },
    );
    return () => {
      vigente = false;
    };
  }, [id, salir, token]);

  const actualizar = useCallback(
    (nueva: FichaPanelPlataforma) => {
      setFicha(nueva);
      alCambiar();
    },
    [alCambiar],
  );

  async function aplicar(accion: AccionPanelTaller) {
    try {
      actualizar(
        await peticion(`${RUTA}/talleres/${id}/acciones`, fichaPanelPlataforma, {
          token,
          metodo: 'POST',
          cuerpo: accion,
        }),
      );
      return true;
    } catch (fallo) {
      if (fallo instanceof ErrorApi && fallo.status === 401) {
        salir();
        return false;
      }
      throw fallo;
    }
  }

  return (
    <section aria-label="Ficha del taller" className="space-y-5">
      <Button type="button" variant="outline" onClick={alVolver}>
        <ArrowLeft aria-hidden />
        Volver a talleres
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!ficha && !error && <p role="status">Cargando taller…</p>}
      {ficha && (
        <Ficha
          ficha={ficha}
          vista={vista}
          token={token}
          salir={salir}
          alVer={alVer}
          alCambiar={actualizar}
          aplicar={aplicar}
        />
      )}
    </section>
  );
}
