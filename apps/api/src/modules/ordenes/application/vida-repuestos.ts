import { Inject, Injectable } from '@nestjs/common';
import type {
  AjusteRegreso,
  AjusteVidaRepuesto,
  RegresoPendiente,
  RegresoServicio,
  VidaRepuestoOrden,
} from '@tallerlab/contracts';
import {
  RELOJ,
  type Reloj,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import {
  type ResultadoVida,
  VIDA_REPUESTOS,
  type VidaRepuestosRepositorio,
} from '../domain/vida-repuestos.js';
import { ConsultarOrden } from './consultar-orden.js';
type ErrorVida = 'NO_EXISTE' | 'PROHIBIDO' | 'ORDEN_CERRADA' | 'VERSION_DESACTUALIZADA';
@Injectable()
export class VidaRepuestos {
  constructor(
    @Inject(VIDA_REPUESTOS) private readonly repo: VidaRepuestosRepositorio,
    private readonly consultar: ConsultarOrden,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}
  async listar(
    actor: UsuarioAutenticado,
    ordenId: string,
  ): Promise<Result<readonly VidaRepuestoOrden[], ErrorVida>> {
    const acceso = await this.consultar.resumen(actor, ordenId);
    return acceso.ok ? Result.ok(await this.repo.listar(ordenId)) : acceso;
  }
  guardar(
    actor: UsuarioAutenticado,
    ordenId: string,
    lineaId: string,
    datos: AjusteVidaRepuesto,
  ): Promise<Result<void, ErrorVida>> {
    return this.enOrdenAbierta(actor, ordenId, () => this.repo.guardar(ordenId, lineaId, datos));
  }

  async listarRegresos(
    actor: UsuarioAutenticado,
    ordenId: string,
  ): Promise<Result<readonly RegresoServicio[], ErrorVida>> {
    const acceso = await this.consultar.resumen(actor, ordenId);
    return acceso.ok ? Result.ok(await this.repo.listarRegresos(ordenId)) : acceso;
  }

  guardarRegreso(
    actor: UsuarioAutenticado,
    ordenId: string,
    lineaId: string,
    datos: AjusteRegreso,
  ): Promise<Result<void, ErrorVida>> {
    return this.enOrdenAbierta(actor, ordenId, () =>
      this.repo.guardarRegreso(ordenId, lineaId, datos),
    );
  }

  regresosDeMoto(motoId: string): Promise<readonly RegresoPendiente[]> {
    return this.repo.regresosDeMoto(motoId);
  }

  /** El mecánico solo cierra los de un vehículo que tiene en una orden abierta. */
  async cerrarRegreso(
    actor: UsuarioAutenticado,
    motoId: string,
    lineaId: string,
  ): Promise<Result<void, 'NO_EXISTE' | 'PROHIBIDO'>> {
    if (actor.rol === 'MECANICO' && !(await this.repo.atiendeMoto(actor.id, motoId)))
      return Result.fail('PROHIBIDO');
    const cerrado = await this.repo.cerrarRegreso({
      motoId,
      lineaId,
      usuarioId: actor.id,
      en: this.reloj.ahora(),
    });
    return cerrado ? Result.ok(undefined) : Result.fail('NO_EXISTE');
  }

  private async enOrdenAbierta(
    actor: UsuarioAutenticado,
    ordenId: string,
    guardar: () => Promise<ResultadoVida>,
  ): Promise<Result<void, ErrorVida>> {
    if (!['ADMIN', 'SUPERADMIN', 'MECANICO'].includes(actor.rol)) return Result.fail('PROHIBIDO');
    const acceso = await this.consultar.resumen(actor, ordenId);
    if (!acceso.ok) return acceso;
    if (['PAGADA', 'ENTREGADA', 'CANCELADA'].includes(acceso.value.estado))
      return Result.fail('ORDEN_CERRADA');
    const resultado = await guardar();
    return resultado === 'OK' ? Result.ok(undefined) : Result.fail(resultado);
  }
}
