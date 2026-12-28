'use client';

import { METODOS_DEVOLUCION, NOTA_DEVOLUCION_MAX, resumenPagos } from '@tallerlab/contracts';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatoPesos } from '@/lib/formato';
import { cuerpoDevolucion, type MedioDevolucion, NOMBRE_METODO } from '@/lib/pagos';
import { useSesion } from '@/lib/sesion';
import { cn } from '@/lib/utils';

/**
 * Aviso del saldo a favor con el registro de lo que mostrador devolvió. No mueve dinero:
 * solo deja constancia para que el aviso y la caja cuadren.
 */
export function DevolverSaldo({
  ordenId,
  aFavor,
  alRegistrar,
}: {
  ordenId: string;
  aFavor: number;
  alRegistrar: () => void;
}) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [valor, setValor] = useState(String(aFavor));
  const [metodo, setMetodo] = useState<MedioDevolucion>('EFECTIVO');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  function abrir() {
    setValor(String(aFavor));
    setError(null);
    setAbierto(true);
  }

  async function registrar() {
    const cuerpo = cuerpoDevolucion(valor, metodo, nota);
    if (!cuerpo) {
      setError('Escribe un valor mayor que cero.');
      return;
    }
    setEnviando(true);
    try {
      await api(`/ordenes/${ordenId}/devolucion`, resumenPagos, { metodo: 'POST', cuerpo });
      setAbierto(false);
      setNota('');
      alRegistrar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar la devolución');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium text-estado-alerta">
        A favor del cliente: {formatoPesos(aFavor)}. Devuélvelo en mostrador y registra la
        devolución.
      </p>
      {!abierto ? (
        <Button variant="outline" className="self-start" onClick={abrir}>
          Registrar devolución
        </Button>
      ) : (
        <div className="flex flex-col gap-3 rounded-lg bg-muted p-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="valor-devolucion">Valor devuelto</Label>
            <Input
              id="valor-devolucion"
              type="number"
              inputMode="decimal"
              min={0}
              max={aFavor}
              step="any"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              className="h-12 text-lg"
            />
          </div>
          <div
            role="group"
            aria-label="Medio de la devolución"
            className="flex rounded-lg bg-card p-1"
          >
            {METODOS_DEVOLUCION.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={metodo === m}
                onClick={() => setMetodo(m)}
                className={cn(
                  'flex-1 rounded-md py-2.5 text-sm',
                  metodo === m && 'bg-muted font-semibold shadow-sm',
                )}
              >
                {NOMBRE_METODO[m]}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nota-devolucion">Nota (opcional)</Label>
            <Input
              id="nota-devolucion"
              maxLength={NOTA_DEVOLUCION_MAX}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button disabled={enviando} onClick={() => void registrar()}>
              Confirmar devolución
            </Button>
            <Button variant="ghost" disabled={enviando} onClick={() => setAbierto(false)}>
              Cancelar
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
