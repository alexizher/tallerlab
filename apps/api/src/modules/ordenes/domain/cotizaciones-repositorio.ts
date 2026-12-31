import type {
  CanalCotizacion,
  CotizacionPublica,
  CotizacionTaller,
  DecisionCotizacion,
  LineaCotizacion,
  NuevaCotizacion,
  ConsultaCotizaciones,
  Pagina,
} from '@tallerlab/contracts';
import type { Result } from '../../../shared/domain/result.js';

export type ErrorCotizacion =
  | 'MOTO_NO_EXISTE'
  | 'REPUESTO_NO_EXISTE'
  | 'TOTAL_INVALIDO'
  | 'NO_EXISTE'
  | 'YA_RESUELTA'
  | 'CANAL_NO_DISPONIBLE'
  | 'ENVIO_FALLIDO';

export interface CotizacionesRepositorio {
  crear(datos: NuevaCotizacion, ahora: Date): Promise<Result<CotizacionTaller, ErrorCotizacion>>;
  listar(filtro: ConsultaCotizaciones, ahora: Date): Promise<Pagina<CotizacionTaller>>;
  detalle(id: string, ahora: Date): Promise<CotizacionTaller | null>;
  porEnlace(token: string, ahora: Date): Promise<CotizacionPublica | null>;
  decidir(
    token: string,
    decision: DecisionCotizacion,
    ahora: Date,
  ): Promise<Result<CotizacionPublica, ErrorCotizacion>>;
  aceptada(id: string, motoId: string): Promise<LineaCotizacion[] | null>;
  destinatario(id: string): Promise<DestinatarioCotizacion | null>;
}

export const COTIZACIONES_REPOSITORIO = Symbol('CotizacionesRepositorio');

export interface DestinatarioCotizacion {
  readonly usuarioId: string;
  readonly email: string | null;
  readonly telefono: string | null;
  readonly ultimoMensajeWhatsappEn: Date | null;
  readonly avisos: Readonly<Record<CanalCotizacion, boolean>>;
}

export interface AvisarCotizacion {
  enviar(
    cotizacion: CotizacionTaller,
    canal: CanalCotizacion,
    destinatario: DestinatarioCotizacion,
  ): Promise<boolean>;
}
export const AVISAR_COTIZACION = Symbol('AvisarCotizacion');
