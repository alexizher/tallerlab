import type { AjusteVidaRepuesto, VidaRepuestoOrden } from '@tallerlab/contracts';
export interface VidaRepuestosRepositorio {
  listar(ordenId: string): Promise<readonly VidaRepuestoOrden[]>;
  guardar(
    ordenId: string,
    lineaId: string,
    datos: AjusteVidaRepuesto,
  ): Promise<'OK' | 'NO_EXISTE' | 'VERSION_DESACTUALIZADA'>;
}
export const VIDA_REPUESTOS = Symbol('VidaRepuestos');
