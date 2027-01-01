'use client';

import { NOMBRE_MOTOR, type TipoMotor, tipoMotor, type TipoVehiculo } from '@tallerlab/contracts';
import { Campo } from '@/components/configuracion/campo';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { rangoCilindraje } from '@/lib/vehiculos';

/** Vacío: nadie ha dicho qué motor es. */
export type MotorEscogido = TipoMotor | '';

/** Tipo de motor y cilindraje. A un eléctrico no se le pide cilindraje. */
export function CamposMotor({
  tipo,
  motor,
  alCambiarMotor,
  cilindraje,
  alCambiarCilindraje,
  sinDato = false,
  opciones = [],
  ayuda,
}: {
  readonly tipo: TipoVehiculo | null;
  readonly motor: MotorEscogido;
  readonly alCambiarMotor: (motor: MotorEscogido) => void;
  readonly cilindraje: string;
  readonly alCambiarCilindraje: (cilindraje: string) => void;
  /** Al editar un vehículo registrado sin este dato se puede dejar así. */
  readonly sinDato?: boolean;
  /** Cilindrajes en que se vende el modelo escogido: con más de uno, se toca el que es. */
  readonly opciones?: readonly number[];
  readonly ayuda?: string;
}) {
  const { min, max } = rangoCilindraje(tipo);
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="motor">Tipo de motor</Label>
        <select
          id="motor"
          name="motor"
          value={motor}
          onChange={(e) => alCambiarMotor(tipoMotor.safeParse(e.target.value).data ?? '')}
          required={!sinDato}
          className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
        >
          <option value="">{sinDato ? 'No se sabe' : 'Elige una opción'}</option>
          {tipoMotor.options.map((opcion) => (
            <option key={opcion} value={opcion}>
              {NOMBRE_MOTOR[opcion]}
            </option>
          ))}
        </select>
      </div>
      {motor !== 'ELECTRICO' && (
        <Campo
          etiqueta="Cilindraje (cc)"
          name="cilindraje"
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={cilindraje}
          onChange={(e) => alCambiarCilindraje(e.target.value)}
          required
          {...(ayuda ? { ayuda } : {})}
        />
      )}
      {motor !== 'ELECTRICO' && opciones.length > 1 && (
        <div
          role="group"
          aria-label="Escoge el cilindraje"
          className="flex flex-wrap items-center gap-2 sm:col-span-full"
        >
          <span className="w-full text-sm text-muted-foreground sm:w-auto">
            Este modelo viene en varios motores:
          </span>
          {opciones.map((cc) => (
            <Button
              key={cc}
              type="button"
              variant={cilindraje === String(cc) ? 'default' : 'outline'}
              aria-pressed={cilindraje === String(cc)}
              className="h-11 px-4"
              onClick={() => alCambiarCilindraje(String(cc))}
            >
              {cc} cc
            </Button>
          ))}
        </div>
      )}
    </>
  );
}
