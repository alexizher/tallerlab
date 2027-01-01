/** Opciones de un toque: llenan el campo sin escribir. */
export function Atajos({
  titulo,
  opciones,
}: {
  readonly titulo: string;
  readonly opciones: readonly { readonly nombre: string; readonly alTocar: () => void }[];
}) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-2 sm:col-span-2">
      <p className="text-sm text-muted-foreground">{titulo}. Toca una opción o escribe.</p>
      <ul className="flex flex-wrap gap-2">
        {opciones.map(({ nombre, alTocar }) => (
          <li key={nombre}>
            <button
              type="button"
              onClick={alTocar}
              className="min-h-11 rounded-lg border px-3 py-2 text-left text-sm hover:bg-muted"
            >
              {nombre}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
