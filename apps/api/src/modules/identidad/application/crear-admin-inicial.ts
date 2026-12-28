import { Inject, Injectable } from '@nestjs/common';
import { Email } from '../domain/email.js';
import {
  HASHER_CONTRASENA,
  type HasherContrasena,
  REGISTRO_AUDITORIA,
  type RegistroAuditoria,
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
} from '../domain/puertos.js';

export type ResultadoAdminInicial = 'CREADO' | 'CORREO_ACTUALIZADO' | 'MARCADO' | 'YA_EXISTE';

/**
 * La cuenta de ADMIN_EMAIL es el superadmin de soporte, sin membresía en ningún taller.
 * Si ADMIN_EMAIL cambia, se le pone el correo nuevo y conserva su contraseña; si el correo ya
 * es de una cuenta, esa cuenta pasa a ser el superadmin.
 */
@Injectable()
export class CrearAdminInicial {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(HASHER_CONTRASENA) private readonly hasher: HasherContrasena,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
  ) {}

  async ejecutar(entrada: { email: string; password: string }): Promise<ResultadoAdminInicial> {
    const email = Email.crear(entrada.email);
    if (!email.ok) throw new Error('ADMIN_EMAIL no es un correo válido');
    const existente = await this.usuarios.buscarPorEmail(email.value.valor);
    if (existente?.superadmin) return 'YA_EXISTE';
    if (existente) {
      await this.usuarios.marcarSuperadmin(existente.id);
      await this.auditoria.registrar({
        usuarioId: null,
        accion: 'SUPERADMIN_MARCADO',
        entidad: 'usuario',
        entidadId: existente.id,
      });
      return 'MARCADO';
    }

    const oculto = await this.usuarios.buscarSuperadmin();
    if (oculto) {
      await this.usuarios.cambiarEmail(oculto.id, email.value.valor);
      await this.auditoria.registrar({
        usuarioId: null,
        accion: 'ADMIN_INICIAL_CORREO',
        entidad: 'usuario',
        entidadId: oculto.id,
      });
      return 'CORREO_ACTUALIZADO';
    }
    const usuarioId = await this.usuarios.crearSuperadmin({
      email: email.value.valor,
      hashPassword: await this.hasher.hash(entrada.password),
    });
    await this.auditoria.registrar({
      usuarioId: null,
      accion: 'ADMIN_INICIAL_CREADO',
      entidad: 'usuario',
      entidadId: usuarioId,
    });
    return 'CREADO';
  }
}
