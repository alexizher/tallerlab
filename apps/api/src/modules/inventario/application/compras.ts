import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { NuevaCompra } from '@tallerlab/contracts';
import { comprobanteValido, extensionDelComprobante } from '../../../shared/domain/comprobante.js';
import {
  ALMACEN,
  type AlmacenArchivos,
  PROCESADOR_IMAGENES,
  type ProcesadorImagenes,
} from '../../../shared/domain/index.js';
import { COMPRAS, type ComprasRepositorio } from '../domain/compras.js';

@Injectable()
export class Compras {
  private readonly logger = new Logger(Compras.name);

  constructor(
    @Inject(COMPRAS) private readonly repo: ComprasRepositorio,
    @Inject(ALMACEN) private readonly almacen: AlmacenArchivos,
    @Inject(PROCESADOR_IMAGENES) private readonly imagenes: ProcesadorImagenes,
  ) {}

  async registrar(actor: string, datos: NuevaCompra, adjunto?: Buffer) {
    const id = randomUUID();
    let clave: string | null = null;
    if (adjunto) {
      const archivo = await comprobanteValido(this.imagenes, adjunto);
      if (!archivo.ok) return archivo;
      clave = `compras/${id}/factura.${extensionDelComprobante(archivo.value)}`;
      await this.almacen.guardar(clave, archivo.value);
    }
    try {
      const resultado = await this.repo.registrar(id, actor, datos, clave);
      if (!resultado.ok) await this.limpiar(clave);
      return resultado;
    } catch (error) {
      await this.limpiar(clave);
      throw error;
    }
  }

  async abrirArchivo(id: string) {
    const clave = await this.repo.archivo(id);
    return clave ? this.almacen.leer(clave) : null;
  }

  private async limpiar(clave: string | null): Promise<void> {
    if (!clave) return;
    try {
      await this.almacen.borrar(clave);
    } catch (error) {
      this.logger.warn(`No se pudo limpiar el adjunto de una compra fallida: ${clave}`, error);
    }
  }
}
