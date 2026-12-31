'use client';

import {
  type GuardarModelo,
  guardarModelo,
  NOMBRE_MOTOR,
  tipoMotor,
  tipoVehiculo,
} from '@tallerlab/contracts';
import { type FormEvent, type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { datosMotor } from '@/lib/vehiculos';
import { CLASE_SELECT, textoError } from './comun';

export const NOMBRE_TIPO = { MOTO: 'Moto', CARRO: 'Carro' } as const;

/** Tipo, marca, modelo, motor y cilindraje, para agregar, aprobar o corregir. */
export function FormularioModelo({
  titulo,
  inicial,
  boton,
  guardar,
  children,
}: {
  readonly titulo: string;
  readonly inicial?: GuardarModelo;
  readonly boton: string;
  readonly guardar: (modelo: GuardarModelo) => Promise<void>;
  /** Otros botones, junto al de guardar. */
  readonly children?: ReactNode;
}) {
  const [motor, setMotor] = useState<string>(inicial?.motor ?? '');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulario = e.currentTarget;
    const f = new FormData(formulario);
    const modelo = guardarModelo.safeParse({
      tipo: f.get('tipo'),
      marca: f.get('marca'),
      modelo: f.get('modelo'),
      ...datosMotor(f),
    });
    if (!modelo.success) {
      setError(modelo.error.issues[0]?.message ?? 'Revisa los datos.');
      return;
    }
    setOcupado(true);
    setError(null);
    try {
      await guardar(modelo.data);
      if (inicial) return;
      formulario.reset();
      setMotor('');
    } catch (fallo) {
      setError(textoError(fallo));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form
      aria-label={titulo}
      onSubmit={(e) => void enviar(e)}
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[6rem_1fr_1fr_8rem_8rem_auto] lg:items-end"
    >
      <label className="flex flex-col gap-1 text-sm">
        Tipo
        <select name="tipo" defaultValue={inicial?.tipo ?? 'CARRO'} className={CLASE_SELECT}>
          {tipoVehiculo.options.map((tipo) => (
            <option key={tipo} value={tipo}>
              {NOMBRE_TIPO[tipo]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span>Marca</span>
        <Input name="marca" defaultValue={inicial?.marca} maxLength={60} required />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span>Modelo</span>
        <Input name="modelo" defaultValue={inicial?.modelo} maxLength={60} required />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Motor
        <select
          name="motor"
          value={motor}
          onChange={(e) => setMotor(e.target.value)}
          className={CLASE_SELECT}
        >
          <option value="">No se sabe</option>
          {tipoMotor.options.map((opcion) => (
            <option key={opcion} value={opcion}>
              {NOMBRE_MOTOR[opcion]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span>Cilindraje (cc)</span>
        <Input
          name="cilindraje"
          type="number"
          inputMode="numeric"
          defaultValue={inicial?.cilindraje ?? undefined}
          disabled={motor === 'ELECTRICO'}
          required
        />
      </label>
      <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-1">
        <Button type="submit" disabled={ocupado}>
          {boton}
        </Button>
        {children}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2 lg:col-span-6">
          {error}
        </p>
      )}
    </form>
  );
}
