import { Inject, Injectable } from '@nestjs/common';
import type { PerfilCliente as Perfil } from '@tallerlab/contracts';
import {
  REGISTRO_AUDITORIA,
  type RegistroAuditoria,
  RELOJ,
  type Reloj,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import { CIFRADOR, type Cifrador } from '../../../shared/domain/index.js';
import { CLIENTE_REPOSITORIO, type ClienteRepositorio } from '../domain/puertos.js';
import { PerfilCliente } from './perfil-cliente.js';

export interface ClienteMostradorEntrada {
  readonly email?: string | undefined;
  readonly nombre: string;
  readonly telefono: string;
  readonly documento?: string | undefined;
  readonly aceptaTratamientoDatos: boolean;
}

/** Recepción registra en el mostrador a un cliente que no tiene cuenta. */
@Injectable()
export class CrearClienteMostrador {
  constructor(
    @Inject(CLIENTE_REPOSITORIO) private readonly clientes: ClienteRepositorio,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
    private readonly perfil: PerfilCliente,
  ) {}

  async ejecutar(
    actor: UsuarioAutenticado,
    entrada: ClienteMostradorEntrada,
  ): Promise<
    Result<Perfil, 'DEBE_ACEPTAR_TRATAMIENTO' | 'EMAIL_YA_REGISTRADO' | 'TELEFONO_YA_REGISTRADO'>
  > {
    if (!entrada.aceptaTratamientoDatos) return Result.fail('DEBE_ACEPTAR_TRATAMIENTO');
    const email = entrada.email?.trim().toLowerCase() || null;
    if (email && (await this.clientes.existeEmail(email))) {
      return Result.fail('EMAIL_YA_REGISTRADO');
    }
    const huella = this.cifrador.huellaTelefono(entrada.telefono);
    if (await this.clientes.existeTelefono(huella)) return Result.fail('TELEFONO_YA_REGISTRADO');

    const cliente = await this.clientes.crearConUsuario({
      email,
      nombre: entrada.nombre.trim(),
      telefonoCifrado: this.cifrador.cifrar(entrada.telefono),
      telefonoBusqueda: huella,
      documentoCifrado: entrada.documento ? this.cifrador.cifrar(entrada.documento) : null,
      aceptaTratamientoEn: this.reloj.ahora(),
    });
    // Queda quién del taller registró al cliente y le tomó la autorización de datos.
    await this.auditoria.registrar({
      usuarioId: actor.id,
      accion: 'CLIENTE_CREADO_MOSTRADOR',
      entidad: 'cliente',
      entidadId: cliente.id,
      datos: { aceptaTratamientoDatos: true, origen: 'MOSTRADOR' },
    });
    return Result.ok(this.perfil.aPerfil(cliente));
  }
}
