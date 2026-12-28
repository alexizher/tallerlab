import { Placa } from '@/components/placa';
import { ESTADO } from '@/lib/estados-orden';
import { cn } from '@/lib/utils';

const COLUMNAS = [
  {
    estado: 'EN_DIAGNOSTICO',
    ordenes: [{ placa: 'RTB18E', servicio: 'Revisión de 6.000 km', mecanico: 'Camilo' }],
  },
  {
    estado: 'ESPERANDO_APROBACION',
    ordenes: [{ placa: 'KLM42F', servicio: 'Frenos', mecanico: 'Diana' }],
  },
  {
    estado: 'EN_REPARACION',
    ordenes: [
      { placa: 'HGT30E', servicio: 'Cambio de embrague', mecanico: 'Andrés' },
      { placa: 'WQP77D', servicio: 'Kit de arrastre', mecanico: 'Camilo' },
    ],
  },
  {
    estado: 'LISTA_PARA_ENTREGA',
    ordenes: [{ placa: 'JVN61C', servicio: 'Cambio de aceite', mecanico: 'Diana' }],
  },
] as const;

/** El tablero del taller con órdenes de ejemplo. Los nombres de las columnas son los de la app. */
export function MuestraTablero() {
  return (
    <figure>
      <div
        role="img"
        aria-label={`Ejemplo del tablero del taller, con órdenes en ${COLUMNAS.map(({ estado }) => ESTADO[estado].taller.toLowerCase()).join(', ')}.`}
        className="rounded-2xl bg-white/5 p-3 text-foreground sm:p-4"
      >
        <div aria-hidden className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {COLUMNAS.map(({ estado, ordenes }) => (
            <div key={estado} className="flex flex-col gap-2 rounded-lg bg-muted p-3">
              <p className="flex items-baseline justify-between gap-2 font-heading text-lg font-semibold">
                {ESTADO[estado].taller}
                <span className="font-sans text-sm font-normal text-muted-foreground">
                  {ordenes.length}
                </span>
              </p>
              {ordenes.map(({ placa, servicio, mecanico }) => (
                <div
                  key={placa}
                  className={cn(
                    'flex flex-col items-start gap-1.5 rounded-md bg-card p-3',
                    estado === 'ESPERANDO_APROBACION' && 'outline-2 outline-estado-espera',
                  )}
                >
                  <Placa placa={placa} />
                  <span className="font-medium">{servicio}</span>
                  <span className="text-sm text-muted-foreground">{mecanico}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mt-3 text-sm text-white/70">
        Tablero de órdenes. Datos de ejemplo.
      </figcaption>
    </figure>
  );
}
