export interface ArchivoGuardado {
  readonly bytes: Buffer;
  readonly contentType: string;
}

/** Almacenamiento de objetos (un proveedor S3 en la nube, SeaweedFS en local). */
export interface AlmacenArchivos {
  guardar(clave: string, archivo: ArchivoGuardado): Promise<void>;
  leer(clave: string): Promise<ArchivoGuardado | null>;
  /** Borra el objeto. Si no existe, no falla. */
  borrar(clave: string): Promise<void>;
}

export const ALMACEN = Symbol('AlmacenArchivos');
