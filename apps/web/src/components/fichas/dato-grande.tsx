import type { FichaTecnica } from '@tallerlab/contracts';
import { cn } from '@/lib/utils';
import { enlaceDeFuente, numeroYUnidad, partirValor, textoPagina } from './vista';

type Dato = FichaTecnica['datos'][number];

/** Largo del texto hasta el que cabe cada tamaño en media pantalla de celular. */
const CABE_GRANDE = 9;
const CABE_MEDIANO = 15;

/** La cifra manda y la unidad acompaña; los textos largos bajan de tamaño en vez de cortarse. */
export function Valor({
  valor,
  className,
}: {
  readonly valor: string;
  readonly className?: string;
}) {
  const { principal, detalle } = partirValor(valor);
  const { numero, unidad } = numeroYUnidad(principal);
  const tamano =
    principal.length <= CABE_GRANDE
      ? 'text-4xl'
      : principal.length <= CABE_MEDIANO
        ? 'text-[1.7rem]'
        : 'text-xl';
  return (
    <>
      <span
        className={cn('font-heading leading-tight font-medium tabular-nums', tamano, className)}
      >
        {numero}
        {unidad && <span className="text-[0.62em] text-muted-foreground"> {unidad}</span>}
      </span>
      {detalle && <span className="block text-sm text-muted-foreground">{detalle}</span>}
    </>
  );
}

export function Origen({
  fuente,
  unicoManual,
}: {
  readonly fuente: Dato['fuente'];
  readonly unicoManual: boolean;
}) {
  const texto = textoPagina(fuente, unicoManual);
  return 'url' in fuente ? (
    <a href={enlaceDeFuente(fuente)} target="_blank" rel="noreferrer" className="underline">
      {texto}
    </a>
  ) : (
    <>{texto}</>
  );
}

/** Origen sin repetir de varios datos: "pág. 8 · pág. 10". */
export function Origenes({
  datos,
  unicoManual,
  className,
}: {
  readonly datos: readonly { readonly fuente: Dato['fuente'] }[];
  readonly unicoManual: boolean;
  readonly className?: string;
}) {
  const unicos = [
    ...new Map(datos.map((d) => [textoPagina(d.fuente, unicoManual), d.fuente])).values(),
  ];
  return (
    <span className={cn('text-right text-xs text-muted-foreground', className)}>
      {unicos.map((fuente, i) => (
        <span key={textoPagina(fuente, unicoManual)}>
          {i > 0 && ' · '}
          <Origen fuente={fuente} unicoManual={unicoManual} />
        </span>
      ))}
    </span>
  );
}

/** Los datos que acompañan a los grandes, uno por renglón. */
export function DatosEnRenglon({ datos }: { readonly datos: readonly Dato[] }) {
  if (datos.length === 0) return null;
  return (
    <dl className="flex flex-col gap-1.5">
      {datos.map((d) => (
        <div
          key={`${d.nombre} ${d.valor}`}
          className="flex flex-wrap items-baseline justify-between gap-x-4"
        >
          <dt className="text-muted-foreground">{d.nombre}</dt>
          <dd className="ml-auto text-right font-heading text-xl leading-tight font-medium">
            {d.valor}
          </dd>
          {d.nota && <dd className="w-full text-sm text-muted-foreground">{d.nota}</dd>}
        </div>
      ))}
    </dl>
  );
}
