'use client';

import { COMENTARIO_ENCUESTA_MAX, type RespuestaEncuesta } from '@tallerlab/contracts';
import { type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const ESTRELLAS = [1, 2, 3, 4, 5] as const;

interface FormularioEncuestaProps {
  /** Lanza un error con el texto para mostrar si no se pudo guardar. */
  readonly enviar: (respuesta: RespuestaEncuesta) => Promise<void>;
  /** Botones adicionales al lado de Enviar. */
  readonly children?: ReactNode;
}

/** Estrellas y comentario: lo usan la orden del cliente y el enlace que recibe al entregar. */
export function FormularioEncuesta({ enviar, children }: FormularioEncuestaProps) {
  const [estrellas, setEstrellas] = useState<number | null>(null);
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function guardar() {
    if (estrellas === null) return;
    setEnviando(true);
    setAviso(null);
    try {
      await enviar({ estrellas, comentario: comentario.trim() || null });
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se pudo enviar la calificación');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <div role="radiogroup" aria-label="Calificación de 1 a 5" className="flex gap-1">
        {ESTRELLAS.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={estrellas === n}
            aria-label={`${n} de 5`}
            onClick={() => setEstrellas(n)}
            className={cn(
              'size-11 rounded-md text-3xl leading-none transition-colors focus-visible:outline-2 focus-visible:outline-primary',
              estrellas !== null && n <= estrellas
                ? 'text-estado-espera'
                : 'text-muted-foreground/40',
            )}
          >
            ★
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Comentario (opcional)
        <textarea
          value={comentario}
          maxLength={COMENTARIO_ENCUESTA_MAX}
          rows={3}
          onChange={(e) => setComentario(e.target.value)}
          className="rounded-md border bg-background p-2 text-base"
        />
      </label>
      {aviso && (
        <p role="alert" className="text-destructive">
          {aviso}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={estrellas === null || enviando}
          onClick={() => void guardar()}
        >
          Enviar
        </Button>
        {children}
      </div>
    </>
  );
}

/** Mismo texto para cualquier calificación: Google prohíbe elegir a quién se le pide la reseña. */
export function InvitacionResena({ url }: { readonly url: string | null }) {
  if (!url) return null;
  return (
    <p>
      Si quieres, también puedes{' '}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-primary underline underline-offset-2"
      >
        dejar una reseña en Google
      </a>
      .
    </p>
  );
}
