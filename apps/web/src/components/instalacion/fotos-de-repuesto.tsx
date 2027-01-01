import { type FotosInstalacion, type MomentoFoto, NOMBRE_MOMENTO } from '@tallerlab/contracts';
import { FotoProtegida } from '@/components/foto-protegida';

export const rutaFoto = (r: FotosInstalacion, momento: MomentoFoto) =>
  `/ordenes/${r.ordenId}/repuestos/${r.lineaId}/fotos/${momento}`;

/** Pieza retirada y pieza nueva, lado a lado. */
export function FotosDeRepuesto({ repuesto }: { repuesto: FotosInstalacion }) {
  if (repuesto.fotos.length === 0) return null;
  return (
    <div className="grid max-w-sm grid-cols-2 gap-2">
      {repuesto.fotos.map(({ momento, version }) => (
        <figure key={momento} className="flex flex-col gap-1">
          <FotoProtegida
            ruta={`${rutaFoto(repuesto, momento)}?v=${version}`}
            alt={`${NOMBRE_MOMENTO[momento]}: ${repuesto.descripcion}`}
          />
          <figcaption className="text-sm text-muted-foreground">
            {NOMBRE_MOMENTO[momento]}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
