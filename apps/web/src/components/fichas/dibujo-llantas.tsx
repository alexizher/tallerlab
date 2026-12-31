import type { FichaTecnica } from '@tallerlab/contracts';
import { DatosEnRenglon, Origenes } from './dato-grande';
import { GrupoALaMano } from './grupo-a-la-mano';
import { type Llantas, llantasDeFicha } from './vista';

type Dato = FichaTecnica['datos'][number];

const TRAZO = {
  strokeWidth: 3,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/** Letra de la presión dentro de la llanta: una cifra sola va más grande que un rango. */
const tamanoPresion = (numero: string) => (numero.length <= 3 ? 46 : numero.length <= 5 ? 32 : 24);

function Rueda({
  x,
  presion,
}: {
  readonly x: number;
  readonly presion: Llantas['trasera']['presion'];
}) {
  return (
    <>
      <circle cx={x} cy={122} r={51} className="fill-grafito stroke-background" strokeWidth={8} />
      <text
        x={x}
        y={130}
        textAnchor="middle"
        className="fill-white font-heading font-medium"
        fontSize={tamanoPresion(presion.numero)}
      >
        {presion.numero}
      </text>
      <text x={x} y={149} textAnchor="middle" className="fill-border font-heading" fontSize={17}>
        {presion.unidad}
      </text>
    </>
  );
}

function Silueta({ scooter }: { readonly scooter: boolean }) {
  if (scooter) {
    return (
      <g className="fill-sidebar-accent stroke-sidebar-ring" {...TRAZO}>
        <path d="M54 62 L132 62 L146 118 L188 118 L206 44 L222 48 L212 132 L118 132 C110 100 84 84 54 78 Z" />
        <path d="M212 46 L200 30 L184 32 M218 70 L260 122" fill="none" />
      </g>
    );
  }
  return (
    <g className="fill-sidebar-accent stroke-sidebar-ring" {...TRAZO}>
      <path
        d="M66 122 L140 118 M66 122 L118 76 M176 118 L216 62 M260 122 L206 34 L188 30"
        fill="none"
      />
      <path d="M62 50 L84 50 C98 62 116 64 134 62 L134 80 L112 78 C94 74 76 64 62 50 Z" />
      <path d="M128 70 C140 44 190 42 212 60 L186 78 L134 80 Z" />
      <path d="M134 84 L184 82 L176 122 L140 122 Z" />
      <circle cx={224} cy={52} r={9} />
    </g>
  );
}

function Lado({
  nombre,
  llanta,
}: {
  readonly nombre: string;
  readonly llanta: Llantas['trasera'];
}) {
  return (
    <div>
      <p className="text-sm text-sidebar-foreground">{nombre}</p>
      <p className="font-heading text-2xl leading-tight font-medium">{llanta.medida}</p>
      {llanta.conParrillero && <p className="font-medium">{llanta.conParrillero} con parrillero</p>}
    </div>
  );
}

const enTexto = (p: Llantas['trasera']['presion']) => `${p.numero} ${p.unidad ?? ''}`.trim();

/** Las presiones dentro de cada llanta. Si la ficha no las trae claras, se listan como datos. */
export function DibujoLlantas({
  datos,
  scooter,
  unicoManual,
}: {
  readonly datos: readonly Dato[];
  readonly scooter: boolean;
  readonly unicoManual: boolean;
}) {
  if (datos.length === 0) return null;
  const llantas = llantasDeFicha(datos);
  if (!llantas) {
    return (
      <div className="rounded-xl bg-card">
        <GrupoALaMano grupo="Llantas" datos={datos} unicoManual={unicoManual} />
      </div>
    );
  }
  const { delantera, trasera, aclaraciones, resto } = llantas;
  return (
    <div className="flex flex-col gap-2">
      <section className="flex flex-col gap-1 rounded-xl bg-grafito px-4 py-3 text-white">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-semibold">Llantas</h3>
          <Origenes datos={datos} unicoManual={unicoManual} className="text-sidebar-foreground" />
        </div>
        <svg
          viewBox="0 22 326 156"
          role="img"
          aria-label={`Presión delantera ${enTexto(delantera.presion)}, trasera ${enTexto(trasera.presion)}`}
          className="mx-auto w-full max-w-68 md:max-w-sm"
        >
          {/* Mira a la izquierda, como los otros dibujos: es el lado de la cadena. */}
          <g transform="translate(326 0) scale(-1 1)">
            <Silueta scooter={scooter} />
          </g>
          <Rueda x={66} presion={delantera.presion} />
          <Rueda x={260} presion={trasera.presion} />
        </svg>
        <div className="mx-auto grid w-full max-w-80 md:max-w-sm grid-cols-2 gap-3 text-center">
          <Lado nombre="Delantera" llanta={delantera} />
          <Lado nombre="Trasera" llanta={trasera} />
        </div>
        {aclaraciones.map((a) => (
          <p key={a} className="text-sm text-sidebar-foreground">
            {a}
          </p>
        ))}
      </section>
      {resto.length > 0 && (
        <div className="rounded-xl bg-card px-4 py-3">
          <DatosEnRenglon datos={resto} />
        </div>
      )}
    </div>
  );
}
