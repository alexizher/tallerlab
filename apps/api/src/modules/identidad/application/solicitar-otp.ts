import { Inject, Injectable } from '@nestjs/common';
import { Email } from '../domain/email.js';
import { CodigoOtp } from '../domain/codigo-otp.js';
import {
  DIRECCIONES_APP,
  type DireccionesApp,
  CODIGO_OTP_REPOSITORIO,
  type CodigoOtpRepositorio,
  ENVIADOR_CORREO,
  type EnviadorCorreo,
  NOMBRE_TALLER,
  type NombreTaller,
  RELOJ,
  type Reloj,
  SECRETOS,
  type Secretos,
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
} from '../domain/puertos.js';
import { RolEnTaller } from './rol-en-taller.js';

/**
 * Envía un código de acceso al correo de un cliente activo del taller. Responde igual
 * exista o no el correo, para no revelar quién está registrado.
 */
@Injectable()
export class SolicitarOtp {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(CODIGO_OTP_REPOSITORIO) private readonly codigos: CodigoOtpRepositorio,
    @Inject(ENVIADOR_CORREO) private readonly correo: EnviadorCorreo,
    @Inject(SECRETOS) private readonly secretos: Secretos,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(NOMBRE_TALLER) private readonly taller: NombreTaller,
    private readonly roles: RolEnTaller,
    @Inject(DIRECCIONES_APP) private readonly direcciones: DireccionesApp,
  ) {}

  async ejecutar(entrada: { email: string; tallerId: string }): Promise<void> {
    const email = Email.crear(entrada.email);
    if (!email.ok) return;
    const usuario = await this.usuarios.buscarPorEmail(email.value.valor);
    if (!usuario?.email || !usuario.activo) return;
    if ((await this.roles.rolEnTaller(usuario.id, entrada.tallerId)) !== 'CLIENTE') return;

    const codigo = this.secretos.nuevoCodigoOtp();
    const token = this.secretos.nuevoRefreshToken();
    await this.codigos.reemplazar({
      usuarioId: usuario.id,
      hash: this.secretos.firmarOtp(usuario.id, codigo),
      enlaceHash: this.secretos.hashRefreshToken(`${entrada.tallerId}:${token}`),
      expiraEn: CodigoOtp.expiracionDesde(this.reloj.ahora()),
    });
    const nombre = await this.taller.nombreTaller();
    const enlace = await this.direcciones.acceso(token);
    await this.correo.enviar({
      para: usuario.email,
      asunto: `Tu código de ${nombre}: ${codigo}`,
      texto: `Entrar: ${enlace}\n\nTu código para entrar a ${nombre} es ${codigo}. Vence en 10 minutos. El enlace y el código son de un solo uso; cualquiera de los dos inicia tu sesión. No compartas este correo.\n\nSi no lo pediste, ignora este correo.`,
    });
  }
}
