'use client';

import { type Moto, moto as esquemaMoto } from '@tallerlab/contracts';
import { useState } from 'react';
import { CamposMantenimiento, datosMantenimiento } from '@/components/moto/campos-mantenimiento';
import { Campo } from '@/components/configuracion/campo';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';

const km = new Intl.NumberFormat('es-CO');

/** Solo se manda si cambió: la API pone la fecha del km al recibirlo. */
function kmDelTablero(f: FormData, anterior: number): { kmActual?: number } {
  const valor = Number(String(f.get('kmActual') ?? '').trim());
  return Number.isInteger(valor) && valor !== anterior ? { kmActual: valor } : {};
}

const fecha = (dia: string) =>
  new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-CO', { dateStyle: 'long', timeZone: 'UTC' });

/** El cliente anota cuánto anda y cuándo vencen sus papeles, para recibir los avisos. */
export function DatosMantenimiento({
  moto,
  alGuardar,
}: {
  readonly moto: Moto;
  readonly alGuardar: () => void;
}) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(f: FormData) {
    try {
      await api(`/motos/${moto.id}`, esquemaMoto, {
        metodo: 'PATCH',
        cuerpo: { ...datosMantenimiento(f), ...kmDelTablero(f, moto.kmActual) },
      });
      setError(null);
      setAbierto(false);
      alGuardar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
    }
  }

  if (!abierto) {
    const resumen = [
      `${km.format(moto.kmActual)} km anotados`,
      moto.venceSoat && `SOAT hasta el ${fecha(moto.venceSoat)}`,
      moto.venceTecnomecanica && `técnico-mecánica hasta el ${fecha(moto.venceTecnomecanica)}`,
    ].filter(Boolean);
    return (
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted-foreground">
          {resumen.join(', ')}
          {resumen.length === 1 &&
            '. Anota también cuándo vencen tu SOAT y tu técnico-mecánica y te avisamos antes.'}
        </span>
        <Button variant="link" size="sm" className="px-0" onClick={() => setAbierto(true)}>
          Actualizar km y fechas
        </Button>
      </div>
    );
  }

  return (
    <form action={guardar} className="grid gap-3 sm:grid-cols-3">
      <Campo
        etiqueta="Km del tablero"
        name="kmActual"
        type="number"
        inputMode="numeric"
        min={moto.kmActual}
        step={1}
        defaultValue={moto.kmActual}
        ayuda="Con el número real calculamos mejor tu próximo mantenimiento"
      />
      <CamposMantenimiento moto={moto} />
      {error && (
        <p role="alert" className="text-sm text-destructive sm:col-span-3">
          {error}
        </p>
      )}
      <div className="flex gap-2 sm:col-span-3">
        <Button type="submit">Guardar</Button>
        <Button type="button" variant="ghost" onClick={() => setAbierto(false)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
