import type { Franquicia } from '@/lib/tarjeta';

const NOMBRES: Record<Franquicia, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  diners: 'Diners Club',
  maestro: 'Maestro',
};

/** Las de dos círculos se reconocen por sus colores; las demás, por su nombre. */
const CIRCULOS: Partial<Record<Franquicia, readonly [string, string]>> = {
  mastercard: ['#eb001b', '#f79e1b'],
  maestro: ['#0099df', '#ed0006'],
};
const LETREROS: Partial<Record<Franquicia, readonly [texto: string, fondo: string]>> = {
  visa: ['VISA', '#1a1f71'],
  amex: ['AMEX', '#006fcf'],
  diners: ['Diners', '#004a97'],
};

/** PagoSim devuelve la marca en minúsculas; una desconocida se muestra tal cual. */
export function nombreDeMarca(marca: string): string {
  return NOMBRES[marca.toLowerCase() as Franquicia] ?? marca;
}

function Dibujo({ franquicia }: { franquicia: Franquicia }) {
  const circulos = CIRCULOS[franquicia];
  if (circulos) {
    return (
      <svg viewBox="0 0 40 24" className="h-6 w-10" aria-hidden="true">
        <circle cx="15" cy="12" r="9" fill={circulos[0]} />
        <circle cx="25" cy="12" r="9" fill={circulos[1]} fillOpacity="0.85" />
      </svg>
    );
  }
  const [texto, fondo] = LETREROS[franquicia] ?? [NOMBRES[franquicia], '#374151'];
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: fondo }}
      className="rounded px-1.5 py-0.5 text-xs font-semibold text-white"
    >
      {texto}
    </span>
  );
}

/** Va dentro del campo del número; el nombre se anuncia a quien usa lector de pantalla. */
export function MarcaFranquicia({ franquicia }: { franquicia: Franquicia | null }) {
  return (
    <span
      role="status"
      className="pointer-events-none absolute inset-y-0 right-3 flex items-center"
    >
      {franquicia && (
        <>
          <Dibujo franquicia={franquicia} />
          <span className="sr-only">{NOMBRES[franquicia]}</span>
        </>
      )}
    </span>
  );
}
