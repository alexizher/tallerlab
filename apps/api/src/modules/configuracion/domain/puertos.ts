import type {
  Horario,
  PasoTaller,
  PrimerosPasos,
  UbicacionTaller,
  VehiculosAtendidos,
} from '@tallerlab/contracts';

export interface DatosConfiguracion {
  readonly nombre: string;
  readonly vehiculos: VehiculosAtendidos;
  readonly nit: string | null;
  readonly razonSocial: string | null;
  readonly correoContacto: string | null;
  readonly llaveBreb: string | null;
  readonly banco: string | null;
  readonly direccion: string | null;
  readonly whatsapp: string | null;
  readonly horario: Horario | null;
  readonly qrBrebKey: string | null;
  readonly logoKey: string | null;
  readonly colorPrimario: string | null;
  readonly colorSecundario: string | null;
  readonly ingresoTitulo: string | null;
  readonly ingresoTexto: string | null;
  readonly resenaUrl: string | null;
  readonly ubicacion: UbicacionTaller | null;
}

export type CambiosConfiguracion = {
  readonly [K in keyof DatosConfiguracion]?: DatosConfiguracion[K] | undefined;
};

export interface ConfiguracionRepositorio {
  tallerActualId(): string;
  obtener(): Promise<DatosConfiguracion>;
  guardar(cambios: CambiosConfiguracion): Promise<DatosConfiguracion>;
}

export interface BahiaVista {
  readonly id: string;
  readonly nombre: string;
  readonly activa: boolean;
}

export interface BahiaRepositorio {
  listar(): Promise<readonly BahiaVista[]>;
  existeNombre(nombre: string, exceptoId?: string): Promise<boolean>;
  contarActivas(): Promise<number>;
  crear(nombre: string): Promise<BahiaVista>;
  /** Devuelve null si la bahía no existe. */
  actualizar(
    id: string,
    cambios: { nombre?: string | undefined; activa?: boolean | undefined },
  ): Promise<BahiaVista | null>;
}

export interface RepuestoIncluido {
  readonly repuestoId: string;
  readonly cantidad: number;
}

export interface PaqueteVista {
  readonly id: string;
  readonly nombre: string;
  readonly descripcion: string | null;
  readonly precioManoObra: number;
  readonly minutosEstimados: number;
  readonly kilometraje: number | null;
  readonly revisiones: readonly string[];
  readonly activo: boolean;
  readonly repuestos: readonly (RepuestoIncluido & { nombre: string })[];
}

export interface DatosPaquete {
  readonly nombre?: string | undefined;
  readonly descripcion?: string | undefined;
  readonly precioManoObra?: number | undefined;
  readonly minutosEstimados?: number | undefined;
  readonly kilometraje?: number | null | undefined;
  readonly revisiones?: readonly string[] | undefined;
  readonly activo?: boolean | undefined;
  readonly repuestos?: readonly RepuestoIncluido[] | undefined;
}

export interface PaqueteRepositorio {
  listar(soloActivos: boolean): Promise<readonly PaqueteVista[]>;
  existeNombre(nombre: string, exceptoId?: string): Promise<boolean>;
  repuestosExisten(ids: readonly string[]): Promise<boolean>;
  crear(
    datos: Required<Omit<DatosPaquete, 'activo' | 'descripcion' | 'kilometraje' | 'revisiones'>> & {
      descripcion?: string | undefined;
      kilometraje?: number | null | undefined;
      revisiones?: readonly string[] | undefined;
    },
  ): Promise<PaqueteVista>;
  /** Devuelve null si el paquete no existe. Si trae repuestos, reemplaza la lista. */
  actualizar(id: string, cambios: DatosPaquete): Promise<PaqueteVista | null>;
}

/** Lo que hay en el taller, sin interpretar: el caso de uso decide qué paso está hecho. */
export interface AvanceTaller {
  readonly ordenes: number;
  readonly enlaces: number;
  readonly paquetesActivos: number;
  /** Personal activo, con quien creó el taller. */
  readonly personas: number;
  readonly omitidos: readonly PasoTaller[];
  readonly vehiculo: PrimerosPasos['vehiculo'];
}

export interface PrimerosPasosRepositorio {
  avance(): Promise<AvanceTaller>;
  /** Suma los pasos a los que ya estaban omitidos. */
  omitir(pasos: readonly PasoTaller[]): Promise<void>;
}

export const PRIMEROS_PASOS_REPOSITORIO = Symbol('PrimerosPasosRepositorio');
export const CONFIGURACION_REPOSITORIO = Symbol('ConfiguracionRepositorio');
export const BAHIA_REPOSITORIO = Symbol('BahiaRepositorio');
export const PAQUETE_REPOSITORIO = Symbol('PaqueteRepositorio');

/** Clave fija del QR Bre-B en el almacén: solo hay uno por taller. */
export const CLAVE_QR_BREB = 'configuracion/qr-breb.png';
