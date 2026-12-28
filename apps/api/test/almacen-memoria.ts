import type { AlmacenArchivos, ArchivoGuardado } from '../src/shared/domain/index.js';

/** Almacén en memoria para pruebas de integración sin S3. */
export class AlmacenEnMemoria implements AlmacenArchivos {
  readonly archivos = new Map<string, ArchivoGuardado>();

  async guardar(clave: string, archivo: ArchivoGuardado): Promise<void> {
    this.archivos.set(clave, archivo);
  }

  async leer(clave: string): Promise<ArchivoGuardado | null> {
    return this.archivos.get(clave) ?? null;
  }

  async borrar(clave: string): Promise<void> {
    this.archivos.delete(clave);
  }
}
