import { Inject, Injectable } from '@nestjs/common';
import {
  REGISTRO_AUDITORIA,
  type RegistroAuditoria,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import type { MotoVista } from '../domain/moto.js';
import {
  CLIENTE_REPOSITORIO,
  type ClienteRepositorio,
  MOTO_REPOSITORIO,
  type MotoRepositorio,
} from '../domain/puertos.js';

export type ErrorCambioDueno = 'NO_EXISTE' | 'CLIENTE_NO_EXISTE' | 'MISMO_DUENO';

@Injectable()
export class CambiarDuenoMoto {
  constructor(
    @Inject(MOTO_REPOSITORIO) private readonly motos: MotoRepositorio,
    @Inject(CLIENTE_REPOSITORIO) private readonly clientes: ClienteRepositorio,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
  ) {}

  /** Las órdenes y reservas siguen a la moto: el dueño nuevo ve su historial. */
  async ejecutar(
    actor: UsuarioAutenticado,
    motoId: string,
    clienteId: string,
  ): Promise<Result<MotoVista, ErrorCambioDueno>> {
    const moto = await this.motos.buscarPorId(motoId);
    if (!moto) return Result.fail('NO_EXISTE');
    if (moto.clienteId === clienteId) return Result.fail('MISMO_DUENO');
    if (!(await this.clientes.buscarPorId(clienteId))) return Result.fail('CLIENTE_NO_EXISTE');
    const cambiada = await this.motos.cambiarDueno(motoId, clienteId);
    await this.auditoria.registrar({
      usuarioId: actor.id,
      accion: 'MOTO_CAMBIO_DUENO',
      entidad: 'moto',
      entidadId: motoId,
      datos: { clienteAnterior: moto.clienteId, clienteNuevo: clienteId },
    });
    return Result.ok(cambiada);
  }
}
