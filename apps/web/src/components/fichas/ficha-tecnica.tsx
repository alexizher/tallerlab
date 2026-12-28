'use client';

import type { FichaTecnica } from '@tallerlab/contracts';
import { esCambio, porGrupo, porKilometraje, textoFuente } from './agrupar';
import { KitDeArrastre } from './kit-de-arrastre';

type Fuente = FichaTecnica['datos'][number]['fuente'];

function Fuente({ fuente, nota }: { readonly fuente: Fuente; readonly nota?: string }) {
  return (
    <span className="block text-xs text-muted-foreground">
      {'url' in fuente ? (
        <a href={fuente.url} target="_blank" rel="noreferrer" className="underline">
          {textoFuente(fuente)}
        </a>
      ) : (
        textoFuente(fuente)
      )}
      {nota && <> · {nota}</>}
    </span>
  );
}

type Tarea = FichaTecnica['mantenimiento'][number];

function ListaTareas({ titulo, tareas }: { readonly titulo?: string; readonly tareas: Tarea[] }) {
  return (
    <>
      {titulo && <p className="mt-1 text-sm font-semibold">{titulo}</p>}
      <ul className="list-disc pl-5 text-sm">
        {tareas.map((t) => (
          <li key={t.tarea}>
            {t.tarea}
            <Fuente fuente={t.fuente} nota={t.nota} />
          </li>
        ))}
      </ul>
    </>
  );
}

/** Lo que más se pregunta en el taller, arriba y grande. */
const A_LA_MANO = ['Aceite de motor', 'Bujía', 'Válvulas', 'Llantas'];

export function VistaFicha({ ficha }: { readonly ficha: FichaTecnica }) {
  const grupos = porGrupo(ficha.datos);
  const destacados = grupos.filter(([g]) => A_LA_MANO.includes(g));
  const resto = grupos.filter(([g]) => !A_LA_MANO.includes(g));

  return (
    <article className="flex flex-col gap-4">
      <header>
        <h2 className="font-heading text-2xl font-semibold">
          {ficha.marca} {ficha.modelo}
        </h2>
        {(ficha.variantes.length > 0 || ficha.anios) && (
          <p className="text-sm text-muted-foreground">
            {[ficha.variantes.join(', '), ficha.anios].filter(Boolean).join(' · ')}
          </p>
        )}
      </header>

      {destacados.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {destacados.map(([grupo, datos]) => (
            <section key={grupo} className="rounded-xl bg-card p-4">
              <h3 className="mb-2 font-heading text-lg font-semibold">{grupo}</h3>
              <dl className="flex flex-col gap-2">
                {datos.map((d) => (
                  <div key={d.nombre}>
                    <dt className="text-sm text-muted-foreground">{d.nombre}</dt>
                    <dd className="text-lg font-semibold">{d.valor}</dd>
                    <Fuente fuente={d.fuente} nota={d.nota} />
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      )}

      <KitDeArrastre ficha={ficha} />

      {ficha.torques.length > 0 && (
        <details className="rounded-xl bg-card p-4" open>
          <summary className="cursor-pointer font-heading text-lg font-semibold">
            Torques de apriete
          </summary>
          <table className="mt-2 w-full text-left text-sm">
            <tbody>
              {ficha.torques.map((t) => (
                <tr key={t.pieza} className="border-t border-border align-top">
                  <th scope="row" className="py-2 pr-3 font-normal">
                    {t.pieza}
                    <Fuente fuente={t.fuente} nota={t.nota} />
                  </th>
                  <td className="py-2 text-right text-base font-semibold whitespace-nowrap">
                    {t.valor}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}

      {ficha.mantenimiento.length > 0 && (
        <details className="rounded-xl bg-card p-4">
          <summary className="cursor-pointer font-heading text-lg font-semibold">
            Mantenimiento por kilometraje
          </summary>
          {porKilometraje(ficha.mantenimiento).map(([km, tareas]) => {
            const cambios = tareas.filter((t) => esCambio(t.tarea));
            const revisiones = tareas.filter((t) => !esCambio(t.tarea));
            return (
              <section key={km} className="mt-3 border-t border-border pt-3">
                <h4 className="font-semibold">{km.toLocaleString('es-CO')} km</h4>
                {cambios.length > 0 && <ListaTareas titulo="Se cambia" tareas={cambios} />}
                {revisiones.length > 0 && (
                  <details>
                    <summary className="cursor-pointer text-sm text-muted-foreground">
                      {revisiones.length} revisiones y ajustes
                    </summary>
                    <ListaTareas tareas={revisiones} />
                  </details>
                )}
              </section>
            );
          })}
        </details>
      )}

      {resto.map(([grupo, datos]) => (
        <details key={grupo} className="rounded-xl bg-card p-4">
          <summary className="cursor-pointer font-heading text-lg font-semibold">{grupo}</summary>
          <dl className="mt-2 grid gap-2 sm:grid-cols-2">
            {datos.map((d) => (
              <div key={d.nombre}>
                <dt className="text-sm text-muted-foreground">{d.nombre}</dt>
                <dd className="font-semibold">{d.valor}</dd>
                <Fuente fuente={d.fuente} nota={d.nota} />
              </div>
            ))}
          </dl>
        </details>
      ))}
    </article>
  );
}
