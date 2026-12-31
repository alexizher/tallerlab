import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  esAdmin,
  esPersonal,
  ALMACEN,
  type AlmacenArchivos,
  type ArchivoGuardado,
  type ErrorImagen,
  PROCESADOR_IMAGENES,
  type ProcesadorImagenes,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import type { MetodoPago, Orden } from '../domain/orden.js';
import {
  AnticipoCancelado,
  ComprobanteAnticipoRechazado,
  ComprobanteAnticipoSubido,
  type Propuesta,
  RepuestoAprobado,
  RepuestoRechazado,
} from '../domain/propuesta.js';
import {
  ORDEN_REPOSITORIO,
  type OrdenRepositorio,
  PROPUESTA_REPOSITORIO,
  type PropuestaRepositorio,
  ComprobanteCambiadoError,
  PropuestaYaResueltaError,
  VersionDesactualizadaError,
} from '../domain/puertos.js';
import { avanzarSiNoQuedanPendientes } from './avanzar-orden.js';
import { comprobanteValido, extensionDelComprobante } from './comprobante.js';
import { conReintento, REINTENTAR } from './con-reintento.js';

export type ErrorAnticipo =
  | 'NO_EXISTE'
  | 'PROHIBIDO'
  | 'NO_ESPERA_PAGO'
  | 'FALTA_COMPROBANTE'
  | 'COMPROBANTE_CAMBIO'
  | 'OCUPADO';

/**
 * Anticipo de un repuesto: el dueño sube el comprobante y mostrador confirma el pago,
 * rechaza el comprobante o cancela la propuesta. Solo ADMIN y RECEPCION deciden.
 */
@Injectable()
export class AnticipoPropuesta {
  private readonly logger = new Logger(AnticipoPropuesta.name);

  constructor(
    @Inject(ORDEN_REPOSITORIO) private readonly ordenes: OrdenRepositorio,
    @Inject(PROPUESTA_REPOSITORIO) private readonly propuestas: PropuestaRepositorio,
    @Inject(PROCESADOR_IMAGENES) private readonly imagenes: ProcesadorImagenes,
    @Inject(ALMACEN) private readonly almacen: AlmacenArchivos,
  ) {}

  /**
   * El dueño sube el comprobante (reemplaza el anterior). Quien llama ya comprobó que la
   * propuesta es de la moto del enlace.
   */
  async subirComprobante(
    propuestaId: string,
    bytes: Buffer,
  ): Promise<Result<void, ErrorAnticipo | ErrorImagen>> {
    const encontrada = await this.propuestas.buscar(propuestaId);
    if (!encontrada) return Result.fail('NO_EXISTE');
    return this.guardarSubida(encontrada.propuesta, bytes);
  }

  private async guardarSubida(
    propuesta: Propuesta,
    bytes: Buffer,
  ): Promise<Result<void, ErrorAnticipo | ErrorImagen>> {
    if (!propuesta.esperaPago) return Result.fail('NO_ESPERA_PAGO');
    const propuestaId = propuesta.datos.id;
    const archivo = await comprobanteValido(this.imagenes, bytes);
    if (!archivo.ok) return archivo;
    const { ordenId } = propuesta.datos;
    const clave = `ordenes/${ordenId}/propuestas/${propuestaId}/comprobante-${randomUUID()}.${extensionDelComprobante(archivo.value)}`;
    await this.almacen.guardar(clave, archivo.value);
    const evento = new ComprobanteAnticipoSubido(ordenId, {
      propuestaId,
      descripcion: propuesta.datos.descripcion,
    });
    const guardado = await this.propuestas.guardarComprobante(propuestaId, clave, evento);
    if (!guardado) {
      // La propuesta dejó de esperar el pago: el archivo recién subido no lo usa nadie.
      await this.borrarSinFallar(clave);
      return Result.fail('NO_ESPERA_PAGO');
    }
    if (guardado.anterior) await this.borrarSinFallar(guardado.anterior);
    return Result.ok(undefined);
  }

  /** El dueño con cuenta sube el comprobante de una propuesta de su moto. Otro usuario recibe NO_EXISTE. */
  async subirComprobanteDelDueno(
    actor: UsuarioAutenticado,
    propuestaId: string,
    bytes: Buffer,
  ): Promise<Result<void, ErrorAnticipo | ErrorImagen>> {
    const encontrada = await this.propuestas.buscar(propuestaId);
    if (!encontrada || esPersonal(actor) || encontrada.propietarioId !== actor.id)
      return Result.fail('NO_EXISTE');
    return this.guardarSubida(encontrada.propuesta, bytes);
  }

  async leerComprobante(
    actor: UsuarioAutenticado,
    propuestaId: string,
  ): Promise<Result<ArchivoGuardado & { clave: string }, 'NO_EXISTE' | 'PROHIBIDO'>> {
    if (!esMostrador(actor)) return Result.fail('PROHIBIDO');
    const clave = await this.propuestas.claveComprobante(propuestaId);
    const archivo = clave ? await this.almacen.leer(clave) : null;
    return archivo && clave ? Result.ok({ ...archivo, clave }) : Result.fail('NO_EXISTE');
  }

