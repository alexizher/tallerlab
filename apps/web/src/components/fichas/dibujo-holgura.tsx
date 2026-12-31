import type { FichaTecnica, KitArrastre } from '@tallerlab/contracts';
import { Origen } from './dato-grande';
import { partirValor } from './vista';

/** Sitio de cada texto en public/dibujos/cadena.svg. */
const LIENZO = { ancho: 400, alto: 300 };
const CORONA = { x: 252, y: 154 };
const PINON = { x: 85, y: 138 };
const HOLGURA = { x: 169, y: 272 };

/** Cuánto se debe mover la cadena, sobre la rueda trasera; con los dientes si se conocen. */
export function DibujoHolgura({
  holgura,
  kit,
  descripcion,
  unicoManual,
}: {
  readonly holgura: FichaTecnica['datos'][number];
  readonly kit: KitArrastre | undefined;
  readonly descripcion: string;
  readonly unicoManual: boolean;
}) {
  const { principal, detalle } = partirValor(holgura.valor);
  const aclaraciones = [detalle, holgura.nota].filter(Boolean);
  return (
    <div className="flex flex-col gap-1 bg-grafito px-4 py-3 text-white">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold">{holgura.nombre}</h3>
        <span className="shrink-0 text-right text-xs text-sidebar-foreground">
          <Origen fuente={holgura.fuente} unicoManual={unicoManual} />
        </span>
      </div>
      <div className="relative mx-auto w-full max-w-md">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG propio: no hay nada que optimizar */}
        <img
          src="/dibujos/cadena.svg"
          alt=""
          width={LIENZO.ancho}
          height={LIENZO.alto}
          className="h-auto w-full"
        />
        <svg
          viewBox={`0 0 ${LIENZO.ancho} ${LIENZO.alto}`}
          role="img"
          aria-label={descripcion}
          className="absolute inset-0 size-full"
          textAnchor="middle"
        >
          <g className="fill-white font-heading font-medium">
            <text
              {...HOLGURA}
              fontSize={principal.length > 14 ? 28 : 38}
              className="stroke-grafito"
              strokeWidth={10}
              paintOrder="stroke"
            >
              {principal}
            </text>
            {kit?.corona && (
              <text {...CORONA} fontSize={38}>
                {kit.corona}
              </text>
            )}
            {kit?.pinon && (
              <text x={PINON.x} y={PINON.y - 36} fontSize={32}>
                {kit.pinon}
              </text>
            )}
          </g>
          <g className="fill-sidebar-foreground" fontSize={16}>
            {kit?.corona && (
              <text x={CORONA.x} y={CORONA.y + 20}>
                corona
              </text>
            )}
            {kit?.pinon && (
              <text x={PINON.x} y={PINON.y - 66}>
                piñón
              </text>
            )}
          </g>
        </svg>
      </div>
      {aclaraciones.map((a) => (
        <p key={a} className="text-sm text-sidebar-foreground">
          {a}
        </p>
      ))}
    </div>
  );
}
