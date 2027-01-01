import type { FichaTecnica } from '@tallerlab/contracts';
import { cn } from '@/lib/utils';
import { DatosEnRenglon, Origenes, Valor } from './dato-grande';
import { nombreCorto, principales } from './vista';

type Dato = FichaTecnica['datos'][number];

/** Más largo que esto no cabe en media pantalla: ocupa el renglón completo. */
const CABE_EN_MEDIO = 22;
/** Una nota más larga en media pantalla se vuelve una columna de muchos renglones. */
const NOTA_EN_MEDIO = 45;

/** Aceite, bujía o válvulas: los dos datos que se buscan, en grande, y los demás debajo. */
export function GrupoALaMano({
  grupo,
  datos,
  unicoManual,
}: {
  readonly grupo: string;
  readonly datos: readonly Dato[];
  readonly unicoManual: boolean;
}) {
  const { grandes, resto } = principales(grupo, datos);
  return (
    <section className="flex flex-col gap-1.5 px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold">{grupo}</h3>
        <Origenes datos={datos} unicoManual={unicoManual} />
      </div>
      {grandes.length > 0 && (
        <dl className="grid grid-cols-2 gap-3">
          {grandes.map((d) => (
            <div
              key={d.nombre}
              className={cn(
                'min-w-0',
                (d.valor.length > CABE_EN_MEDIO || (d.nota?.length ?? 0) > NOTA_EN_MEDIO) &&
                  'col-span-2',
              )}
            >
              <dt className="text-sm text-muted-foreground">{nombreCorto(d.nombre)}</dt>
              <dd>
                <Valor valor={d.valor} />
                {d.nota && <span className="block text-sm text-muted-foreground">{d.nota}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <DatosEnRenglon datos={resto} />
    </section>
  );
}
