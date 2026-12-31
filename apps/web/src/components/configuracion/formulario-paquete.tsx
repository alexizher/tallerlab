'use client';

import type { PaqueteServicio, RevisionDeFicha } from '@tallerlab/contracts';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { horasAMinutos } from '@/lib/formato';
import { LlenarConFicha } from './llenar-con-ficha';

/** Lo que el formulario manda al API, para crear o para editar. */
export interface DatosFormularioPaquete {
  readonly nombre: string;
  readonly precioManoObra: number;
  readonly minutosEstimados: number;
  readonly descripcion: string;
  readonly kilometraje: number | null;
  readonly revisiones: string[];
}

export function leerFormularioPaquete(formulario: FormData): DatosFormularioPaquete {
  const texto = (campo: string) => String(formulario.get(campo) ?? '').trim();
  const km = texto('kilometraje');
  return {
    nombre: texto('nombre'),
    precioManoObra: Number(texto('precio')),
    minutosEstimados: horasAMinutos(texto('horas')),
    descripcion: texto('descripcion'),
    kilometraje: km ? Number(km) : null,
    revisiones: texto('revisiones')
      .split('\n')
      .map((linea) => linea.replace(/^[-•*]\s*/, '').trim())
      .filter((linea) => linea.length >= 2),
  };
}

const MAX_NOMBRE = 80;

interface Props {
  /** Prefijo de los id, para que crear y editar no choquen en la misma página. */
  readonly prefijo: string;
  readonly inicial?: PaqueteServicio;
  readonly textoBoton: string;
  readonly onGuardar: (datos: DatosFormularioPaquete) => void | Promise<void>;
  readonly onCancelar?: () => void;
}

export function FormularioPaquete({ prefijo, inicial, textoBoton, onGuardar, onCancelar }: Props) {
  const id = (campo: string) => `${prefijo}-${campo}`;
  const formulario = useRef<HTMLFormElement>(null);

  /** Cambia el nombre solo si está vacío: el taller puede tener el suyo. */
  function llenar({ km, trabajos }: RevisionDeFicha, modelo: string) {
    const campo = (nombre: string) => formulario.current?.elements.namedItem(nombre);
    const nombre = campo('nombre');
    const kilometraje = campo('kilometraje');
    const revisiones = campo('revisiones');
    if (nombre instanceof HTMLInputElement && !nombre.value.trim()) {
      nombre.value = `Revisión ${km.toLocaleString('es-CO')} km ${modelo}`.slice(0, MAX_NOMBRE);
    }
    if (kilometraje instanceof HTMLInputElement) kilometraje.value = String(km);
    if (revisiones instanceof HTMLTextAreaElement) revisiones.value = trabajos.join('\n');
  }

  return (
    <form
      ref={formulario}
      action={(f) => onGuardar(leerFormularioPaquete(f))}
      className="grid gap-4 sm:grid-cols-2"
    >
      <LlenarConFicha id={id('ficha')} alElegir={llenar} />
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <Label htmlFor={id('nombre')}>Nombre</Label>
        <Input
          id={id('nombre')}
          name="nombre"
          required
          minLength={2}
          placeholder="Revisión MXT 3.000 km"
          defaultValue={inicial?.nombre}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id('precio')}>Mano de obra (pesos)</Label>
        <Input
          id={id('precio')}
          name="precio"
          type="number"
          min={0}
          step={1000}
          required
          defaultValue={inicial?.precioManoObra}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id('horas')}>Duración (horas)</Label>
        <Input
          id={id('horas')}
          name="horas"
          type="number"
          inputMode="decimal"
          min={0.5}
          max={24}
          step={0.5}
          required
          defaultValue={(inicial?.minutosEstimados ?? 60) / 60}
        />
        <span className="text-sm text-muted-foreground">1,5 es hora y media.</span>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id('kilometraje')}>Kilometraje de la revisión</Label>
        <Input
          id={id('kilometraje')}
          name="kilometraje"
          type="number"
          min={0}
          step={500}
          placeholder="Vacío si no es revisión de marca"
          defaultValue={inicial?.kilometraje ?? undefined}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id('descripcion')}>Resumen</Label>
        <Input
          id={id('descripcion')}
          name="descripcion"
          placeholder="Cambio de aceite, frenos y cadena"
          defaultValue={inicial?.descripcion ?? undefined}
        />
      </div>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <Label htmlFor={id('revisiones')}>Qué se revisa (un punto por línea)</Label>
        <textarea
          id={id('revisiones')}
          name="revisiones"
          rows={6}
          className="rounded-md border border-input bg-transparent px-3 py-2 text-sm"
          placeholder={'Cambiar aceite de motor\nLimpiar filtro de aire\nAjustar y lubricar cadena'}
          defaultValue={inicial?.revisiones.join('\n')}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{textoBoton}</Button>
        {onCancelar && (
          <Button type="button" variant="outline" onClick={onCancelar}>
            Cancelar
          </Button>
        )}
      </div>
    </form>
  );
}
