import { Campo } from '@/components/configuracion/campo';

interface Valores {
  readonly kmDiario?: number | null;
  readonly venceSoat?: string | null;
  readonly venceTecnomecanica?: string | null;
}

const opcional = (f: FormData, campo: string): string | null => {
  const v = String(f.get(campo) ?? '').trim();
  return v === '' ? null : v;
};

/** Lee los campos del formulario: vacío es null, para poder borrar una fecha. */
export function datosMantenimiento(f: FormData) {
  const km = opcional(f, 'kmDiario');
  return {
    kmDiario: km === null ? null : Number(km),
    venceSoat: opcional(f, 'venceSoat'),
    venceTecnomecanica: opcional(f, 'venceTecnomecanica'),
  };
}

/**
 * Km al día y vencimientos. Con ellos la app avisa antes del próximo mantenimiento
 * y antes de que venzan el SOAT y la técnico-mecánica. Todos son opcionales.
 */
export function CamposMantenimiento({ moto }: { readonly moto?: Valores }) {
  return (
    <>
      <Campo
        etiqueta="Km que anda al día (aprox.)"
        name="kmDiario"
        type="number"
        inputMode="decimal"
        min={1}
        max={1000}
        step="any"
        defaultValue={moto?.kmDiario ?? ''}
        ayuda="Para avisar cuándo le toca el próximo mantenimiento"
      />
      <Campo
        etiqueta="Vence el SOAT"
        name="venceSoat"
        type="date"
        defaultValue={moto?.venceSoat ?? ''}
      />
      <Campo
        etiqueta="Vence la técnico-mecánica"
        name="venceTecnomecanica"
        type="date"
        defaultValue={moto?.venceTecnomecanica ?? ''}
      />
    </>
  );
}
