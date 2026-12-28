import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { esPersonal, Result } from '../../../shared/domain/index.js';
import { Email } from '../domain/email.js';
import {
  HASHER_CONTRASENA,
  type HasherContrasena,
  REGISTRO_AUDITORIA,
  type RegistroAuditoria,
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
} from '../domain/puertos.js';
import { EmisorSesion, type TokensSesion } from './emisor-sesion.js';
import { RolEnTaller } from './rol-en-taller.js';

@Injectable()
export class IniciarSesionPersonal {
  /** Hash de una clave aleatoria: iguala el tiempo de respuesta cuando el correo no existe. */
  private senuelo: Promise<string> | undefined;

  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(HASHER_CONTRASENA) private readonly hasher: HasherContrasena,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
    private readonly sesiones: EmisorSesion,
    private readonly roles: RolEnTaller,
  ) {}

  async ejecutar(entrada: {
    email: string;
    password: string;
    tallerId: string;
    ip?: string;
  }): Promise<Result<TokensSesion, 'CREDENCIALES_INVALIDAS'>> {
    const email = Email.crear(entrada.email);
    const usuario = email.ok ? await this.usuarios.buscarPorEmail(email.value.valor) : null;
    this.senuelo ??= this.hasher.hash(randomUUID());
    const hash = usuario?.hashPassword ?? (await this.senuelo);
    const claveCorrecta = await this.hasher.verificar(hash, entrada.password);
    const ip = entrada.ip ? { ip: entrada.ip } : {};
    const rol = usuario ? await this.roles.rolEnTaller(usuario.id, entrada.tallerId) : null;

    if (
      !usuario ||
      !usuario.hashPassword ||
      !usuario.activo ||
      !rol ||
      !esPersonal({ rol }) ||
      !claveCorrecta
    ) {
      await this.auditoria.registrar({
        usuarioId: usuario?.id ?? null,
        accion: 'LOGIN_FALLIDO',
        entidad: 'usuario',
        ...(usuario ? { entidadId: usuario.id } : {}),
        datos: { metodo: 'contrasena' },
        ...ip,
      });
      return Result.fail('CREDENCIALES_INVALIDAS');
    }

    await this.auditoria.registrar({
      usuarioId: usuario.id,
      accion: 'LOGIN',
      entidad: 'usuario',
      entidadId: usuario.id,
      datos: { metodo: 'contrasena', rol },
      ...ip,
    });
    return Result.ok(
      await this.sesiones.emitir({ id: usuario.id, rol, tallerId: entrada.tallerId }),
    );
  }
}
