import type { PlanPublico } from '@tallerlab/contracts';
import { GRUPOS, planesCon } from '@/lib/funciones-landing';

export function Funciones({ planes }: { readonly planes: readonly PlanPublico[] }) {
  return (
    <section
      id="funciones"
      aria-labelledby="titulo-funciones"
      className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16 sm:px-8 sm:py-24"
    >
      <h2
        id="titulo-funciones"
        className="font-heading text-4xl leading-none font-medium text-balance sm:text-5xl"
      >
        Lo que trae TallerLab
      </h2>
      <div className="mt-10 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {GRUPOS.map(({ titulo, funciones }) => (
          <div key={titulo} className="border-t-2 border-primary pt-4">
            <h3 className="font-heading text-2xl font-semibold">{titulo}</h3>
            <ul className="mt-3 space-y-3">
              {funciones.map(({ texto, requiere }) => {
                const enPlanes = requiere ? planesCon(planes, requiere) : null;
                return (
                  <li key={texto} className="text-pretty">
                    {texto}
                    {enPlanes && (
                      <span className="block text-sm text-muted-foreground">{enPlanes}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
