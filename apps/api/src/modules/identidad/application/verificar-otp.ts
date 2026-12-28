import { Inject, Injectable } from '@nestjs/common';
import { Result } from '../../../shared/domain/index.js';
import type { ErrorOtp } from '../domain/codigo-otp.js';
import { Email } from '../domain/email.js';
import {
  CODIGO_OTP_REPOSITORIO,
  type CodigoOtpRepositorio,
  REGISTRO_AUDITORIA,
  type RegistroAuditoria,
  RELOJ,
  type Reloj,
  SECRETOS,
  type Secretos,
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
} from '../domain/puertos.js';
import { EmisorSesion, type TokensSesion } from './emisor-sesion.js';
import { RolEnTaller } from './rol-en-taller.js';

@Injectable()
export class VerificarOtp {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(CODIGO_OTP_REPOSITORIO) private readonly codigos: CodigoOtpRepositorio,
    @Inject(SECRETOS) private readonly secretos: Secretos,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
    @Inject(RELOJ) private readonly reloj: Reloj,
    private readonly sesiones: EmisorSesion,
    private readonly roles: RolEnTaller,
  ) {}

  async ejecutar(entrada: {
    email: string;
    codigo: string;
    tallerId: string;
    ip?: string;
  }): Promise<Result<TokensSesion, ErrorOtp>> {
    const email = Email.crear(entrada.email);
    const usuario = email.ok ? await this.usuarios.buscarPorEmail(email.value.valor) : null;
    const rol = usuario?.activo ? await this.roles.rolEnTaller(usuario.id, entrada.tallerId) : null;
    if (!usuario || rol !== 'CLIENTE') {
      return Result.fail('CODIGO_INVALIDO');
    }
    const vigente = await this.codigos.ultimoVigente(usuario.id);
    if (!vigente) return Result.fail('CODIGO_INVALIDO');

    const intento = vigente.intentar(
      this.secretos.firmarOtp(usuario.id, entrada.codigo),
      this.reloj.ahora(),
    );
    // Intentos simultáneos con el mismo código: solo uno cuenta, los demás fallan.
    const guardado = await this.codigos.guardar(intento.codigo, vigente.datos.intentos);
    const ip = entrada.ip ? { ip: entrada.ip } : {};
    if (!guardado) return Result.fail('CODIGO_INVALIDO');
    if (!intento.resultado.ok) {
      await this.auditoria.registrar({
        usuarioId: usuario.id,
        accion: 'LOGIN_FALLIDO',
        entidad: 'usuario',
        entidadId: usuario.id,
        datos: { metodo: 'otp', motivo: intento.resultado.error },
        ...ip,
      });
      return intento.resultado;
    }

    await this.auditoria.registrar({
      usuarioId: usuario.id,
      accion: 'LOGIN',
      entidad: 'usuario',
      entidadId: usuario.id,
      datos: { metodo: 'otp' },
      ...ip,
    });
    return Result.ok(
      await this.sesiones.emitir({ id: usuario.id, rol: 'CLIENTE', tallerId: entrada.tallerId }),
    );
  }
}
