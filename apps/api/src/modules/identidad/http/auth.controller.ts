import {
  Body,
  ConflictException,
  Controller,
  HttpCode,
  Logger,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type DefinirClave as DefinirClaveDto,
  definirClave,
  type LoginPersonal,
  loginPersonal,
  type OlvideClave,
  olvideClave,
  type RegistroCliente,
  registroCliente,
  type Sesion,
  type SolicitarOtp as SolicitarOtpDto,
  solicitarOtp,
  type VerificarOtp as VerificarOtpDto,
  verificarOtp,
  verificarEnlace,
  type VerificarEnlace as VerificarEnlaceDto,
} from '@tallerlab/contracts';
import type { CookieOptions, Request, Response } from 'express';
import {
  PermitidoEnSoloLectura,
  Publico,
  TallerActual,
} from '../../../shared/infrastructure/auth/decoradores.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { ConTurnstile } from '../../../shared/infrastructure/http/turnstile.js';
import { CerrarSesion } from '../application/cerrar-sesion.js';
import { DefinirClave, EnviarEnlaceClave } from '../application/enlace-clave.js';
import type { TokensSesion } from '../application/emisor-sesion.js';
import { IniciarSesionPersonal } from '../application/iniciar-sesion-personal.js';
import { RegistrarCliente } from '../application/registrar-cliente.js';
import { RenovarSesion } from '../application/renovar-sesion.js';
import { SolicitarOtp } from '../application/solicitar-otp.js';
import { VerificarEnlace } from '../application/verificar-enlace.js';
import { VerificarOtp } from '../application/verificar-otp.js';
import { VIGENCIA_REFRESH_MS } from '../domain/refresh-token.js';
import { limiteAuthPorMinuto } from '../../../shared/infrastructure/http/limite-auth.js';

import { COOKIE_SESION } from '../../../shared/infrastructure/auth/cookie-sesion.js';
const LIMITE_ESTRICTO = { default: { limit: () => limiteAuthPorMinuto(), ttl: 60_000 } };

