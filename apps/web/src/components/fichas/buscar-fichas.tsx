'use client';

import {
  atiende,
  type FichaResumen,
  fichaResumen,
  type OrdenEnTablero,
  ordenEnTablero,
} from '@tallerlab/contracts';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Placa } from '@/components/placa';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ESTADO } from '@/lib/estados-orden';
import { useSesion } from '@/lib/sesion';
import { useTaller } from '@/lib/taller';
import { porMarca } from './agrupar';
import { FichaAbierta } from './ficha-abierta';
import { direccionDeFicha, leerUbicacion, type UbicacionFicha } from './ubicacion';

const plano = (t: string) =>
  t
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^0-9a-z]/g, '');

/** Encuentra "ns200" en "Rodar Centella NS 200 FI" y "qtx" en las variantes. */
export function coincide(ficha: FichaResumen, busqueda: string): boolean {
  const q = plano(busqueda);
  return plano([ficha.marca, ficha.modelo, ...ficha.variantes].join(' ')).includes(q);
}

const EJEMPLO = {
  MOTOS: '190, NS 200, GN',
  CARROS: 'Pica, Onice, Chispa',
  AMBOS: 'NS 200, Pica',
};

const TIPOS = [
  { tipo: 'CARRO', titulo: 'Carros' },
  { tipo: 'MOTO', titulo: 'Motos' },
] as const;

const TITULO = 'font-heading text-2xl font-semibold';

/** Los vehículos que están en el taller: la ficha que se busca casi siempre es la de uno de ellos. */
function EnElTaller() {
  const { api } = useSesion();
  const [ordenes, setOrdenes] = useState<readonly OrdenEnTablero[]>([]);
  useEffect(() => {
    // Sin las órdenes el buscador sigue sirviendo: se omite la lista.
    api('/ordenes', z.array(ordenEnTablero)).then(setOrdenes, () => setOrdenes([]));
  }, [api]);
  if (ordenes.length === 0) return null;
  return (
    <section aria-label="En el taller ahora" className="flex flex-col gap-2">
      <h2 className={TITULO}>En el taller ahora</h2>
      <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2 xl:grid-cols-3">
        {ordenes.map((o) => (
          <li key={o.id}>
            <Link
              href={direccionDeFicha({ orden: o.id })}
              className="flex min-h-19 items-center gap-3 rounded-xl bg-card px-3.5 py-2 active:bg-accent"
            >
              <Placa placa={o.placa} className="shrink-0 text-2xl" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-heading text-xl font-medium">
                  {o.servicio}
                </span>
                <span className="block text-sm text-muted-foreground">
                  {ESTADO[o.estado].taller}
                </span>
              </span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ModelosDeMarca({
  marca,
  fichas,
}: {
  readonly marca: string;
  readonly fichas: readonly FichaResumen[];
}) {
  return (
    <section aria-label={marca} className="flex flex-col gap-2">
      <h2 className={TITULO}>{marca}</h2>
      <ul className="grid gap-px overflow-hidden rounded-xl bg-border md:grid-cols-2 lg:grid-cols-3">
        {fichas.map((f) => (
          <li key={f.id} className="bg-card">
            <Link
              href={direccionDeFicha({ ficha: f.id })}
              className="flex min-h-16 items-center justify-between gap-3 px-4 font-heading text-2xl font-medium active:bg-accent"
            >
              {f.modelo}
              <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface MarcasProps {
  readonly titulo: string;
  readonly marcas: readonly string[];
  readonly alEscoger: (marca: string) => void;
}

function Marcas({ titulo, marcas, alEscoger }: MarcasProps) {
  if (marcas.length === 0) return null;
  return (
    <section aria-label={titulo} className="flex flex-col gap-2">
      <h2 className={TITULO}>{titulo}</h2>
      <ul className="grid grid-cols-3 gap-2 md:grid-cols-5">
        {marcas.map((m) => (
          <li key={m}>
            <button
              type="button"
              onClick={() => alEscoger(m)}
              className="min-h-17 w-full rounded-xl bg-card px-1 font-heading text-2xl leading-tight font-medium active:bg-accent"
            >
              {m}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Buscador() {
  const { api } = useSesion();
  const vehiculos = useTaller()?.vehiculos ?? 'AMBOS';
  const [todas, setTodas] = useState<readonly FichaResumen[] | null>(null);
  const fichas = todas?.filter((f) => atiende(vehiculos, f.tipo));
  const [busqueda, setBusqueda] = useState('');
  const [marca, setMarca] = useState<Pick<FichaResumen, 'tipo' | 'marca'> | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    api('/catalogos/fichas', z.array(fichaResumen)).then(setTodas, () => setError(true));
  }, [api]);

  const buscando = plano(busqueda) !== '';
  const encontradas = porMarca(
    (fichas ?? []).filter((f) =>
      buscando ? coincide(f, busqueda) : f.marca === marca?.marca && f.tipo === marca.tipo,
    ),
  );

  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-heading text-3xl font-semibold">Fichas técnicas</h1>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="buscar-ficha">Modelo</Label>
        <Input
          id="buscar-ficha"
          type="search"
          placeholder={EJEMPLO[vehiculos]}
          value={busqueda}
          onChange={(e) => {
            setBusqueda(e.target.value);
            setMarca(null);
          }}
          className="h-14 bg-card text-xl md:text-xl"
        />
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          No se pudieron cargar las fichas. Revisa la conexión y vuelve a intentarlo.
        </p>
      )}
      {!error && !fichas && <p className="text-muted-foreground">Cargando…</p>}
      {!buscando && marca === null && (
        <>
          <EnElTaller />
          {TIPOS.map(({ tipo, titulo }) => (
            <Marcas
              key={tipo}
              titulo={vehiculos === 'AMBOS' ? titulo : 'Por marca'}
              marcas={porMarca((fichas ?? []).filter((f) => f.tipo === tipo)).map(([m]) => m)}
              alEscoger={(m) => setMarca({ tipo, marca: m })}
            />
          ))}
        </>
      )}
      {!buscando && marca !== null && (
        <button
          type="button"
          onClick={() => setMarca(null)}
          className="flex min-h-13 items-center gap-1.5 self-start rounded-lg bg-accent px-4 text-lg font-medium text-primary"
        >
          <ArrowLeft aria-hidden className="size-5" />
          Todas las marcas
        </button>
      )}
      {encontradas.map(([m, modelos]) => (
        <ModelosDeMarca key={m} marca={m} fichas={modelos} />
      ))}
      {buscando && fichas && encontradas.length === 0 && (
        <p role="status">
          No hay ficha de ese modelo. Prueba con una parte del nombre, por ejemplo{' '}
          {EJEMPLO[vehiculos]}.
        </p>
      )}
    </div>
  );
}

export function BuscarFichas() {
  const ubicacion = leerUbicacion(useSearchParams());
  // Cambiar de parte no llena el historial: "atrás" sale de la ficha con un solo toque.
  const reemplazar = useCallback(
    (destino: UbicacionFicha) => window.history.replaceState(null, '', direccionDeFicha(destino)),
    [],
  );
  if (!ubicacion.ficha && !ubicacion.orden) return <Buscador />;
  return (
    <FichaAbierta
      key={ubicacion.orden ?? ubicacion.ficha}
      ubicacion={ubicacion}
      alCambiar={reemplazar}
    />
  );
}
