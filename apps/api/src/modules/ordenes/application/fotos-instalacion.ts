import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { FotosInstalacion, MomentoFoto } from '@tallerlab/contracts';
import {
  ALMACEN,
  type AlmacenArchivos,
  type ArchivoGuardado,
  type ErrorImagen,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import {
  ESTADOS_CON_FOTOS_FIJAS,
  FOTOS_INSTALACION,
  type FotosInstalacionRepositorio,
} from '../domain/fotos-instalacion.js';
import { ConsultarOrden } from './consultar-orden.js';
import { GuardarFotosPropuesta } from './fotos-propuesta.js';

type ErrorAcceso = 'NO_EXISTE' | 'PROHIBIDO';
export type ErrorFotoInstalacion = ErrorAcceso | 'ORDEN_CERRADA' | ErrorImagen;

/** Fotos opcionales de la pieza retirada y de la nueva, por repuesto de la orden. */
@Injectable()
export class GestionarFotosInstalacion {
  private readonly logger = new Logger(GestionarFotosInstalacion.name);

  constructor(
    @Inject(FOTOS_INSTALACION) private readonly repo: FotosInstalacionRepositorio,
    @Inject(ALMACEN) private readonly almacen: AlmacenArchivos,
    private readonly subir: GuardarFotosPropuesta,
    private readonly consultar: ConsultarOrden,
  ) {}

  async listar(
    actor: UsuarioAutenticado,
    ordenId: string,
  ): Promise<Result<readonly FotosInstalacion[], ErrorAcceso>> {
    const acceso = await this.consultar.resumen(actor, ordenId);
    return acceso.ok ? Result.ok(await this.repo.listar(ordenId)) : acceso;
  }

  async leer(
    actor: UsuarioAutenticado,
    ordenId: string,
    lineaId: string,
    momento: MomentoFoto,
  ): Promise<Result<ArchivoGuardado, ErrorAcceso>> {
    const acceso = await this.consultar.resumen(actor, ordenId);
    if (!acceso.ok) return acceso;
    const clave = await this.repo.clave(ordenId, lineaId, momento);
    const archivo = clave ? await this.almacen.leer(clave) : null;
    return archivo ? Result.ok(archivo) : Result.fail('NO_EXISTE');
  }

  async guardar(
    actor: UsuarioAutenticado,
    destino: { ordenId: string; lineaId: string; momento: MomentoFoto },
    bytes: Buffer,
  ): Promise<Result<void, ErrorFotoInstalacion>> {
    const { ordenId, lineaId, momento } = destino;
    const acceso = await this.consultar.resumen(actor, ordenId);
    if (!acceso.ok) return acceso;
    if (ESTADOS_CON_FOTOS_FIJAS.some((e) => e === acceso.value.estado))
      return Result.fail('ORDEN_CERRADA');
    if (!(await this.repo.esRepuestoDeLaOrden(ordenId, lineaId))) return Result.fail('NO_EXISTE');

    const prefijo = `${momento.toLowerCase()}-${randomUUID()}`;
    const subidas = await this.subir.ejecutar(ordenId, lineaId, [bytes], prefijo, 'instalacion');
    if (!subidas.ok) return subidas;
    const foto = subidas.value[0]!;
    let sobrante: string | null = foto.clave;
    try {
      const guardada = await this.repo.guardar({ ...destino, foto, autorId: actor.id });
      if (typeof guardada === 'string') return Result.fail(guardada);
      sobrante = guardada.anterior;
      return Result.ok(undefined);
    } finally {
      if (sobrante) await this.borrar(sobrante);
    }
  }

  private async borrar(clave: string): Promise<void> {
    try {
      await this.almacen.borrar(clave);
    } catch (error) {
      this.logger.warn(`No se pudo borrar la foto de instalación ${clave}: ${String(error)}`);
    }
  }
}
