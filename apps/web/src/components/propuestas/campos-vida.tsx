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
}: {
  vida: Pick<VidaRepuestoOrden, 'vidaKm' | 'vidaTiempo' | 'vidaUnidad'>;
}) {
  return (
    <>
      <label className="flex flex-col gap-1 text-sm">
        Cada cuántos km
        <input
          name="vidaKm"
          type="number"
          min="1"
          max="1000000"
          defaultValue={vida.vidaKm ?? ''}
          className="w-36 rounded-md border bg-background px-3 py-2"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Cada cuánto tiempo
        <input
          name="vidaTiempo"
          type="number"
          min="1"
          max="36500"
          defaultValue={vida.vidaTiempo ?? ''}
          className="w-36 rounded-md border bg-background px-3 py-2"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Unidad
        <select
          name="vidaUnidad"
          defaultValue={vida.vidaUnidad}
          className="rounded-md border bg-background px-3 py-2"
        >
          <option value="DIAS">Días</option>
          <option value="MESES">Meses</option>
          <option value="ANIOS">Años</option>
        </select>
      </label>
    </>
  );
}
