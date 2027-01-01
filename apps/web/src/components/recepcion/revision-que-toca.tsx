'use client';

import { type CambioAnotado, esAceiteDeMotor, type RevisionDeFicha } from '@tallerlab/contracts';
import {
  conMarca,
  revisionesCercanas,
  sinLoAnotado,
  tocaA,
  yaToca,
} from '@/components/propuestas/plan-de-ficha';
import { useCambiosAnotados } from '@/components/propuestas/use-cambios-anotados';
import { usePiezasDeFicha } from '@/components/propuestas/use-piezas-de-ficha';

const enKm = (km: number) => `${km.toLocaleString('es-CO')} km`;

/** Al recibir: primero lo que el taller anotó en este vehículo y después la tabla del manual. */
export function RevisionQueToca({ motoId, km }: { readonly motoId: string; readonly km: number }) {
  const ficha = usePiezasDeFicha(motoId);
  const anotados = useCambiosAnotados(motoId) ?? [];
  return (
    <>
      <LoQueSeAnoto anotados={anotados} km={km} />
      {ficha && (
        <SegunElManual plan={ficha.plan} modelo={ficha.modelo} anotados={anotados} km={km} />
      )}
    </>
  );
}

function LoQueSeAnoto({
  anotados,
  km,
}: {
  readonly anotados: readonly CambioAnotado[];
  readonly km: number;
}) {
  // El aceite sale siempre: es lo que más preguntan. Lo demás, cuando ya le toca.
  const visibles = anotados
    .filter((a) => yaToca(a, km) || esAceiteDeMotor(a.descripcion))
    .sort((a, b) => tocaA(a) - tocaA(b));
  if (visibles.length === 0) return null;
  return (
    <section
      aria-label="Lo que se le puso en el taller"
      className="flex flex-col gap-2 rounded-md border p-4"
    >
      <h2 className="font-heading text-lg font-semibold">Lo que se le puso en el taller</h2>
      <ul className="flex flex-col gap-3">
        {visibles.map((a) => (
          <li key={`${a.descripcion}-${a.kmInstalacion}`} className="flex flex-col">
            <span className="font-medium">
              {conMarca(a)}: {yaToca(a, km) ? 'ya le toca' : `le toca a los ${enKm(tocaA(a))}`}
            </span>
            <span className="text-sm text-muted-foreground">
              Se puso a los {enKm(a.kmInstalacion)} y dura {enKm(a.vidaKm)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SegunElManual({
  plan,
  modelo,
  anotados,
  km,
}: {
  readonly plan: readonly RevisionDeFicha[];
  readonly modelo: string;
  readonly anotados: readonly CambioAnotado[];
  readonly km: number;
}) {
  const { actual, siguiente } = revisionesCercanas(plan, km);
  if (!actual && !siguiente) return null;
  const trabajos = sinLoAnotado(actual?.trabajos ?? [], anotados);
  return (
    <section
      aria-label="Revisión según el manual"
      className="flex flex-col gap-2 rounded-md border p-4 text-sm"
    >
      <h2 className="font-heading text-lg font-semibold">
        {actual
          ? `Por kilometraje le corresponde la revisión de ${enKm(actual.km)}`
          : 'Todavía no llega a la primera revisión'}
      </h2>
      {trabajos.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center">
            Ver los {trabajos.length} trabajos del manual de {modelo}
          </summary>
          <ul className="list-disc pl-5">
            {trabajos.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </details>
      )}
      <p className="text-muted-foreground">
        {siguiente ? `La que sigue es la de ${enKm(siguiente.km)}. ` : ''}
        {actual && 'Confirma con el cliente si ya se la hicieron.'}
      </p>
    </section>
  );
}
