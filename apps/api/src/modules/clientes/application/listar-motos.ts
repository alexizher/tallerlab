import { Inject, Injectable } from '@nestjs/common';
import { Result } from '../../../shared/domain/index.js';
import type { MotoVista } from '../domain/moto.js';
import {
  CLIENTE_REPOSITORIO,
  type ClienteRepositorio,
  MOTO_REPOSITORIO,
  type MotoRepositorio,
} from '../domain/puertos.js';

@Injectable()
export class ListarMotos {
  constructor(
    @Inject(MOTO_REPOSITORIO) private readonly motos: MotoRepositorio,
    @Inject(CLIENTE_REPOSITORIO) private readonly clientes: ClienteRepositorio,
  ) {}

  /** Motos del cliente que inició sesión. */
  async delUsuario(usuarioId: string): Promise<readonly MotoVista[]> {
    const cliente = await this.clientes.buscarPorUsuario(usuarioId);
    return cliente ? this.motos.listarPorCliente(cliente.id) : [];
  }

  /** Motos de un cliente, para el personal del taller. */
  async delCliente(clienteId: string): Promise<Result<readonly MotoVista[], 'CLIENTE_NO_EXISTE'>> {
    if (!(await this.clientes.buscarPorId(clienteId))) return Result.fail('CLIENTE_NO_EXISTE');
    return Result.ok(await this.motos.listarPorCliente(clienteId));
  }
}
