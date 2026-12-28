'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';

interface Props {
  readonly tieneComprobante: boolean;
  readonly subiendo: boolean;
  readonly progreso: number;
  readonly ayuda: string;
  readonly alElegir: (archivo: File) => Promise<boolean>;
}

/** Selector accesible para comprobantes con vista previa, arrastre y reintento. */
export function SubirComprobante({ tieneComprobante, subiendo, progreso, ayuda, alElegir }: Props) {
  const entrada = useRef<HTMLInputElement>(null);
  const [seleccion, setSeleccion] = useState<{
    readonly archivo: File;
    readonly vistaPrevia: string | null;
  } | null>(null);
  const [resultado, setResultado] = useState<'enviado' | 'error' | null>(null);
  const [arrastrando, setArrastrando] = useState(false);

  useEffect(() => {
    const url = seleccion?.vistaPrevia;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [seleccion]);

  function elegir(seleccionado: File) {
    setResultado(null);
    setSeleccion({
      archivo: seleccionado,
      vistaPrevia: seleccionado.type.startsWith('image/')
        ? URL.createObjectURL(seleccionado)
        : null,
    });
  }

  async function enviar() {
    if (!seleccion || subiendo) return;
    setResultado(null);
    try {
      if (await alElegir(seleccion.archivo)) {
        setSeleccion(null);
        setResultado('enviado');
      } else setResultado('error');
    } catch {
      setResultado('error');
    }
  }

  function recibir(files: FileList | null) {
    const seleccionado = files?.[0];
    if (seleccionado && !subiendo) elegir(seleccionado);
  }

  const archivo = seleccion?.archivo ?? null;
  const vistaPrevia = seleccion?.vistaPrevia ?? null;

  return (
    <section
      onDragEnter={(evento) => {
        evento.preventDefault();
        if (!subiendo) setArrastrando(true);
      }}
      onDragOver={(evento) => evento.preventDefault()}
      onDragLeave={(evento) => {
        if (
          !(evento.relatedTarget instanceof Node) ||
          !evento.currentTarget.contains(evento.relatedTarget)
        )
          setArrastrando(false);
      }}
      onDrop={(evento) => {
        evento.preventDefault();
        setArrastrando(false);
        recibir(evento.dataTransfer.files);
      }}
      className={`flex flex-col gap-3 rounded-xl border border-dashed p-4 ${arrastrando ? 'border-primary bg-acento' : 'border-border bg-card'}`}
    >
      <div>
        <h3 className="font-medium">
          {tieneComprobante
            ? 'Comprobante enviado. Puedes cambiarlo.'
            : 'Sube aquí la foto del comprobante'}
        </h3>
        <p className="text-sm text-muted-foreground">{ayuda}</p>
      </div>
      <input
        ref={entrada}
        type="file"
        accept="image/*,application/pdf"
        aria-label="Foto o PDF del comprobante"
        className="sr-only"
        disabled={subiendo}
        onChange={(evento) => {
          recibir(evento.target.files);
          evento.target.value = '';
        }}
      />
      {archivo && (
        <div className="flex items-center gap-3 rounded-lg bg-muted p-3">
          {vistaPrevia ? (
            <Image
              src={vistaPrevia}
              alt="Vista previa del comprobante"
              width={64}
              height={64}
              unoptimized
              className="h-16 w-16 rounded object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="grid h-16 w-16 place-items-center rounded bg-background text-sm font-semibold"
            >
              PDF
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{archivo.name}</p>
            {subiendo && (
              <div className="mt-2 flex flex-col gap-1">
                <progress
                  className="w-full"
                  max={100}
                  value={progreso}
                  aria-label="Progreso de carga"
                />
                <span className="text-xs text-muted-foreground">Subiendo… {progreso}%</span>
              </div>
            )}
            {!subiendo && (
              <p className="text-xs text-muted-foreground">
                {resultado === 'error'
                  ? 'No se pudo enviar. Reintenta conservando este archivo.'
                  : 'Revisa la imagen y toca Enviar comprobante cuando esté lista.'}
              </p>
            )}
          </div>
        </div>
      )}
      {resultado === 'enviado' && (
        <p role="status" className="text-sm font-medium">
          Comprobante enviado correctamente.
        </p>
      )}
      {resultado === 'error' && (
        <p role="alert" className="text-sm text-destructive">
          No se pudo enviar el comprobante. Puedes reintentar sin elegirlo otra vez.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={subiendo}
          onClick={() => entrada.current?.click()}
          className="cursor-pointer rounded-md border border-border px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60"
        >
          {archivo && !subiendo ? 'Elegir otro archivo' : 'Elegir archivo'}
        </button>
        {archivo && !subiendo && (
          <button
            type="button"
            onClick={() => void enviar()}
            className="cursor-pointer text-sm font-medium text-primary underline"
          >
            {resultado === 'error' ? 'Reintentar envío' : 'Enviar comprobante'}
          </button>
        )}
        {!archivo && !subiendo && (
          <span className="text-sm text-muted-foreground">o arrastra el archivo aquí</span>
        )}
      </div>
    </section>
  );
}
