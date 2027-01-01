import type { VidaRepuestoOrden } from '@tallerlab/contracts';

export function leerVida(form: FormData) {
  const numero = (nombre: string) => {
    const valor = form.get(nombre);
    return valor === null || valor === '' ? null : Number(valor);
  };
  return {
    vidaKm: numero('vidaKm'),
    vidaTiempo: numero('vidaTiempo'),
    vidaUnidad: form.get('vidaUnidad'),
  };
}

export function CamposVida({
  vida,
  etiquetas = { km: 'Cada cuántos km', tiempo: 'Cada cuánto tiempo' },
}: {
  etiquetas?: { readonly km: string; readonly tiempo: string };
  vida: Pick<VidaRepuestoOrden, 'vidaKm' | 'vidaTiempo' | 'vidaUnidad'>;
}) {
  return (
    <>
      <label className="flex flex-col gap-1 text-sm">
        {etiquetas.km}
        <input
          name="vidaKm"
          type="number"
          inputMode="numeric"
          min="1"
          max="1000000"
          defaultValue={vida.vidaKm ?? ''}
          className="h-12 w-36 rounded-md border bg-background px-3 text-lg"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {etiquetas.tiempo}
        <input
          name="vidaTiempo"
          type="number"
          inputMode="numeric"
          min="1"
          max="36500"
          defaultValue={vida.vidaTiempo ?? ''}
          className="h-12 w-36 rounded-md border bg-background px-3 text-lg"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Unidad
        <select
          name="vidaUnidad"
          defaultValue={vida.vidaUnidad}
          className="h-12 rounded-md border bg-background px-3 text-base"
        >
          <option value="DIAS">Días</option>
          <option value="MESES">Meses</option>
          <option value="ANIOS">Años</option>
        </select>
      </label>
    </>
  );
}
