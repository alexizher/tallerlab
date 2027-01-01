import type {
  AjusteRegreso,
  AjusteVidaRepuesto,
  RegresoPendiente,
  RegresoServicio,
  VidaRepuestoOrden,
} from '@tallerlab/contracts';

export type ResultadoVida = 'OK' | 'NO_EXISTE' | 'VERSION_DESACTUALIZADA';

export interface CierreRegreso {
  readonly motoId: string;
  readonly lineaId: string;
  readonly usuarioId: string;
  readonly en: Date;
}

export interface VidaRepuestosRepositorio {
  listar(ordenId: string): Promise<readonly VidaRepuestoOrden[]>;
  guardar(ordenId: string, lineaId: string, datos: AjusteVidaRepuesto): Promise<ResultadoVida>;
  /** La mano de obra de la orden, con lo que se dejó dicho de volver. */
  listarRegresos(ordenId: string): Promise<readonly RegresoServicio[]>;
  guardarRegreso(ordenId: string, lineaId: string, datos: AjusteRegreso): Promise<ResultadoVida>;
  /** Regresos sin cumplir de las órdenes entregadas de un vehículo. */
  regresosDeMoto(motoId: string): Promise<readonly RegresoPendiente[]>;
  /** Si esa persona tiene asignada una orden abierta de ese vehículo. */
  atiendeMoto(usuarioId: string, motoId: string): Promise<boolean>;
  /** false si ese regreso no existe, no es de ese vehículo o ya se cerró. */
  cerrarRegreso(cierre: CierreRegreso): Promise<boolean>;
}
export const VIDA_REPUESTOS = Symbol('VidaRepuestos');
