import { CotizacionNoConvertibleError, lineasDeCotizacion } from '../domain/cotizacion.js';
import {
  COTIZACIONES_REPOSITORIO,
  type CotizacionesRepositorio,
} from '../domain/cotizaciones-repositorio.js';
import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { nivelValido, type RecepcionMoto } from '@tallerlab/contracts';
import {
  ALMACEN,
  type AlmacenArchivos,
  type ErrorImagen,
  PROCESADOR_IMAGENES,
  type ProcesadorImagenes,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import { type LineaOrden, Orden, type PuntoChecklist } from '../domain/orden.js';
import { OrdenFactory } from '../domain/orden-factory.js';
import {
  DATOS_PARA_RECEPCION,
  type DatosParaRecepcion,
  ORDEN_REPOSITORIO,
  type OrdenRepositorio,
  ReservaYaRecibidaError,
} from '../domain/puertos.js';

const LADO_FOTO = 1600;
const LADO_FIRMA = 1200;

export type ErrorRecepcion =
  | 'MOTO_NO_EXISTE'
  | 'RESERVA_NO_VALIDA'
  | 'COTIZACION_NO_CONVERTIBLE'
  | 'PAQUETE_NO_DISPONIBLE'
  | 'KM_MENOR_AL_REGISTRADO'
  | 'NIVEL_INVALIDO'
  | 'DANO_SIN_FOTO'
  | 'FOTO_SIN_PUNTO'
  | 'FIRMA_INVALIDA'
  | ErrorImagen;

export interface ArchivosRecepcion {
  readonly firma: Buffer;
  /** Foto por índice del punto del checklist. */
  readonly fotos: ReadonlyMap<number, Buffer>;
}

@Injectable()
export class RecibirMoto {
  private readonly logger = new Logger(RecibirMoto.name);
  constructor(
    @Inject(DATOS_PARA_RECEPCION) private readonly datos: DatosParaRecepcion,
    @Inject(ORDEN_REPOSITORIO) private readonly ordenes: OrdenRepositorio,
    @Inject(PROCESADOR_IMAGENES) private readonly imagenes: ProcesadorImagenes,
    @Inject(ALMACEN) private readonly almacen: AlmacenArchivos,
    @Inject(COTIZACIONES_REPOSITORIO) private readonly cotizaciones: CotizacionesRepositorio,
  ) {}

  async ejecutar(
    actor: UsuarioAutenticado,
    entrada: RecepcionMoto,
    archivos: ArchivosRecepcion,
  ): Promise<Result<{ id: string; numero: number }, ErrorRecepcion>> {
    const moto = await this.datos.moto(entrada.motoId);
    if (!moto) return Result.fail('MOTO_NO_EXISTE');
    if (entrada.kmIngreso < moto.kmActual) return Result.fail('KM_MENOR_AL_REGISTRADO');
    if (!nivelValido(moto.motor, entrada.gasolina)) return Result.fail('NIVEL_INVALIDO');

    const lineas = await this.lineasIniciales(entrada);
    if (!lineas.ok) return lineas;

    const fotosValidas = this.validarFotos(entrada, archivos.fotos);
    if (!fotosValidas.ok) return fotosValidas;

    const id = randomUUID();
    const guardados = await this.guardarArchivos(id, archivos);
    if (!guardados.ok) return guardados;

    const checklist: PuntoChecklist[] = entrada.checklist.map((p, i) => ({
      item: p.item,
      estado: p.estado,
      nota: p.nota ?? null,
      fotoKey: guardados.value.fotos.get(i) ?? null,
    }));
    const orden = Orden.recibir(id, {
      motoId: entrada.motoId,
      reservaId: entrada.reservaId ?? null,
      kmIngreso: entrada.kmIngreso,
      gasolina: entrada.gasolina,
      fallaReportada: entrada.fallaReportada ?? null,
      firmaIngresoKey: guardados.value.firma,
      lineas: lineas.value,
      checklist,
      medioPrevisto: entrada.medioPrevisto ?? null,
      anticipo: entrada.anticipo ? { ...entrada.anticipo, registradoPor: actor.id } : null,
    });
    try {
      const { numero } = await this.ordenes.guardarNueva(orden, entrada.cotizacionId);
      return Result.ok({ id, numero });
    } catch (error) {
      if (error instanceof CotizacionNoConvertibleError) {
        const claves = [guardados.value.firma, ...guardados.value.fotos.values()];
        await Promise.all(
          claves.map((clave) =>
            this.almacen.borrar(clave).catch((fallo: unknown) => {
              this.logger.warn(`No se pudo borrar el archivo de la recepción ${id}`, fallo);
            }),
          ),
        );
        return Result.fail('COTIZACION_NO_CONVERTIBLE');
      }
      if (error instanceof ReservaYaRecibidaError) return Result.fail('RESERVA_NO_VALIDA');
      throw error;
    }
  }

  /**
   * Con reserva o paquete, las líneas salen del paquete. Si entra solo por una falla, o con
   * una reserva de revisión (sin paquete), la orden arranca sin líneas: lo que haya que
   * cobrar se cotiza tras el diagnóstico.
   */
  private async lineasIniciales(
    entrada: RecepcionMoto,
  ): Promise<
    Result<
      LineaOrden[],
      'RESERVA_NO_VALIDA' | 'PAQUETE_NO_DISPONIBLE' | 'COTIZACION_NO_CONVERTIBLE'
    >
  > {
    if (entrada.cotizacionId) {
      const lineas = await this.cotizaciones.aceptada(entrada.cotizacionId, entrada.motoId);
      return lineas
        ? Result.ok(lineasDeCotizacion(lineas))
        : Result.fail('COTIZACION_NO_CONVERTIBLE');
    }
    if (!entrada.reservaId && !entrada.paqueteId && entrada.fallaReportada) {
      return Result.ok([]);
    }
    const paqueteId = await this.paqueteDe(entrada);
    if (!paqueteId.ok) return paqueteId;
    if (paqueteId.value === null) return Result.ok([]);
    const paquete = await this.datos.paquete(paqueteId.value);
    if (!paquete?.activo) return Result.fail('PAQUETE_NO_DISPONIBLE');
    return Result.ok(OrdenFactory.lineasDesdePaquete(paquete));
  }

  private async paqueteDe(
    entrada: RecepcionMoto,
  ): Promise<Result<string | null, 'RESERVA_NO_VALIDA' | 'PAQUETE_NO_DISPONIBLE'>> {
    if (!entrada.reservaId) {
      return entrada.paqueteId
        ? Result.ok(entrada.paqueteId)
        : Result.fail('PAQUETE_NO_DISPONIBLE');
    }
    const reserva = await this.datos.reserva(entrada.reservaId);
    if (
      !reserva ||
      reserva.estado !== 'ACTIVA' ||
      reserva.tieneOrden ||
      reserva.motoId !== entrada.motoId
    ) {
      return Result.fail('RESERVA_NO_VALIDA');
    }
    return Result.ok(reserva.paqueteId);
  }

  /** Cada daño se documenta con foto, y no se aceptan fotos de puntos que no existen. */
  private validarFotos(
    entrada: RecepcionMoto,
    fotos: ReadonlyMap<number, Buffer>,
  ): Result<void, 'DANO_SIN_FOTO' | 'FOTO_SIN_PUNTO'> {
    if ([...fotos.keys()].some((i) => i < 0 || i >= entrada.checklist.length)) {
      return Result.fail('FOTO_SIN_PUNTO');
    }
    const danoSinFoto = entrada.checklist.some((p, i) => p.estado === 'DANO' && !fotos.has(i));
    return danoSinFoto ? Result.fail('DANO_SIN_FOTO') : Result.ok(undefined);
  }

  private async guardarArchivos(
    ordenId: string,
    archivos: ArchivosRecepcion,
  ): Promise<
    Result<{ firma: string; fotos: Map<number, string> }, ErrorImagen | 'FIRMA_INVALIDA'>
  > {
    const firma = await this.imagenes.normalizar(archivos.firma, {
      formato: 'png',
      maxLado: LADO_FIRMA,
    });
    if (!firma.ok) return Result.fail('FIRMA_INVALIDA');

    const fotos = new Map<number, string>();
    const procesadas = [];
    for (const [indice, bytes] of archivos.fotos) {
      const foto = await this.imagenes.normalizar(bytes, { formato: 'webp', maxLado: LADO_FOTO });
      if (!foto.ok) return foto;
      procesadas.push({ indice, foto: foto.value });
    }

    const claveFirma = `ordenes/${ordenId}/ingreso/firma.png`;
    await this.almacen.guardar(claveFirma, firma.value);
    for (const { indice, foto } of procesadas) {
      const clave = `ordenes/${ordenId}/ingreso/punto-${indice}.webp`;
      await this.almacen.guardar(clave, foto);
      fotos.set(indice, clave);
    }
    return Result.ok({ firma: claveFirma, fotos });
  }
}
