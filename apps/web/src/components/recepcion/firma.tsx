'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

interface FirmaProps {
  /** Recibe la firma como PNG, o null si se borró. */
  readonly alCambiar: (firma: Blob | null) => void;
}

/** Lienzo para firmar con el dedo o un lápiz en la tablet. */
export function Firma({ alCambiar }: FirmaProps) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const dibujando = useRef(false);
  const [vacia, setVacia] = useState(true);

  useEffect(() => {
    const canvas = lienzo.current!;
    const escala = window.devicePixelRatio || 1;
    canvas.width = canvas.offsetWidth * escala;
    canvas.height = canvas.offsetHeight * escala;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(escala, escala);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1b2228';
  }, []);

  function punto(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function empezar(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    dibujando.current = true;
    const { x, y } = punto(e);
    const ctx = e.currentTarget.getContext('2d')!;
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function mover(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!dibujando.current) return;
    const { x, y } = punto(e);
    const ctx = e.currentTarget.getContext('2d')!;
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function terminar() {
    if (!dibujando.current) return;
    dibujando.current = false;
    setVacia(false);
    lienzo.current!.toBlob((blob) => alCambiar(blob), 'image/png');
  }

  function borrar() {
    const canvas = lienzo.current!;
    canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height);
    setVacia(true);
    alCambiar(null);
  }

  return (
    <div className="flex flex-col gap-2">
      <canvas
        ref={lienzo}
        aria-label="Firma del cliente"
        className="h-40 w-full touch-none rounded-lg border-2 border-dashed border-input bg-white"
        onPointerDown={empezar}
        onPointerMove={mover}
        onPointerUp={terminar}
        onPointerCancel={terminar}
      />
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {vacia ? 'El cliente firma aquí.' : 'Firma lista.'}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={borrar} disabled={vacia}>
          Borrar firma
        </Button>
      </div>
    </div>
  );
}
