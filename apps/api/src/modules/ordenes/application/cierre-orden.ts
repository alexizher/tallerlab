import { Inject, Injectable } from '@nestjs/common';
import type { ResumenPagos } from '@tallerlab/contracts';
import {
  ALMACEN,
  type AlmacenArchivos,
  type ArchivoGuardado,
  type ErrorImagen,
  esAdmin,
  esPersonal,
  PROCESADOR_IMAGENES,
  type ProcesadorImagenes,
  RELOJ,
  type Reloj,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import { StockInsuficienteError } from '../../../shared/domain/kardex.js';
import type { TransicionInvalida } from '../domain/estados-orden.js';
import type { MetodoPago } from '../domain/orden.js';
import { saldoDe } from '../domain/saldo.js';
import {
  CIERRE_REPOSITORIO,
  type CierreRepositorio,
  DIAS_GARANTIA_REPUESTOS,
  ORDEN_REPOSITORIO,
  type OrdenRepositorio,
  VersionDesactualizadaError,
} from '../domain/puertos.js';
import { comprobanteValido, extensionDelComprobante } from './comprobante.js';
import { ConsultarOrden } from './consultar-orden.js';
import { resumenDePagos } from './resumen-pagos.js';

const DIA_MS = 24 * 60 * 60 * 1000;

export type ErrorCierre =
  | 'NO_EXISTE'
  | 'PROHIBIDO'
  | 'NO_ESTA_LISTA'
  | 'FALTA_COMPROBANTE'
  | 'FIRMA_INVALIDA'
  | 'VERSION_DESACTUALIZADA'
  | 'STOCK_INSUFICIENTE'
  | TransicionInvalida
  | ErrorImagen;

/** Pago con Bre-B y entrega de la moto. Solo mostrador cobra y entrega. */
@Injectable()
export class CierreOrden {
  constructor(
    @Inject(ORDEN_REPOSITORIO) private readonly ordenes: OrdenRepositorio,
    @Inject(CIERRE_REPOSITORIO) private readonly cierre: CierreRepositorio,
    @Inject(PROCESADOR_IMAGENES) private readonly imagenes: ProcesadorImagenes,
    @Inject(ALMACEN) private readonly almacen: AlmacenArchivos,
    @Inject(RELOJ) private readonly reloj: Reloj,
    private readonly consultar: ConsultarOrden,
  ) {}

  /** El cliente sube la captura o el PDF de la transferencia. */
  async subirComprobante(
    actor: UsuarioAutenticado,
    ordenId: string,
    bytes: Buffer,
  ): Promise<Result<void, ErrorCierre>> {
    const orden = await this.consultar.resumen(actor, ordenId);
    if (!orden.ok) return orden;
    if (esPersonal(actor)) return Result.fail('PROHIBIDO');
    if (orden.value.estado !== 'LISTA_PARA_ENTREGA') return Result.fail('NO_ESTA_LISTA');

    const archivo = await comprobanteValido(this.imagenes, bytes);
    if (!archivo.ok) return archivo;
    const extension = extensionDelComprobante(archivo.value);
    const clave = `ordenes/${ordenId}/comprobante.${extension}`;
    await this.almacen.guardar(clave, archivo.value);
    await this.cierre.guardarComprobante(ordenId, clave);
    return Result.ok(undefined);
  }

  async leerComprobante(
    actor: UsuarioAutenticado,
    ordenId: string,
  ): Promise<Result<ArchivoGuardado, 'NO_EXISTE' | 'PROHIBIDO'>> {
    const acceso = await this.consultar.resumen(actor, ordenId);
    if (!acceso.ok) return acceso;
    const clave = await this.cierre.claveComprobante(ordenId);
    const archivo = clave ? await this.almacen.leer(clave) : null;
    return archivo ? Result.ok(archivo) : Result.fail('NO_EXISTE');
  }

  async registrarPago(
    actor: UsuarioAutenticado,
    ordenId: string,
    pago: { metodo: MetodoPago; version: number; referencia?: string | undefined },
  ): Promise<Result<void, ErrorCierre>> {
    if (!esAdmin(actor) && actor.rol !== 'RECEPCION') return Result.fail('PROHIBIDO');
    const { metodo, version, referencia = null } = pago;
    const orden = await this.ordenes.cargar(ordenId);
    const total = await this.cierre.total(ordenId);
    if (!orden || total === null) return Result.fail('NO_EXISTE');
    if (orden.version !== version) return Result.fail('VERSION_DESACTUALIZADA');
    // Se cobra lo que falta: los anticipos ya recibidos se descuentan del total.
    const { saldo } = saldoDe(total, await this.cierre.pagos(ordenId));
    // Bre-B no se marca pagado de palabra: primero el cliente sube el comprobante.
    // Con saldo cero no se cobra nada y no hay transferencia que comprobar.
    if (saldo > 0 && metodo === 'BREB' && !(await this.cierre.claveComprobante(ordenId)))
      return Result.fail('FALTA_COMPROBANTE');
    const pagada = orden.registrarPago(actor.id, saldo, metodo);
    if (!pagada.ok) return pagada;
    return this.guardar(() =>
      this.cierre.guardarPago(orden, { valor: saldo, metodo, registradoPor: actor.id, referencia }),
    );
  }

  /** Pagos de la orden: los ve el personal y el dueño, con el mismo acceso que la orden. */
  async pagos(
    actor: UsuarioAutenticado,
    ordenId: string,
  ): Promise<Result<ResumenPagos, 'NO_EXISTE' | 'PROHIBIDO'>> {
    const acceso = await this.consultar.resumen(actor, ordenId);
    if (!acceso.ok) return acceso;
    return this.resumenPagos(ordenId);
  }

  /** Pagos de la orden sin revisar el acceso: quien llama ya lo comprobó al cargarla. */
  async resumenPagos(ordenId: string): Promise<Result<ResumenPagos, 'NO_EXISTE'>> {
    const total = await this.cierre.total(ordenId);
    if (total === null) return Result.fail('NO_EXISTE');
    return Result.ok(resumenDePagos(total, await this.cierre.pagos(ordenId)));
  }

  /** Entrega con la firma del cliente; empieza a correr la garantía de los repuestos. */
  async entregar(
    actor: UsuarioAutenticado,
    ordenId: string,
    firma: Buffer,
    version: number,
  ): Promise<Result<void, ErrorCierre>> {
    if (!esAdmin(actor) && actor.rol !== 'RECEPCION') return Result.fail('PROHIBIDO');
    const orden = await this.ordenes.cargar(ordenId);
    if (!orden) return Result.fail('NO_EXISTE');
    if (orden.version !== version) return Result.fail('VERSION_DESACTUALIZADA');
    const entregada = orden.entregar(actor.id);
    if (!entregada.ok) return entregada;

    const imagen = await this.imagenes.normalizar(firma, { formato: 'png', maxLado: 1200 });
    if (!imagen.ok) return Result.fail('FIRMA_INVALIDA');
    const clave = `ordenes/${ordenId}/entrega/firma.png`;
    await this.almacen.guardar(clave, imagen.value);
    const garantiaHasta = new Date(this.reloj.ahora().getTime() + DIAS_GARANTIA_REPUESTOS * DIA_MS);
    return this.guardar(() => this.cierre.guardarEntrega(orden, clave, garantiaHasta, actor.id));
  }

  private async guardar(accion: () => Promise<void>): Promise<Result<void, ErrorCierre>> {
    try {
      await accion();
      return Result.ok(undefined);
    } catch (error) {
      if (error instanceof VersionDesactualizadaError) return Result.fail('VERSION_DESACTUALIZADA');
      if (error instanceof StockInsuficienteError) return Result.fail('STOCK_INSUFICIENTE');
      throw error;
    }
  }
}
