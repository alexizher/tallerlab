/** Medidas del trazo: centros fijos y radio según los dientes de cada pieza. */
const CENTRO_CORONA = { x: 78, y: 74 };
const CENTRO_PINON = { x: 262, y: 74 };
const RADIO_CORONA = 66;
const RADIO_PINON_MINIMO = 21;

/** Contorno de la cadena: las dos tangentes externas y el arco que abraza cada pieza. */
function trazoCadena(radioCorona: number, radioPinon: number): string {
  const seno = (radioCorona - radioPinon) / (CENTRO_PINON.x - CENTRO_CORONA.x);
  const coseno = Math.sqrt(1 - seno ** 2);
  const punto = (c: { x: number; y: number }, r: number, lado: 1 | -1) =>
    `${(c.x + r * seno).toFixed(1)} ${(c.y + lado * r * coseno).toFixed(1)}`;
  return [
    `M${punto(CENTRO_CORONA, radioCorona, -1)}`,
    `L${punto(CENTRO_PINON, radioPinon, -1)}`,
    `A${radioPinon} ${radioPinon} 0 0 1 ${punto(CENTRO_PINON, radioPinon, 1)}`,
    `L${punto(CENTRO_CORONA, radioCorona, 1)}`,
    `A${radioCorona} ${radioCorona} 0 1 1 ${punto(CENTRO_CORONA, radioCorona, -1)}`,
    'Z',
  ].join(' ');
}

/** El trazo se voltea para que la rueda quede a la derecha, como en los otros dibujos. */
const ANCHO = 326;
const xCorona = ANCHO - CENTRO_CORONA.x;
const xPinon = ANCHO - CENTRO_PINON.x;

/** Corona y piñón a escala, con los dientes adentro. */
export function DibujoKit({
  pinon,
  corona,
  descripcion,
}: {
  readonly pinon: number;
  readonly corona: number;
  readonly descripcion: string;
}) {
  const radioPinon = Math.max(RADIO_PINON_MINIMO, Math.round((RADIO_CORONA * pinon) / corona));
  return (
    <svg
      viewBox={`0 0 ${ANCHO} 150`}
      role="img"
      aria-label={descripcion}
      className="mx-auto w-full max-w-sm"
    >
      <path
        transform={`translate(${ANCHO} 0) scale(-1 1)`}
        d={trazoCadena(RADIO_CORONA, radioPinon)}
        fill="none"
        className="stroke-foreground"
        strokeWidth={7}
        strokeDasharray="9 3.5"
      />
      <circle cx={xCorona} cy={CENTRO_CORONA.y} r={RADIO_CORONA - 7} className="fill-accent" />
      <circle cx={xPinon} cy={CENTRO_PINON.y} r={radioPinon - 6} className="fill-accent" />
      <g textAnchor="middle" className="fill-foreground font-heading font-medium">
        <text x={xCorona} y={82} fontSize={46}>
          {corona}
        </text>
        <text x={xPinon} y={82} fontSize={24}>
          {pinon}
        </text>
      </g>
      <g textAnchor="middle" className="fill-muted-foreground" fontSize={15}>
        <text x={xCorona} y={102}>
          corona
        </text>
        <text x={xPinon} y={CENTRO_PINON.y + radioPinon + 25}>
          piñón
        </text>
      </g>
    </svg>
  );
}
