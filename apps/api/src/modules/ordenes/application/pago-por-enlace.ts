import { Inject, Injectable, Logger } from '@nestjs/common';
import type { PagoEnEnlace } from '@tallerlab/contracts';
import { Result, type UsuarioAutenticado } from '../../../shared/domain/index.js';
import { ENLACES_DE_ORDENES, type EnlacesDeOrdenes } from '../domain/puertos.js';
import { CierreOrden, type ErrorCierre } from './cierre-orden.js';
import { ConsultarOrden } from './consultar-orden.js';

interface OrdenPorPagar {
  readonly dueno: UsuarioAutenticado;
  readonly id: string;
  readonly pago: PagoEnEnlace;
}

/** Con el enlace de la moto el dueño ve cuánto paga y sube el comprobante, sin cuenta. */
@Injectable()
export class PagoPorEnlace {
  private readonly logger = new Logger(PagoPorEnlace.name);

  constructor(
    @Inject(ENLACES_DE_ORDENES) private readonly enlaces: EnlacesDeOrdenes,
    private readonly consultar: ConsultarOrden,
    private readonly cierre: CierreOrden,
  ) {}

  async pendiente(token: string): Promise<Result<PagoEnEnlace | null, 'NO_EXISTE'>> {
    const moto = await this.enlaces.motoPorToken(token);
    if (!moto) return Result.fail('NO_EXISTE');
    const orden = await this.porPagar(token);
    return Result.ok(orden?.pago ?? null);
  }

  async subirComprobante(token: string, bytes: Buffer): Promise<Result<void, ErrorCierre>> {
    if (!(await this.enlaces.motoPorToken(token))) return Result.fail('NO_EXISTE');
    const orden = await this.porPagar(token);
    if (!orden) return Result.fail('NO_ESTA_LISTA');
    return this.cierre.subirComprobante(orden.dueno, orden.id, bytes);
  }

  private async porPagar(token: string): Promise<OrdenPorPagar | null> {
    const moto = await this.enlaces.motoPorToken(token);
    if (!moto) return null;
    const dueno: UsuarioAutenticado = {
      id: moto.propietarioId,
      rol: 'CLIENTE',
      tallerId: moto.tallerId,
    };
    for (const { id, numero } of moto.ordenesAbiertas) {
      const resumen = await this.consultar.resumen(dueno, id);
      if (resumen.ok && resumen.value.estado === 'LISTA_PARA_ENTREGA') {
        // El dueño ya pasó el acceso en `resumen`: no se vuelve a cargar la orden.
        const pagos = await this.cierre.resumenPagos(id);
        if (!pagos.ok) {
          this.logger.warn(`No se pudo leer los pagos de la orden ${id}: ${pagos.error}`);
          continue;
        }
        const { tieneComprobante } = resumen.value;
        return { dueno, id, pago: { ordenNumero: numero, tieneComprobante, ...pagos.value } };
      }
    }
    return null;
  }
}
