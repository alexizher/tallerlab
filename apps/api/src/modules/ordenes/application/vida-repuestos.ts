import { Inject, Injectable } from '@nestjs/common';
import type { AjusteVidaRepuesto, VidaRepuestoOrden } from '@tallerlab/contracts';
import { Result, type UsuarioAutenticado } from '../../../shared/domain/index.js';
import { VIDA_REPUESTOS, type VidaRepuestosRepositorio } from '../domain/vida-repuestos.js';
import { ConsultarOrden } from './consultar-orden.js';
type ErrorVida = 'NO_EXISTE' | 'PROHIBIDO' | 'ORDEN_CERRADA' | 'VERSION_DESACTUALIZADA';
@Injectable()
export class VidaRepuestos {
  constructor(
    @Inject(VIDA_REPUESTOS) private readonly repo: VidaRepuestosRepositorio,
    private readonly consultar: ConsultarOrden,
  ) {}
  async listar(
    actor: UsuarioAutenticado,
    ordenId: string,
  ): Promise<Result<readonly VidaRepuestoOrden[], ErrorVida>> {
    const acceso = await this.consultar.resumen(actor, ordenId);
    return acceso.ok ? Result.ok(await this.repo.listar(ordenId)) : acceso;
  }
  async guardar(
    actor: UsuarioAutenticado,
    ordenId: string,
    lineaId: string,
    datos: AjusteVidaRepuesto,
  ): Promise<Result<void, ErrorVida>> {
    if (!['ADMIN', 'SUPERADMIN', 'MECANICO'].includes(actor.rol)) return Result.fail('PROHIBIDO');
    const acceso = await this.consultar.resumen(actor, ordenId);
    if (!acceso.ok) return acceso;
    if (['PAGADA', 'ENTREGADA', 'CANCELADA'].includes(acceso.value.estado))
      return Result.fail('ORDEN_CERRADA');
    const resultado = await this.repo.guardar(ordenId, lineaId, datos);
    return resultado === 'OK' ? Result.ok(undefined) : Result.fail(resultado);
  }
}
