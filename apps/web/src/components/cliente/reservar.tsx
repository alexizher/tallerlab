'use client';

import type { VitrinaTaller } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { cargarTaller } from '@/lib/taller';
import { PedirTurno } from './pedir-turno';
import { SelectorCupos } from './selector-cupos';

/** Calendario si el taller recibe reservas; si no, cómo escribirle. */
export function Reservar() {
  const [taller, setTaller] = useState<VitrinaTaller | 'cargando' | 'sin datos'>('cargando');

  useEffect(() => {
    let vigente = true;
    cargarTaller().then(
      (t) => vigente && setTaller(t),
      // Sin los datos del taller, el calendario muestra lo que responda la agenda.
      () => vigente && setTaller('sin datos'),
    );
    return () => {
      vigente = false;
    };
  }, []);

  if (taller === 'cargando') return <p className="text-muted-foreground">Cargando…</p>;
  if (taller !== 'sin datos' && !taller.recibeReservas) return <PedirTurno taller={taller} />;
  return <SelectorCupos />;
}
