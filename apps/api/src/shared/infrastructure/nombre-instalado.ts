/** Las instalaciones nuevas guardan descripción; las antiguas conservan su catálogo. */
export function nombreInstalado(
  descripcion: string | null,
  nombreCatalogo: string | null | undefined,
): string {
  const nombre = descripcion ?? nombreCatalogo;
  if (!nombre) throw new Error('Instalación sin descripción ni referencia de catálogo');
  return nombre;
}
