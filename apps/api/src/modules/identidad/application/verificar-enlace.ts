import { Inject, Injectable } from '@nestjs/common';
import { Result } from '../../../shared/domain/index.js';
import {
  CODIGO_OTP_REPOSITORIO,
  type CodigoOtpRepositorio,
  SECRETOS,
  type Secretos,
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
  RELOJ,
  type Reloj,
  REGISTRO_AUDITORIA,
  type RegistroAuditoria,
} from '../domain/puertos.js';
import { EmisorSesion, type TokensSesion } from './emisor-sesion.js';
import { RolEnTaller } from './rol-en-taller.js';

@Injectable()
export class VerificarEnlace {
  constructor(
    @Inject(CODIGO_OTP_REPOSITORIO) private readonly codigos: CodigoOtpRepositorio,
    @Inject(SECRETOS) private readonly secretos: Secretos,
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
    private readonly sesiones: EmisorSesion,
    private readonly roles: RolEnTaller,
  ) {}

  async ejecutar(entrada: {
    token: string;
    tallerId: string;
    ip?: string;
  }): Promise<Result<TokensSesion, 'ENLACE_INVALIDO'>> {
    const vigente = await this.codigos.porEnlaceHash(
      this.secretos.hashRefreshToken(`${entrada.tallerId}:${entrada.token}`),
    );
    if (!vigente) return Result.fail('ENLACE_INVALIDO');
    const usuario = await this.usuarios.buscarPorId(vigente.datos.usuarioId);
    if (
      !usuario?.activo ||
      (await this.roles.rolEnTaller(usuario.id, entrada.tallerId)) !== 'CLIENTE'
    )
      return Result.fail('ENLACE_INVALIDO');
    const intento = vigente.intentar(vigente.datos.hash, this.reloj.ahora());
    if (
      !intento.resultado.ok ||
      !(await this.codigos.guardar(intento.codigo, vigente.datos.intentos))
    )
      return Result.fail('ENLACE_INVALIDO');
    await this.auditoria.registrar({
      usuarioId: usuario.id,
      accion: 'LOGIN',
      entidad: 'usuario',
      entidadId: usuario.id,
      datos: { metodo: 'enlace' },
      ...(entrada.ip ? { ip: entrada.ip } : {}),
    });
    return Result.ok(
      await this.sesiones.emitir({ id: usuario.id, rol: 'CLIENTE', tallerId: entrada.tallerId }),
    );
  }
}
