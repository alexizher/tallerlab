/** Refresca sin navegar ni desmontar formularios. Devuelve la limpieza del ciclo. */
export function refrescarMientrasVisible(
  documento: EventTarget & { readonly visibilityState: string },
  actualizar: () => void,
): () => void {
  const siVisible = () => {
    if (documento.visibilityState === 'visible') actualizar();
  };
  const intervalo = setInterval(siVisible, 15_000);
  documento.addEventListener('visibilitychange', siVisible);
  return () => {
    clearInterval(intervalo);
    documento.removeEventListener('visibilitychange', siVisible);
  };
}
