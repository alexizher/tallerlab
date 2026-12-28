import {
  NOMBRE_VEHICULOS,
  type VehiculosAtendidos,
  vehiculosAtendidos,
} from '@tallerlab/contracts';

/** Motos, carros o ambos. Sin valor, quien llena el formulario tiene que escoger. */
export function OpcionesVehiculos({
  valor,
  alCambiar,
}: {
  readonly valor: VehiculosAtendidos | null;
  readonly alCambiar: (valor: VehiculosAtendidos) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium">¿Qué vehículos recibe el taller?</legend>
      <div className="flex flex-wrap gap-2">
        {vehiculosAtendidos.options.map((opcion) => (
          <label
            key={opcion}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm has-checked:border-primary has-focus-visible:outline-2 has-focus-visible:outline-primary"
          >
            <input
              type="radio"
              name="vehiculos"
              value={opcion}
              checked={valor === opcion}
              onChange={() => alCambiar(opcion)}
              required
              className="size-4 acento-primary"
            />
            {NOMBRE_VEHICULOS[opcion]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