  /** El comprobante no sirve: se borra y el dueño debe subir otro. La propuesta sigue esperando. */
  async rechazarComprobante(
    actor: UsuarioAutenticado,
    propuestaId: string,
    comprobanteKey: string,
  ): Promise<Result<void, ErrorAnticipo>> {
    if (!esMostrador(actor)) return Result.fail('PROHIBIDO');
    const encontrada = await this.propuestas.buscar(propuestaId);
    if (!encontrada) return Result.fail('NO_EXISTE');
    const { propuesta } = encontrada;
    if (!propuesta.esperaPago) return Result.fail('NO_ESPERA_PAGO');
    if (!propuesta.datos.tieneComprobante) return Result.fail('FALTA_COMPROBANTE');
    const evento = new ComprobanteAnticipoRechazado(propuesta.datos.ordenId, {
      propuestaId,
      descripcion: propuesta.datos.descripcion,
    });
    try {
      const guardado = await this.propuestas.guardarComprobante(
        propuestaId,
        null,
        evento,
        comprobanteKey,
      );
      if (!guardado) return Result.fail('NO_ESPERA_PAGO');
    } catch (error) {
      if (error instanceof ComprobanteCambiadoError) return Result.fail('COMPROBANTE_CAMBIO');
      throw error;
    }
    await this.borrarSinFallar(comprobanteKey);
    return Result.ok(undefined);
  }

  /** Crea el pago del anticipo, aprueba la propuesta y, si no queda nada pendiente, mueve la orden. */
  confirmar(
    actor: UsuarioAutenticado,
    propuestaId: string,
    pago: { metodo: MetodoPago; comprobanteKey: string; referencia?: string | undefined },
  ): Promise<Result<void, ErrorAnticipo>> {
    return this.enLaOrden(actor, propuestaId, async (propuesta, orden) => {
      const confirmada = propuesta.confirmarPago();
      if (!confirmada.ok) return confirmada;
      const aprobada = confirmada.value;
      orden.registrar(
        new RepuestoAprobado(orden.id, {
          propuestaId,
          repuestoId: aprobada.datos.repuestoId,
          cantidad: aprobada.datos.cantidad,
        }),
      );
      await avanzarSiNoQuedanPendientes(this.propuestas, orden, aprobada, actor.id);
      await this.propuestas.guardarAnticipo(orden, aprobada, {
        metodo: pago.metodo,
        registradoPor: actor.id,
        comprobanteKey: pago.comprobanteKey,
        referencia: pago.referencia ?? null,
      });
      return Result.ok(undefined);
    });
  }

  /** El cliente no pagó: la propuesta queda rechazada y la orden sigue sin ese repuesto. */
  async cancelar(
    actor: UsuarioAutenticado,
    propuestaId: string,
  ): Promise<Result<void, ErrorAnticipo>> {
    const resultado = await this.enLaOrden(actor, propuestaId, async (propuesta, orden) => {
      const cancelada = propuesta.cancelarPorFaltaDePago();
      if (!cancelada.ok) return cancelada;
      orden.registrar(new RepuestoRechazado(orden.id, { propuestaId }));
      orden.registrar(
        new AnticipoCancelado(orden.id, { propuestaId, descripcion: propuesta.datos.descripcion }),
      );
      await avanzarSiNoQuedanPendientes(this.propuestas, orden, cancelada.value, actor.id);
      await this.propuestas.guardarCancelacion(orden, cancelada.value, actor.id);
      return Result.ok(undefined);
    });
    // Ya rechazada no recibe más subidas: el comprobante pendiente quedó sin uso.
    if (resultado.ok) {
      const pendiente = await this.propuestas.claveComprobante(propuestaId);
      if (pendiente) await this.borrarSinFallar(pendiente);
    }
    return resultado;
  }

  /**
   * Borra un comprobante ya reemplazado o rechazado, después de guardar el cambio. Si falla,
   * queda un archivo suelto y se avisa en el log: la petición no debe fallar por eso.
   * Un comprobante que respalda un pago no se toca.
   */
  private async borrarSinFallar(clave: string): Promise<void> {
    try {
      if (await this.propuestas.respaldaUnPago(clave)) return;
      await this.almacen.borrar(clave);
    } catch (error) {
      this.logger.warn(`No se pudo borrar el comprobante ${clave}: ${String(error)}`);
    }
  }

  /** Carga la propuesta y su orden, y corre la acción; si la orden cambió de versión, la repite. */
  private async enLaOrden(
    actor: UsuarioAutenticado,
    propuestaId: string,
    accion: (
      propuesta: Propuesta,
      orden: Orden,
    ) => Promise<Result<void, 'NO_ESPERA_PAGO' | 'FALTA_COMPROBANTE'>>,
  ): Promise<Result<void, ErrorAnticipo>> {
    if (!esMostrador(actor)) return Result.fail('PROHIBIDO');
    return conReintento<void, ErrorAnticipo>(async () => {
      const encontrada = await this.propuestas.buscar(propuestaId);
      if (!encontrada) return Result.fail('NO_EXISTE');
      const orden = await this.ordenes.cargar(encontrada.propuesta.datos.ordenId);
      if (!orden) return Result.fail('NO_EXISTE');
      try {
        return await accion(encontrada.propuesta, orden);
      } catch (error) {
        if (error instanceof ComprobanteCambiadoError) return Result.fail('COMPROBANTE_CAMBIO');
        if (error instanceof PropuestaYaResueltaError) return Result.fail('NO_ESPERA_PAGO');
        if (error instanceof VersionDesactualizadaError) return REINTENTAR;
        throw error;
      }
    });
  }
}

function esMostrador(actor: UsuarioAutenticado): boolean {
  return esAdmin(actor) || actor.rol === 'RECEPCION';
}
