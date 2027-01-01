import { Inject, Injectable } from '@nestjs/common';
import { Result } from '../../../shared/domain/index.js';
import { Email } from '../domain/email.js';
import { evaluarEnlace, expiracionEnlaceDesde } from '../domain/enlace-clave.js';
import {
  DIRECCIONES_APP,
  type DireccionesApp,
  ENLACE_CLAVE_REPOSITORIO,
  type EnlaceClaveRepositorio,
  ENVIADOR_CORREO,
  type EnviadorCorreo,
  NOMBRE_TALLER,
  type NombreTaller,
  HASHER_CONTRASENA,
  type HasherContrasena,
  REFRESH_TOKEN_REPOSITORIO,
  type RefreshTokenRepositorio,
  type UsuarioIdentidad,
  REGISTRO_AUDITORIA,
  type RegistroAuditoria,
  RELOJ,
  type Reloj,
  SECRETOS,
  type Secretos,
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
} from '../domain/puertos.js';

/** Manda al correo de alguien del personal el enlace para poner (o cambiar) su contraseña. */
@Injectable()
export class EnviarEnlaceClave {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(ENLACE_CLAVE_REPOSITORIO) private readonly enlaces: EnlaceClaveRepositorio,
    @Inject(ENVIADOR_CORREO) private readonly correo: EnviadorCorreo,
    @Inject(SECRETOS) private readonly secretos: Secretos,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(DIRECCIONES_APP) private readonly direcciones: DireccionesApp,
    @Inject(NOMBRE_TALLER) private readonly taller: NombreTaller,
  ) {}

  /**
   * El administrador solo puede emitir enlaces para el personal de su taller.
   * La cuenta de soporte puede solicitar su propio enlace desde el formulario de recuperación.
   */
  async ejecutar(
    usuarioId: string,
    tallerId: string,
    permitirSoporte = false,
  ): Promise<Result<void, 'NO_EXISTE' | 'INACTIVO'>> {
    const usuario = await this.usuarios.buscarPorId(usuarioId);
    if (!usuario?.email) return Result.fail('NO_EXISTE');
    const vinculo = await this.usuarios.vinculoEnTaller(usuario.id, tallerId);
    if (!vinculo || (vinculo.superadmin ? !permitirSoporte : !vinculo.rolMembresia))
      return Result.fail('NO_EXISTE');
    if (!usuario.activo || (!vinculo.superadmin && !vinculo.membresiaActiva))
      return Result.fail('INACTIVO');

    const token = this.secretos.nuevoRefreshToken();
    const enlace = await this.direcciones.definirClave(token);
    await this.enviar(usuario, token, enlace, await this.taller.nombreTaller());
    return Result.ok(undefined);
  }

  /** El enlace de quien administra la plataforma: abre en el dominio raíz, sin taller. */
  async paraPanel(usuarioId: string): Promise<Result<void, 'NO_EXISTE' | 'INACTIVO'>> {
    const usuario = await this.usuarios.buscarPorId(usuarioId);
    if (!usuario?.superadmin) return Result.fail('NO_EXISTE');
    if (!usuario.activo) return Result.fail('INACTIVO');
    const token = this.secretos.nuevoRefreshToken();
    const enlace = this.direcciones.definirClavePanel(token);
    await this.enviar(usuario, token, enlace, 'el panel de TallerLab');
    return Result.ok(undefined);
  }

  private async enviar(
    usuario: UsuarioIdentidad,
    token: string,
    enlace: string,
    destino: string,
  ): Promise<void> {
    if (!usuario.email) return;
    await this.enlaces.reemplazar({
      usuarioId: usuario.id,
      hash: this.secretos.hashRefreshToken(token),
      expiraEn: expiracionEnlaceDesde(this.reloj.ahora()),
    });
    const saludo = usuario.nombre ? `Hola, ${usuario.nombre}.` : 'Hola.';
    await this.correo.enviar({
      para: usuario.email,
      asunto: `Pon tu contraseña de ${destino}`,
      texto: `${saludo}\n\nEntra a este enlace para poner tu contraseña de ${destino}:\n\n${enlace}\n\nEl enlace sirve una sola vez y vence en 3 días. Si no lo esperabas, ignora este correo.`,
    });
  }

  /** "Olvidé mi contraseña": no dice si el correo existe, para no revelar quién es del taller. */
  async porCorreo(correo: string, tallerId: string): Promise<void> {
    const email = Email.crear(correo);
    if (!email.ok) return;
    const usuario = await this.usuarios.buscarPorEmail(email.value.valor);
    if (usuario) await this.ejecutar(usuario.id, tallerId, true);
  }
}

export type ErrorDefinirClave = 'ENLACE_INVALIDO' | 'ENLACE_USADO' | 'ENLACE_VENCIDO';

@Injectable()
export class DefinirClave {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(ENLACE_CLAVE_REPOSITORIO) private readonly enlaces: EnlaceClaveRepositorio,
    @Inject(HASHER_CONTRASENA) private readonly hasher: HasherContrasena,
    @Inject(SECRETOS) private readonly secretos: Secretos,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
    @Inject(REFRESH_TOKEN_REPOSITORIO) private readonly sesiones: RefreshTokenRepositorio,
  ) {}

  async ejecutar(entrada: {
    token: string;
    password: string;
    /** Null desde el panel de plataforma: solo vale para sus cuentas. */
    tallerId: string | null;
    ip?: string;
  }): Promise<Result<void, ErrorDefinirClave>> {
    const enlace = await this.enlaces.buscarPorHash(this.secretos.hashRefreshToken(entrada.token));
    if (!enlace) return Result.fail('ENLACE_INVALIDO');
    const ahora = this.reloj.ahora();
    const estado = evaluarEnlace(enlace, ahora);
    if (estado === 'USADO') return Result.fail('ENLACE_USADO');
    if (estado === 'VENCIDO') return Result.fail('ENLACE_VENCIDO');

    const usuario = await this.usuarios.buscarPorId(enlace.usuarioId);
    if (!usuario?.activo) return Result.fail('ENLACE_INVALIDO');
    if (!usuario.superadmin && !(await this.esPersonal(usuario.id, entrada.tallerId)))
      return Result.fail('ENLACE_INVALIDO');
    // Dos envíos a la vez con el mismo enlace: solo uno gana.
    if (!(await this.enlaces.marcarUsado(enlace.id, ahora))) return Result.fail('ENLACE_USADO');

    await this.usuarios.definirClave(usuario.id, await this.hasher.hash(entrada.password));
    // Con contraseña nueva, las sesiones abiertas con la anterior se cierran.
    await this.sesiones.revocarDelUsuario(usuario.id, ahora);
    await this.auditoria.registrar({
      usuarioId: usuario.id,
      accion: 'CLAVE_DEFINIDA',
      entidad: 'usuario',
      entidadId: usuario.id,
      ...(entrada.ip ? { ip: entrada.ip } : {}),
    });
    return Result.ok(undefined);
  }

  private async esPersonal(usuarioId: string, tallerId: string | null): Promise<boolean> {
    if (!tallerId) return false;
    return Boolean((await this.usuarios.vinculoEnTaller(usuarioId, tallerId))?.membresiaActiva);
  }
}
