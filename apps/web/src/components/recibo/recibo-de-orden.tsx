'use client';

import type { ReciboOrden } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ReciboTirilla } from './recibo-tirilla';

interface Props {
  /** Pide el recibo al API; el taller y el cliente usan rutas distintas. */
  readonly cargar: () => Promise<ReciboOrden>;
  /** Abre el recibo al montar. Sin esto, queda detrás del botón "Ver recibo". */
  readonly abierto?: boolean;
}

/** Carga el recibo de una orden entregada y lo muestra como tirilla. */
export function ReciboDeOrden({ cargar, abierto = false }: Props) {
  const [visible, setVisible] = useState(abierto);
  const [recibo, setRecibo] = useState<ReciboOrden | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || recibo) return;
    let vigente = true;
    cargar().then(
      (r) => {
        if (vigente) setRecibo(r);
      },
      () => {
        if (vigente) setError('No pudimos cargar el recibo. Intenta de nuevo en un momento.');
      },
    );
    return () => {
      vigente = false;
    };
  }, [visible, recibo, cargar]);

  if (!visible)
    return (
      <Button variant="outline" size="lg" className="self-start" onClick={() => setVisible(true)}>
        Ver recibo
      </Button>
    );
  if (error) return <p role="alert">{error}</p>;
  if (!recibo) return <p className="text-muted-foreground">Cargando recibo…</p>;
  return <ReciboTirilla recibo={recibo} />;
}
