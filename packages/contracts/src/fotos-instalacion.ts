import { z } from 'zod';

/** La pieza que se quitó y la que quedó puesta. */
export const momentoFoto = z.enum(['RETIRADA', 'NUEVA']);
export type MomentoFoto = z.infer<typeof momentoFoto>;

export const NOMBRE_MOMENTO: Record<MomentoFoto, string> = {
  RETIRADA: 'Pieza retirada',
  NUEVA: 'Pieza nueva',
};

export const fotosInstalacion = z.object({
  ordenId: z.uuid(),
  lineaId: z.uuid(),
  descripcion: z.string(),
  /** La versión cambia al reemplazar la foto, para no mostrar la que guardó el navegador. */
  fotos: z.array(z.object({ momento: momentoFoto, version: z.string() })),
});
export type FotosInstalacion = z.infer<typeof fotosInstalacion>;
