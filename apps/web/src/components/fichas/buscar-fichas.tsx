'use client';

import {
  type FichaResumen,
  type FichaTecnica,
  fichaResumen,
  fichaTecnica,
} from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useSesion } from '@/lib/sesion';
import { VistaFicha } from './ficha-tecnica';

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

export function BuscarFichas() {
  const { api } = useSesion();
  const [fichas, setFichas] = useState<readonly FichaResumen[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [elegida, setElegida] = useState<FichaTecnica | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api('/catalogos/fichas', z.array(fichaResumen)).then(setFichas, () =>
      setError('No se pudieron cargar las fichas.'),
    );
  }, [api]);

  const lista = fichas.filter((f) => coincide(f, busqueda));

  async function abrir(f: FichaResumen) {
    try {
      setElegida(await api(`/catalogos/fichas/${f.id}`, fichaTecnica));
      setError(null);
    } catch {
      setError('No se pudo abrir esa ficha.');
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-3xl font-semibold">Fichas técnicas</h1>
      <p className="text-muted-foreground">
        Aceite, bujía, válvulas, llantas, torques y mantenimiento de cada modelo, con la página del
        manual de donde sale cada dato.
      </p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="buscar-ficha">Modelo</Label>
        <Input
          id="buscar-ficha"
          type="search"
          placeholder="NS 200, QTR 125, Vento..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <ul className="flex flex-wrap gap-2">
        {lista.map((f) => (
          <li key={f.id}>
            <button
              type="button"
              aria-pressed={
                elegida !== null && elegida.modelo === f.modelo && elegida.marca === f.marca
              }
              onClick={() => void abrir(f)}
              className="rounded-lg bg-card px-3 py-2 text-left aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              <span className="block text-xs opacity-70">{f.marca}</span>
              <span className="font-semibold">{f.modelo}</span>
            </button>
          </li>
        ))}
      </ul>
      {elegida && <VistaFicha ficha={elegida} />}
    </div>
  );
}
