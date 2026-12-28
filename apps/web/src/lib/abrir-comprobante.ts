/** Tiempo para que la pestaña nueva lea el comprobante antes de liberarlo de memoria. */
const LIBERAR_COMPROBANTE_MS = 60_000;

/** Abre en otra pestaña el comprobante que subió el cliente. Un PDF se descarga. */
export function abrirComprobante(blob: Blob, nombrePdf: string): void {
  const url = URL.createObjectURL(blob);
  if (blob.type === 'application/pdf') {
    // Lo sube el cliente: un PDF se abre fuera de la app, no dentro de ella.
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombrePdf;
    enlace.click();
  } else {
    window.open(url, '_blank', 'noopener');
  }
  setTimeout(() => URL.revokeObjectURL(url), LIBERAR_COMPROBANTE_MS);
}
