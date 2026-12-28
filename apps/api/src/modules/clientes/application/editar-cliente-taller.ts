import { Inject, Injectable } from '@nestjs/common';
import type { EditarClienteTaller as Cambios, PerfilCliente as Perfil } from '@tallerlab/contracts';
import {
  CIFRADOR,
  type Cifrador,
  REGISTRO_AUDITORIA,
  type RegistroAuditoria,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import { CLIENTE_REPOSITORIO, type ClienteRepositorio } from '../domain/puertos.js';
import { PerfilCliente } from './perfil-cliente.js';

export type ErrorEditarCliente =
  'CLIENTE_NO_EXISTE' | 'TELEFONO_YA_REGISTRADO' | 'EMAIL_YA_REGISTRADO' | 'CORREO_DE_LA_CUENTA';

/** Recepción corrige nombre, celular, correo o cédula mal digitados. */
@Injectable()
export class EditarClienteTaller {
  constructor(
    @Inject(CLIENTE_REPOSITORIO) private readonly clientes: ClienteRepositorio,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
    private readonly perfil: PerfilCliente,
  ) {}

  async ejecutar(
    actor: UsuarioAutenticado,
    clienteId: string,
    cambios: Cambios,
  ): Promise<Result<Perfil, ErrorEditarCliente>> {
    const actual = await this.clientes.buscarPorId(clienteId);
    if (!actual) return Result.fail('CLIENTE_NO_EXISTE');

    const huella = cambios.telefono && this.cifrador.huellaTelefono(cambios.telefono);
    if (huella && !(await this.esLibre(this.clientes.idConTelefono(huella), clienteId))) {
      return Result.fail('TELEFONO_YA_REGISTRADO');
    }
    const email = cambios.email?.trim().toLowerCase() ?? cambios.email;
    if (email !== undefined && email !== actual.email && !this.puedeCambiarCorreo(actor, actual)) {
      return Result.fail('CORREO_DE_LA_CUENTA');
    }
    if (email && !(await this.esLibre(this.clientes.idConEmail(email), clienteId))) {
      return Result.fail('EMAIL_YA_REGISTRADO');
    }

    const actualizado = await this.clientes.actualizar(clienteId, {
      ...(cambios.nombre ? { nombre: cambios.nombre } : {}),
      ...(cambios.telefono && huella
        ? { telefonoCifrado: this.cifrador.cifrar(cambios.telefono), telefonoBusqueda: huella }
        : {}),
      ...(email === undefined ? {} : { email }),
      ...(cambios.documento === undefined
        ? {}
        : { documentoCifrado: cambios.documento && this.cifrador.cifrar(cambios.documento) }),
    });
    // Solo qué campos cambiaron, no sus valores: la auditoría no guarda datos personales.
    // Un correo cambiado le da a otro la entrada a la cuenta: debe quedar quién lo hizo.
    await this.auditoria.registrar({
      usuarioId: actor.id,
      accion: 'CLIENTE_EDITADO',
      entidad: 'cliente',
      entidadId: clienteId,
      datos: {
        campos: Object.keys(cambios).filter((c) => cambios[c as keyof Cambios] !== undefined),
      },
    });
    return Result.ok(this.perfil.aPerfil(actualizado));
  }

  /**
   * El correo es de la cuenta, que el cliente comparte con otros talleres: lo cambia el dueño
   * o el SUPERADMIN. El taller solo lo pone si la cuenta aún no tiene uno.
   */
  private puedeCambiarCorreo(
    actor: UsuarioAutenticado,
    cliente: { email: string | null },
  ): boolean {
    return actor.rol === 'SUPERADMIN' || cliente.email === null;
  }

  /** El dato está libre si nadie lo tiene o lo tiene el mismo cliente. */
  private async esLibre(dueno: Promise<string | null>, clienteId: string): Promise<boolean> {
    const id = await dueno;
    return id === null || id === clienteId;
  }
}
