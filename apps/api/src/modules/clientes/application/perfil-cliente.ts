import { Inject, Injectable } from '@nestjs/common';
import type { PerfilCliente as Perfil } from '@tallerlab/contracts';
import { RELOJ, type Reloj, Result } from '../../../shared/domain/index.js';
import type { AvisosVista, ClienteVista } from '../domain/cliente.js';
import { CIFRADOR, type Cifrador } from '../../../shared/domain/index.js';
import { CLIENTE_REPOSITORIO, type ClienteRepositorio } from '../domain/puertos.js';

export interface CambiosPerfil {
  readonly nombre?: string | undefined;
  readonly telefono?: string | undefined;
  readonly documento?: string | undefined;
}

/** Lee y actualiza el perfil del cliente; documento y teléfono viajan cifrados a la base. */
@Injectable()
export class PerfilCliente {
  constructor(
    @Inject(CLIENTE_REPOSITORIO) private readonly clientes: ClienteRepositorio,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async obtener(usuarioId: string): Promise<Result<Perfil, 'CLIENTE_NO_EXISTE'>> {
    const cliente = await this.clientes.buscarPorUsuario(usuarioId);
    return cliente ? Result.ok(this.aPerfil(cliente)) : Result.fail('CLIENTE_NO_EXISTE');
  }

  async actualizar(
    usuarioId: string,
    cambios: CambiosPerfil,
  ): Promise<Result<Perfil, 'CLIENTE_NO_EXISTE' | 'TELEFONO_YA_REGISTRADO'>> {
    const cliente = await this.clientes.buscarPorUsuario(usuarioId);
    if (!cliente) return Result.fail('CLIENTE_NO_EXISTE');
    if (cambios.telefono) {
      const dueno = await this.clientes.idConTelefono(
        this.cifrador.huellaTelefono(cambios.telefono),
      );
      if (dueno && dueno !== cliente.id) return Result.fail('TELEFONO_YA_REGISTRADO');
    }
    const actualizado = await this.clientes.actualizar(cliente.id, {
      ...(cambios.nombre ? { nombre: cambios.nombre } : {}),
      ...(cambios.telefono
        ? {
            telefonoCifrado: this.cifrador.cifrar(cambios.telefono),
            telefonoBusqueda: this.cifrador.huellaTelefono(cambios.telefono),
          }
        : {}),
      ...(cambios.documento ? { documentoCifrado: this.cifrador.cifrar(cambios.documento) } : {}),
    });
    return Result.ok(this.aPerfil(actualizado));
  }

  async cambiarAvisos(
    usuarioId: string,
    avisos: AvisosVista,
  ): Promise<Result<Perfil, 'CLIENTE_NO_EXISTE'>> {
    const cliente = await this.clientes.buscarPorUsuario(usuarioId);
    if (!cliente) return Result.fail('CLIENTE_NO_EXISTE');
    return Result.ok(this.aPerfil(await this.clientes.cambiarAvisos(cliente.id, avisos)));
  }

  async solicitarBorrado(usuarioId: string): Promise<Result<Perfil, 'CLIENTE_NO_EXISTE'>> {
    const cliente = await this.clientes.buscarPorUsuario(usuarioId);
    if (!cliente) return Result.fail('CLIENTE_NO_EXISTE');
    const actualizado = await this.clientes.solicitarBorrado(cliente.id, this.reloj.ahora());
    return Result.ok(this.aPerfil(actualizado));
  }

  aPerfil(cliente: ClienteVista): Perfil {
    return {
      id: cliente.id,
      email: cliente.email,
      nombre: cliente.nombre,
      telefono: cliente.telefonoCifrado && this.cifrador.descifrar(cliente.telefonoCifrado),
      documento: cliente.documentoCifrado && this.cifrador.descifrar(cliente.documentoCifrado),
      avisos: cliente.avisos,
      borradoSolicitadoEn: cliente.borradoSolicitadoEn && cliente.borradoSolicitadoEn.toISOString(),
    };
  }
}
