'use client';

import {
  type FotosInstalacion,
  fotosInstalacion,
  type MomentoFoto,
  momentoFoto,
  NOMBRE_MOMENTO,
} from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { reducirImagen } from '@/lib/reducir-imagen';
import { useSesion } from '@/lib/sesion';
import { FotosDeRepuesto, rutaFoto } from './fotos-de-repuesto';

interface Props {
  readonly ordenId: string;
  /** Cambia cuando la orden puede tener repuestos nuevos. */
  readonly version: number;
  /** El mecánico las sube; el dueño solo ve las que haya. */
  readonly editable?: boolean;
}

export function FotosInstalacionOrden({ ordenId, version, editable = false }: Props) {
  const { api } = useSesion();
  const [repuestos, setRepuestos] = useState<readonly FotosInstalacion[]>([]);
  const [recarga, setRecarga] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    void api(`/ordenes/${ordenId}/repuestos/fotos`, z.array(fotosInstalacion)).then(
      (lista) => {
        if (!vigente) return;
        setRepuestos(lista);
        setError(null);
      },
      () => {
        if (vigente) setError('No se pudieron cargar las fotos de los repuestos.');
      },
    );
    return () => {
      vigente = false;
    };
  }, [api, ordenId, version, recarga]);

  const visibles = editable ? repuestos : repuestos.filter((r) => r.fotos.length > 0);
  if (visibles.length === 0 && !error) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-heading text-xl font-semibold">Fotos de la instalación</h2>
      {editable && (
        <p className="text-sm text-muted-foreground">
          Opcionales. El cliente las ve en su orden y respaldan un reclamo de garantía. Al entregar
          el vehículo ya no se pueden cambiar.
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {visibles.map((r) => (
          <li key={r.lineaId} className="flex flex-col gap-3 rounded-xl bg-card p-4">
            <h3 className="font-medium">{r.descripcion}</h3>
            <FotosDeRepuesto repuesto={r} />
            {editable && (
              <div className="flex flex-wrap gap-2">
                {momentoFoto.options.map((momento) => (
                  <SubirFoto
                    key={momento}
                    repuesto={r}
                    momento={momento}
                    alGuardar={() => setRecarga((n) => n + 1)}
                  />
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

function SubirFoto({
  repuesto,
  momento,
  alGuardar,
}: {
  repuesto: FotosInstalacion;
  momento: MomentoFoto;
  alGuardar: () => void;
}) {
  const { api } = useSesion();
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const yaHay = repuesto.fotos.some((f) => f.momento === momento);

  async function subir(archivo: File) {
    setSubiendo(true);
    setError(null);
    try {
      const datos = new FormData();
      datos.append('foto', await reducirImagen(archivo));
      await api(rutaFoto(repuesto, momento), z.null(), { metodo: 'PUT', cuerpo: datos });
      alGuardar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar la foto');
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <label className="flex min-h-11 cursor-pointer items-center rounded-lg border px-4 text-sm font-medium focus-within:ring-3 focus-within:ring-ring/50">
        {subiendo
          ? 'Guardando…'
          : `${yaHay ? 'Cambiar' : 'Agregar'} ${NOMBRE_MOMENTO[momento].toLowerCase()}`}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          disabled={subiendo}
          aria-label={`${NOMBRE_MOMENTO[momento]} de ${repuesto.descripcion}`}
          className="sr-only"
          onChange={(e) => {
            const archivo = e.target.files?.[0];
            e.target.value = '';
            if (archivo) void subir(archivo);
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
