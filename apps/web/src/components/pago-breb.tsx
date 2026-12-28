'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatoPesos } from '@/lib/formato';

interface PagoBrebProps {
  readonly total: number;
  readonly llave: string | null;
  readonly banco: string | null;
  /** URL local (blob) del QR del banco, o null si el taller no lo ha subido. */
  readonly qrUrl: string | null;
}

/** Lo que ve el cliente al pagar: total, QR del banco y la llave Bre-B. */
export function PagoBreb({ total, llave, banco, qrUrl }: PagoBrebProps) {
  return (
    <section
      aria-label="Pago con Bre-B"
      className="flex flex-col items-center gap-4 rounded-xl bg-card p-6 text-center"
    >
      <p className="text-muted-foreground">Total a pagar</p>
      <p className="-mt-3 font-heading text-5xl font-bold tabular-nums">{formatoPesos(total)}</p>
      <BotonCopiar valor={String(total)} texto="Copiar valor" />
      {qrUrl ? (
        // El QR viene de la API con sesión (blob local); next/image no aplica aquí.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={qrUrl}
          alt={`Código QR de Bre-B${banco ? ` de ${banco}` : ''}`}
          className="size-56 rounded-md bg-white object-contain p-2"
        />
      ) : (
        <p className="flex size-56 items-center justify-center rounded-md bg-muted p-4 text-sm text-muted-foreground">
          El taller todavía no ha subido el QR
        </p>
      )}
      {llave && (
        <div className="flex flex-col items-center gap-1">
          <p className="text-sm text-muted-foreground">Llave Bre-B{banco ? ` en ${banco}` : ''}</p>
          <p className="font-heading text-2xl font-semibold break-all">{llave}</p>
          <BotonCopiar valor={llave} texto="Copiar llave" />
        </div>
      )}
      <p className="max-w-xs text-sm text-pretty text-muted-foreground">
        Escanea con la app de tu banco y digita exactamente {formatoPesos(total)}.
      </p>
    </section>
  );
}

function BotonCopiar({ valor, texto }: { valor: string; texto: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      onClick={async () => {
        await navigator.clipboard.writeText(valor);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2000);
      }}
    >
      {copiado ? 'Copiado' : texto}
    </Button>
  );
}
