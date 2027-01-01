import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { MAX_FOTOS_PROPUESTA } from '@tallerlab/contracts';
import {
  ALMACEN,
  type AlmacenArchivos,
  type ErrorImagen,
  PROCESADOR_IMAGENES,
  type ProcesadorImagenes,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import {
  type FotoPropuesta,
  ORDEN_REPOSITORIO,
  type OrdenRepositorio,
  PROPUESTA_REPOSITORIO,
  type PropuestaRepositorio,
  PropuestaCambiadaError,
  VersionDesactualizadaError,
} from '../domain/puertos.js';
import { CERRADAS, INTENTOS, puedeCorregir } from './corregir-propuesta.js';

const LADO_FOTO = 1600;

export type ErrorFotos =
  | 'NO_EXISTE'
  | 'PROHIBIDO'
  | 'SIN_FOTOS'
  | 'DEMASIADAS_FOTOS'
  | 'YA_RESUELTA'
  | 'ORDEN_CERRADA'
  | 'COMPROBANTE_PENDIENTE'
  | 'OCUPADO'
  | ErrorImagen;

/** Reduce cada foto a webp y la deja en el almacén, bajo la carpeta de la propuesta o la línea. */
@Injectable()
export class GuardarFotosPropuesta {
  constructor(
    @Inject(PROCESADOR_IMAGENES) private readonly imagenes: ProcesadorImagenes,
    @Inject(ALMACEN) private readonly almacen: AlmacenArchivos,
  ) {}

  async ejecutar(
    ordenId: string,
    duenoId: string,
    fotos: readonly Buffer[],
    prefijo = 'foto',
    carpeta: 'propuestas' | 'instalacion' = 'propuestas',
  ): Promise<Result<FotoPropuesta[], ErrorImagen>> {
    const procesadas = [];
    for (const bytes of fotos) {
      const foto = await this.imagenes.normalizar(bytes, { formato: 'webp', maxLado: LADO_FOTO });
      if (!foto.ok) return foto;
      procesadas.push(foto.value);
    }
    const guardadas: FotoPropuesta[] = [];
    for (const [i, foto] of procesadas.entries()) {
      const clave = `ordenes/${ordenId}/${carpeta}/${duenoId}/${prefijo}-${i}.webp`;
      await this.almacen.guardar(clave, foto);
      guardadas.push({ clave, bytes: foto.bytes.length, contentType: foto.contentType });
    }
    return Result.ok(guardadas);
  }
}

/** Foto movida, mal tomada o de otra pieza: el mecánico de la orden o el admin la cambian. */
@Injectable()
export class CambiarFotosPropuesta {
  private readonly logger = new Logger(CambiarFotosPropuesta.name);
  constructor(
    @Inject(ORDEN_REPOSITORIO) private readonly ordenes: OrdenRepositorio,
    @Inject(PROPUESTA_REPOSITORIO) private readonly propuestas: PropuestaRepositorio,
    private readonly guardar: GuardarFotosPropuesta,
    @Inject(ALMACEN) private readonly almacen: AlmacenArchivos,
  ) {}

  async ejecutar(
    actor: UsuarioAutenticado,
    propuestaId: string,
    fotos: readonly Buffer[],
  ): Promise<Result<void, ErrorFotos>> {
    if (fotos.length === 0) return Result.fail('SIN_FOTOS');
    if (fotos.length > MAX_FOTOS_PROPUESTA) return Result.fail('DEMASIADAS_FOTOS');
    let nuevas: FotoPropuesta[] = [];
    let confirmadas = false;
    try {
      for (let intento = 0; intento < INTENTOS; intento++) {
        const encontrada = await this.propuestas.buscar(propuestaId);
        if (!encontrada) return Result.fail('NO_EXISTE');
        const ordenId = encontrada.propuesta.datos.ordenId;
        const orden = await this.ordenes.cargar(ordenId);
        if (!orden) return Result.fail('NO_EXISTE');
        if (!puedeCorregir(actor, orden)) return Result.fail('PROHIBIDO');
        if (encontrada.propuesta.datos.estado === 'RECHAZADA') return Result.fail('YA_RESUELTA');
        if (CERRADAS.has(orden.estado)) return Result.fail('ORDEN_CERRADA');
        if (encontrada.propuesta.esperaPago && encontrada.propuesta.datos.tieneComprobante)
          return Result.fail('COMPROBANTE_PENDIENTE');

        // Se suben una sola vez, con claves nuevas para no pisar las anteriores.
        if (nuevas.length === 0) {
          const guardadas = await this.guardar.ejecutar(ordenId, propuestaId, fotos, randomUUID());
          if (!guardadas.ok) return guardadas;
          nuevas = guardadas.value;
        }
        try {
          const anteriores = await this.propuestas.reemplazarFotos(
            orden,
            encontrada.propuesta,
            nuevas,
            actor.id,
          );
          confirmadas = true;
          await this.borrarFotos(anteriores);
          return Result.ok(undefined);
        } catch (error) {
          if (error instanceof VersionDesactualizadaError) continue;
          if (error instanceof PropuestaCambiadaError) return Result.fail('OCUPADO');
          throw error;
        }
      }
      return Result.fail('OCUPADO');
    } finally {
      if (!confirmadas) await this.borrarFotos(nuevas.map((foto) => foto.clave));
    }
  }

  private async borrarFotos(claves: readonly string[]): Promise<void> {
    for (const clave of claves) {
      try {
        await this.almacen.borrar(clave);
      } catch (error) {
        this.logger.warn(`No se pudo borrar la foto de propuesta ${clave}: ${String(error)}`);
      }
    }
  }
}
