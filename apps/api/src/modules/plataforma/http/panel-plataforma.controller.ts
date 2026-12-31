import {
  Body,
  Controller,
  ConflictException,
  Get,
  Header,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  accionPanelTaller,
  type AccionPanelTaller,
  consultaTalleresPlataforma,
  loginPersonal,
  type ConsultaTalleresPlataforma,
  type LoginPersonal,
  type ReenviarInvitacion,
  reenviarInvitacion,
} from '@tallerlab/contracts';
import type { Request, Response } from 'express';
import { RELOJ, type Reloj } from '../../../shared/domain/reloj.js';
import { Publico } from '../../../shared/infrastructure/auth/decoradores.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { limiteAuthPorMinuto } from '../../../shared/infrastructure/http/limite-auth.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { ConTurnstile } from '../../../shared/infrastructure/http/turnstile.js';
import { EnviarEnlaceClave, errorEnviarEnlace } from '../../identidad/index.js';
import { EntrarPanelPlataforma } from '../application/entrar-panel-plataforma.js';
import { RenovarPanelPlataforma } from '../application/renovar-panel-plataforma.js';
import {
  TALLERES_PANEL_PLATAFORMA,
  type TalleresPanelPlataforma,
} from '../domain/panel-plataforma.js';
import { leerCookiePanel, ponerCookiePanel, quitarCookiePanel } from './cookie-panel.js';
import { AdministradorPlataforma, PanelPlataformaGuard } from './panel-plataforma.guard.js';
import { SoporteTaller } from './soporte-taller.js';

@Controller('plataforma/admin/sesion')
@Publico()
export class SesionPanelPlataformaController {
  constructor(
    private readonly entrar: EntrarPanelPlataforma,
    private readonly renovacion: RenovarPanelPlataforma,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Post()
  @ConTurnstile('/plataforma/admin/sesion')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: () => limiteAuthPorMinuto(), ttl: 60_000 } })
  async iniciar(
    @Body(new ZodValidationPipe(loginPersonal)) datos: LoginPersonal,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const resultado = await this.entrar.ejecutar(datos, req.ip);
    if (!resultado.ok) throw new UnauthorizedException('Correo o contraseña incorrectos.');
    ponerCookiePanel(res, resultado.value.recuerdo, this.env.COOKIE_SECURE);
    return resultado.value.sesion;
  }

  @Post('renovar')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async renovar(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const recuerdo = leerCookiePanel(req);
    const sesion = recuerdo && (await this.renovacion.ejecutar(recuerdo));
    if (!sesion) {
      quitarCookiePanel(res, this.env.COOKIE_SECURE);
      throw new UnauthorizedException('Inicia sesión en el panel de plataforma.');
    }
    return sesion;
  }

  @Post('salir')
  @HttpCode(204)
  async salir(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const recuerdo = leerCookiePanel(req);
    if (recuerdo) await this.renovacion.cerrar(recuerdo);
    quitarCookiePanel(res, this.env.COOKIE_SECURE);
  }
}

@Controller('plataforma/admin/talleres')
@Publico()
@UseGuards(PanelPlataformaGuard)
export class PanelPlataformaController {
  constructor(
    @Inject(TALLERES_PANEL_PLATAFORMA) private readonly talleres: TalleresPanelPlataforma,
    @Inject(RELOJ) private readonly reloj: Reloj,
    private readonly enlaces: EnviarEnlaceClave,
    private readonly soporte: SoporteTaller,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  listar(
    @Query(new ZodValidationPipe(consultaTalleresPlataforma)) consulta: ConsultaTalleresPlataforma,
  ) {
    return this.talleres.listar(consulta, this.reloj.ahora());
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  async ficha(@Param('id', ParseUUIDPipe) id: string) {
    const ficha = await this.talleres.ficha(id, this.reloj.ahora());
    if (!ficha) throw new NotFoundException('El taller no existe.');
    return ficha;
  }
  @Post(':id/acciones')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async aplicar(
    @Param('id', ParseUUIDPipe) id: string,
    @AdministradorPlataforma() usuarioId: string,
    @Body(new ZodValidationPipe(accionPanelTaller)) accion: AccionPanelTaller,
  ) {
    const resultado = await this.talleres.aplicar(id, usuarioId, accion, this.reloj.ahora());
    if (!resultado.ok) {
      switch (resultado.error) {
        case 'NO_EXISTE':
          throw new NotFoundException('El taller no existe.');
        case 'SUSPENDIDO':
          throw new ConflictException('El taller está suspendido.');
        case 'SIN_PERIODO':
          throw new ConflictException(
            'El taller no tiene un periodo pagado. Asigna el plan desde ahora.',
          );
        case 'PRUEBA_NO_APLICA':
          throw new ConflictException('La acción no corresponde a la vigencia de la prueba.');
        case 'FECHA_VENCIDA':
          throw new ConflictException('El fin de la gratuidad debe estar en el futuro.');
        case 'GRATUIDAD_NO_APLICA':
          throw new ConflictException('Este taller no tiene una gratuidad vigente.');
      }
    }
    return this.ficha(id);
  }

  /** Manda otra vez el enlace para poner la contraseña a alguien del personal del taller. */
  @Post(':id/invitaciones')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async invitar(
    @Param('id', ParseUUIDPipe) id: string,
    @AdministradorPlataforma() operador: string,
    @Body(new ZodValidationPipe(reenviarInvitacion)) { usuarioId, motivo }: ReenviarInvitacion,
  ) {
    await this.soporte.en(id, async () => {
      const envio = await this.enlaces.ejecutar(usuarioId, id);
      if (!envio.ok) throw errorEnviarEnlace(envio.error);
      await this.soporte.registrar(id, operador, 'REENVIAR_INVITACION', {
        motivo,
        destinatario: usuarioId,
      });
    });
    return this.ficha(id);
  }
}
