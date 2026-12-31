'use client';

import { useState } from 'react';
import { z } from 'zod';
import { CampoReferencia, errorReferencia } from '@/components/pago/campo-referencia';
import { Button } from '@/components/ui/button';
import { abrirComprobante } from '@/lib/abrir-comprobante';
import { ErrorApi } from '@/lib/api';
import { useSesion } from '@/lib/sesion';

type Accion = 'confirmar' | 'rechazar-comprobante' | 'cancelar';

/** Acciones que no se pueden deshacer: piden un segundo clic. */
const CON_CONFIRMACION: readonly Accion[] = ['rechazar-comprobante', 'cancelar'];

const PREGUNTA: Partial<Record<Accion, string>> = {
  'rechazar-comprobante': 'Sí, rechazar comprobante',
  cancelar: 'Sí, cancelar repuesto',
};

const COMPROBANTE_CAMBIO = 'El comprobante cambió, revísalo de nuevo';

/** Confirmar y rechazar actúan sobre el comprobante que mostrador abrió. */
function usaClave(accion: Accion): boolean {
  return accion === 'confirmar' || accion === 'rechazar-comprobante';
}

function cuerpoDe(accion: Accion, comprobanteKey: string | null, referencia: string) {
  if (accion !== 'confirmar') return { comprobanteKey };
  return { metodo: 'BREB', comprobanteKey, ...(referencia ? { referencia } : {}) };
}

interface Props {
  readonly propuestaId: string;
  readonly tieneComprobante: boolean;
  /** Se llama después de cada acción, para recargar la propuesta y la orden. */
  readonly alCambiar: () => void;
}

/**
 * Mostrador revisa el comprobante del anticipo de un repuesto. Confirma solo sobre el
 * comprobante que abrió: si el dueño sube otro en el medio, la API lo rechaza.
 */
export function AnticipoMostrador({ propuestaId, tieneComprobante, alCambiar }: Props) {
  const { api, archivoConCabeceras } = useSesion();
  const [claveRevisada, setClaveRevisada] = useState<string | null>(null);
  const [referencia, setReferencia] = useState('');
  const [enCurso, setEnCurso] = useState<Accion | 'ver' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [porConfirmar, setPorConfirmar] = useState<Accion | null>(null);

  async function verComprobante() {
    setEnCurso('ver');
    setError(null);
    try {
      const { blob, cabeceras } = await archivoConCabeceras(
        `/propuestas/${propuestaId}/comprobante`,
      );
      setClaveRevisada(cabeceras.get('X-Comprobante-Key'));
      abrirComprobante(blob, 'comprobante-anticipo.pdf');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo abrir el comprobante');
    } finally {
      setEnCurso(null);
    }
  }

  /** Cancelar y rechazar piden confirmar; el resto se ejecuta de una vez. */
  function pedir(accion: Accion) {
    if (CON_CONFIRMACION.includes(accion) && porConfirmar !== accion) {
      setPorConfirmar(accion);
      return;
    }
    void ejecutar(accion);
  }

  async function ejecutar(accion: Accion) {
    setPorConfirmar(null);
    setEnCurso(accion);
    setError(null);
    try {
      await api(`/propuestas/${propuestaId}/anticipo/${accion}`, z.null(), {
        metodo: 'POST',
        ...(accion === 'confirmar' || accion === 'rechazar-comprobante'
          ? { cuerpo: cuerpoDe(accion, claveRevisada, referencia.trim()) }
          : {}),
      });
      setClaveRevisada(null);
      setReferencia('');
      alCambiar();
    } catch (e) {
      // Si el comprobante cambió, hay que abrir el nuevo antes de confirmar.
      if (usaClave(accion)) {
        setClaveRevisada(null);
        setReferencia('');
      }
      setError(
        usaClave(accion) && e instanceof ErrorApi && e.status === 409
          ? COMPROBANTE_CAMBIO
          : e instanceof Error
            ? e.message
            : 'No se pudo guardar',
      );
    } finally {
      setEnCurso(null);
    }
  }

  const ocupado = enCurso !== null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">
        {tieneComprobante
          ? 'El cliente subió el comprobante del anticipo. Ábrelo y revisa en el banco que llegó.'
          : 'El cliente todavía no sube el comprobante del anticipo.'}
      </p>
      {claveRevisada && <CampoReferencia valor={referencia} alCambiar={setReferencia} />}
      <div className="flex flex-wrap gap-2">
        {tieneComprobante && (
          <>
            <Button variant="outline" disabled={ocupado} onClick={() => void verComprobante()}>
              Ver comprobante
            </Button>
            <Button
              disabled={ocupado || !claveRevisada || errorReferencia(referencia) !== null}
              onClick={() => void ejecutar('confirmar')}
            >
              {enCurso === 'confirmar' ? 'Guardando…' : 'Confirmar pago'}
            </Button>
            <Button
              variant="outline"
              disabled={ocupado || !claveRevisada}
              onClick={() => pedir('rechazar-comprobante')}
            >
              {porConfirmar === 'rechazar-comprobante'
                ? PREGUNTA['rechazar-comprobante']
                : 'Rechazar comprobante'}
            </Button>
          </>
        )}
        <Button variant="outline" disabled={ocupado} onClick={() => pedir('cancelar')}>
          {porConfirmar === 'cancelar' ? PREGUNTA.cancelar : 'Cancelar repuesto'}
        </Button>
        {porConfirmar && (
          <Button variant="ghost" disabled={ocupado} onClick={() => setPorConfirmar(null)}>
            No
          </Button>
        )}
      </div>
      {tieneComprobante && !claveRevisada && (
        <p className="text-xs text-muted-foreground">
          Abre el comprobante para poder confirmar o rechazar.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
