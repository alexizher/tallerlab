import type { FichaTecnica } from '@tallerlab/contracts';
import { Origen, Valor } from './dato-grande';

export function ListaTorques({
  torques,
  unicoManual,
}: {
  readonly torques: FichaTecnica['torques'];
  readonly unicoManual: boolean;
}) {
  if (torques.length === 0) {
    return <p className="rounded-xl bg-card p-4">La ficha de este modelo no trae torques.</p>;
  }
  return (
    <ul className="divide-y rounded-xl bg-card">
      {torques.map((t) => (
        <li
          key={`${t.pieza} ${t.valor}`}
          className="flex min-h-18 items-center justify-between gap-4 px-4 py-2"
        >
          <span className="text-lg leading-tight">
            {t.pieza}
            <span className="block text-xs text-muted-foreground">
              <Origen fuente={t.fuente} unicoManual={unicoManual} />
              {t.nota && ` · ${t.nota}`}
            </span>
          </span>
          <span className="max-w-[55%] text-right">
            <Valor valor={t.valor} />
          </span>
        </li>
      ))}
    </ul>
  );
}
