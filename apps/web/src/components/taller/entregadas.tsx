'use client';

import { ejemploPlaca, entregadasPaginadas } from '@tallerlab/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { Paginacion } from '@/components/paginacion';
import { Placa } from '@/components/placa';
import { Button } from '@/components/ui/button';
import { fechaDe, formatoDiaCorto, formatoHora, hoyColombia, sumarDias } from '@/lib/fechas';
import { formatoPesos } from '@/lib/formato';
import { useLlevarALaVista } from '@/lib/llevar-a-la-vista';
import { useSesion } from '@/lib/sesion';
import { useTaller } from '@/lib/taller';

const DIAS_POR_DEFECTO = 30;

const campo = 'min-h-11 w-full rounded-md border bg-background px-3 py-2';

type Lista = z.infer<typeof entregadasPaginadas>;
interface Filtro {
  readonly placa: string;
  readonly desde: string;
  readonly hasta: string;
}

const ultimosDias = (): Filtro => ({
  placa: '',
  desde: sumarDias(hoyColombia(), -DIAS_POR_DEFECTO),
  hasta: hoyColombia(),
});

export function HistorialEntregadas() {
  const { api } = useSesion();
  /** Lo que se busca: cambia al tocar Filtrar, no mientras se escribe. */
  const [consulta, setConsulta] = useState(() => ({ ...ultimosDias(), pagina: 1 }));
  const [lista, setLista] = useState<Lista | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refLista, llevarALaLista] = useLlevarALaVista<HTMLDivElement>();

  useEffect(() => {
    let vigente = true;
    const { placa, desde, hasta, pagina } = consulta;
    const query = new URLSearchParams({
      desde,
      hasta,
      pagina: String(pagina),
      ...(placa ? { placa } : {}),
    });
    api(`/ordenes/entregadas?${query}`, entregadasPaginadas).then(
      (recibida) => {
        if (!vigente) return;
        setLista(recibida);
        setError(null);
      },
      (e: unknown) =>
        vigente && setError(e instanceof Error ? e.message : 'No se pudo cargar el historial.'),
    );
    return () => {
      vigente = false;
    };
  }, [api, consulta]);

  return (
    <section className="flex flex-col gap-6">
      <h1 className="font-heading text-3xl font-bold">Vehículos entregados</h1>
      <FiltroEntregadas alFiltrar={(filtro) => setConsulta({ ...filtro, pagina: 1 })} />
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!lista && !error && <p className="text-muted-foreground">Cargando…</p>}
      {lista?.total === 0 && (
        <p className="text-muted-foreground">No hay vehículos entregados con ese filtro.</p>
      )}
      {lista && lista.total > 0 && (
        <div ref={refLista} className="flex scroll-mt-20 flex-col gap-4">
          <ul className="flex flex-col gap-2">
            {lista.filas.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/taller/ordenes/${o.id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-card p-3 hover:ring-2 hover:ring-primary"
                >
                  <Placa placa={o.placa} />
                  <span className="flex-1 font-medium">{o.servicio}</span>
                  <span className="font-semibold tabular-nums">{formatoPesos(o.total)}</span>
                  <span className="w-full text-sm text-muted-foreground">
                    Orden {o.numero} · {formatoDiaCorto(fechaDe(o.entregadaEn))}{' '}
                    {formatoHora(o.entregadaEn)} · {o.mecanico ?? 'Sin mecánico asignado'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Paginacion
            nombre="Páginas de entregadas"
            pagina={lista.pagina}
            total={lista.total}
            porPagina={lista.porPagina}
            alIr={(pagina) => {
              setConsulta((actual) => ({ ...actual, pagina }));
              llevarALaLista();
            }}
          />
        </div>
      )}
    </section>
  );
}

function FiltroEntregadas({ alFiltrar }: { readonly alFiltrar: (filtro: Filtro) => void }) {
  const vehiculos = useTaller()?.vehiculos ?? 'AMBOS';
  const [filtro, setFiltro] = useState(ultimosDias);
  const cambiar = (cambio: Partial<Filtro>) => setFiltro((actual) => ({ ...actual, ...cambio }));

  return (
    <form
      className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap"
      onSubmit={(e) => {
        e.preventDefault();
        alFiltrar({ ...filtro, placa: filtro.placa.trim() });
      }}
    >
      <label className="col-span-2 flex flex-col gap-1 text-sm sm:w-44">
        Placa
        <input
          value={filtro.placa}
          maxLength={10}
          onChange={(e) => cambiar({ placa: e.target.value.toUpperCase() })}
          placeholder={ejemploPlaca(vehiculos)}
          className={`${campo} uppercase`}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Desde
        <input
          type="date"
          required
          value={filtro.desde}
          max={filtro.hasta}
          onChange={(e) => cambiar({ desde: e.target.value })}
          className={campo}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Hasta
        <input
          type="date"
          required
          value={filtro.hasta}
          min={filtro.desde}
          onChange={(e) => cambiar({ hasta: e.target.value })}
          className={campo}
        />
      </label>
      <Button type="submit" className="min-h-11">
        Filtrar
      </Button>
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        onClick={() => {
          setFiltro(ultimosDias());
          alFiltrar(ultimosDias());
        }}
      >
        Limpiar
      </Button>
    </form>
  );
}