@Controller('auth')
@Publico()
@PermitidoEnSoloLectura()
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly registrar: RegistrarCliente,
    private readonly solicitar: SolicitarOtp,
    private readonly verificar: VerificarOtp,
    private readonly acceso: VerificarEnlace,
    private readonly loginPersonal: IniciarSesionPersonal,
    private readonly renovar: RenovarSesion,
    private readonly cerrar: CerrarSesion,
    private readonly clave: DefinirClave,
    private readonly enlaces: EnviarEnlaceClave,
  ) {}

  @Post('registro')
  @ConTurnstile('/auth/registro')
  @Throttle(LIMITE_ESTRICTO)
  async registro(
    @Body(new ZodValidationPipe(registroCliente)) dto: RegistroCliente,
    @Req() req: Request,
    @TallerActual() tallerId: string,
  ): Promise<{ usuarioId: string }> {
    const resultado = await this.registrar.ejecutar({ ...dto, tallerId, ...ip(req) });
    if (resultado.ok) return resultado.value;
    if (resultado.error === 'EMAIL_YA_REGISTRADO') {
      throw new ConflictException('Ese correo ya tiene una cuenta. Entra con tu código.');
    }
    throw new BadRequestException('Revisa el correo y acepta el tratamiento de datos.');
  }

  @Post('otp/solicitar')
  @ConTurnstile('/auth/otp/solicitar')
  @HttpCode(202)
  @Throttle(LIMITE_ESTRICTO)
  async solicitarCodigo(
    @Body(new ZodValidationPipe(solicitarOtp)) dto: SolicitarOtpDto,
    @TallerActual() tallerId: string,
  ): Promise<{ mensaje: string }> {
    await this.solicitar.ejecutar({ ...dto, tallerId });
    return { mensaje: 'Si el correo está registrado, te enviamos un código.' };
  }

  @Post('otp/verificar')
  @ConTurnstile('/auth/otp/verificar')
  @HttpCode(200)
  @Throttle(LIMITE_ESTRICTO)
  async verificarCodigo(
    @Body(new ZodValidationPipe(verificarOtp)) dto: VerificarOtpDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @TallerActual() tallerId: string,
  ): Promise<Sesion> {
    const resultado = await this.verificar.ejecutar({ ...dto, tallerId, ...ip(req) });
    if (!resultado.ok) {
      throw new UnauthorizedException(
        resultado.error === 'CODIGO_BLOQUEADO'
          ? 'Ese código ya no sirve. Pide uno nuevo.'
          : 'El código no es correcto o venció.',
      );
    }
    return this.abrirSesion(res, resultado.value);
  }

  @Post('enlace')
  @HttpCode(200)
  @Throttle(LIMITE_ESTRICTO)
  async verificarAcceso(
    @Body(new ZodValidationPipe(verificarEnlace)) dto: VerificarEnlaceDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @TallerActual() tallerId: string,
  ): Promise<Sesion> {
    const resultado = await this.acceso.ejecutar({ ...dto, tallerId, ...ip(req) });
    if (!resultado.ok)
      throw new UnauthorizedException(
        'Ese enlace venció o ya se usó. Pide otro correo para entrar.',
      );
    return this.abrirSesion(res, resultado.value);
  }

  @Post('login')
  @ConTurnstile('/auth/login')
  @HttpCode(200)
  @Throttle(LIMITE_ESTRICTO)
  async login(
    @Body(new ZodValidationPipe(loginPersonal)) dto: LoginPersonal,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @TallerActual() tallerId: string,
  ): Promise<Sesion> {
    const resultado = await this.loginPersonal.ejecutar({ ...dto, tallerId, ...ip(req) });
    if (!resultado.ok) throw new UnauthorizedException('Correo o contraseña incorrectos.');
    return this.abrirSesion(res, resultado.value);
  }

  /** El personal pone su contraseña con el enlace que le llegó al correo. */
  @Post('clave')
  @HttpCode(204)
  @Throttle(LIMITE_ESTRICTO)
  async definirClave(
    @Body(new ZodValidationPipe(definirClave)) dto: DefinirClaveDto,
    @Req() req: Request,
    @TallerActual() tallerId: string,
  ): Promise<void> {
    const resultado = await this.clave.ejecutar({ ...dto, tallerId, ...ip(req) });
    if (resultado.ok) return;
    const mensajes = {
      ENLACE_INVALIDO: 'Ese enlace no sirve. Pide uno nuevo con "¿Olvidaste tu contraseña?".',
      ENLACE_USADO: 'Ese enlace ya se usó. Si no recuerdas la contraseña, pide uno nuevo.',
      ENLACE_VENCIDO: 'Ese enlace venció. Pide uno nuevo con "¿Olvidaste tu contraseña?".',
    } as const;
    throw new BadRequestException(mensajes[resultado.error]);
  }

  @Post('olvide-clave')
  @ConTurnstile('/auth/olvide-clave')
  @HttpCode(202)
  @Throttle(LIMITE_ESTRICTO)
  olvideClave(
    @Body(new ZodValidationPipe(olvideClave)) dto: OlvideClave,
    @TallerActual() tallerId: string,
  ): void {
    // Sin esperar el envío: si la respuesta tardara más con un correo del taller, se sabría cuáles existen.
    this.enlaces.porCorreo(dto.email, tallerId).catch((error: unknown) => {
      this.logger.error('No se pudo enviar el enlace de contraseña', error);
    });
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @TallerActual() tallerId: string,
  ): Promise<Sesion> {
    const token = cookieSesion(req);
    const resultado = token ? await this.renovar.ejecutar(token, tallerId) : null;
    if (!resultado?.ok) {
      res.clearCookie(COOKIE_SESION, this.opcionesCookie());
      throw new UnauthorizedException('Tu sesión terminó. Vuelve a entrar.');
    }
    return this.abrirSesion(res, resultado.value);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = cookieSesion(req);
    if (token) await this.cerrar.ejecutar(token);
    res.clearCookie(COOKIE_SESION, this.opcionesCookie());
  }

  private abrirSesion(res: Response, tokens: TokensSesion): Sesion {
    res.cookie(COOKIE_SESION, tokens.refreshToken, {
      ...this.opcionesCookie(),
      maxAge: VIGENCIA_REFRESH_MS,
    });
    const { id, rol } = tokens.usuario;
    return { accessToken: tokens.accessToken, usuario: { id, rol } };
  }

  /** Sin `domain`: la cookie queda ligada al subdominio del taller. */
  private opcionesCookie(): CookieOptions {
    return { httpOnly: true, secure: this.env.COOKIE_SECURE, sameSite: 'strict', path: '/' };
  }
}

function ip(req: Request): { ip?: string } {
  return req.ip ? { ip: req.ip } : {};
}

function cookieSesion(req: Request): string | undefined {
  const valor: unknown = req.cookies?.[COOKIE_SESION];
  return typeof valor === 'string' && valor.length > 0 ? valor : undefined;
}
