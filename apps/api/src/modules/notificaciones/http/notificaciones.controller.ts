import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
  Header,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  Inject,
  Post,
  Query,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { z } from 'zod';
import {
  type ResumenPendientes,
  leerAvisosPendientes,
  type CanalesAviso,
  suscripcionPush,
  type SuscripcionPushDto,
} from '@tallerlab/contracts';
import type { Request } from 'express';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import {
  PermitidoEnSoloLectura,
  Roles,
  TallerActual,
  Publico,
  UsuarioActual,
} from '../../../shared/infrastructure/auth/decoradores.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { COOKIE_SESION } from '../../../shared/infrastructure/auth/cookie-sesion.js';
import { SESION_CLIENTE, type SesionCliente } from '../../../shared/domain/sesion-cliente.js';
import { ConsultarPendientes } from '../application/consultar-pendientes.js';
import { RegistrarMensajeWhatsApp } from '../application/registrar-mensaje-whatsapp.js';
import { SUSCRIPCIONES_PUSH, type SuscripcionesPush } from '../domain/puertos.js';

interface CuerpoWebhook {
  entry?: { changes?: { value?: { messages?: { from?: string }[] } }[] }[];
}

@Controller('notificaciones')
export class NotificacionesController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(SUSCRIPCIONES_PUSH) private readonly suscripciones: SuscripcionesPush,
    private readonly registrarMensaje: RegistrarMensajeWhatsApp,
    private readonly pendientes: ConsultarPendientes,
    @Inject(SESION_CLIENTE) private readonly validarCookie: SesionCliente,
  ) {}

  @Get('pendientes')
  @Roles('CLIENTE')
  @Header('Cache-Control', 'private, no-store')
  async consultarPendientes(
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<ResumenPendientes> {
    return this.pendientesDe(usuario.id);
  }

  @Get('pendientes/app')
  @Publico()
  @Header('Cache-Control', 'private, no-store')
  async pendientesApp(
    @Req() req: Request,
    @TallerActual() tallerId: string,
  ): Promise<ResumenPendientes> {
    const cookie: unknown = req.cookies?.[COOKIE_SESION];
    const sesion =
      typeof cookie === 'string' ? await this.validarCookie.ejecutar(cookie, tallerId) : null;
    if (!sesion?.ok) throw new UnauthorizedException('La sesión no está vigente.');
    return this.pendientesDe(sesion.value);
  }

  @Post('pendientes/leidos')
  @Roles('CLIENTE')
  @PermitidoEnSoloLectura()
  @HttpCode(204)
  async leerPendientes(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Body(new ZodValidationPipe(leerAvisosPendientes)) dto: z.infer<typeof leerAvisosPendientes>,
  ): Promise<void> {
    const resultado = await this.pendientes.leer(usuario.id, new Date(dto.hasta));
    if (!resultado.ok) throw new BadRequestException('La fecha de lectura no es válida.');
  }

  private async pendientesDe(usuarioId: string): Promise<ResumenPendientes> {
    const resultado = await this.pendientes.ejecutar(usuarioId);
    if (!resultado.ok) throw new NotFoundException('No existe la ficha del cliente.');
    return resultado.value;
  }

  @Get('canales')
  canales(): CanalesAviso {
    return {
      pushClavePublica: this.env.VAPID_PRIVATE_KEY ? (this.env.VAPID_PUBLIC_KEY ?? null) : null,
      whatsappNumero: this.env.WHATSAPP_NUMERO ?? null,
    };
  }

  @Post('push/suscripciones')
  @HttpCode(204)
  async suscribir(
    @Body(new ZodValidationPipe(suscripcionPush)) dto: SuscripcionPushDto,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    await this.suscripciones.guardar(usuario.id, { endpoint: dto.endpoint, ...dto.keys });
  }

  @Delete('push/suscripciones')
  @HttpCode(204)
  async desuscribir(
    @Body(new ZodValidationPipe(suscripcionPush.pick({ endpoint: true })))
    dto: { endpoint: string },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    await this.suscripciones.eliminar(usuario.id, dto.endpoint);
  }

  /** Meta verifica la URL del webhook una vez al configurarlo. */
  @Get('whatsapp/webhook')
  @Publico()
  verificar(
    @Query('hub.mode') modo: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') reto: string,
  ): string {
    if (
      modo !== 'subscribe' ||
      !this.env.WHATSAPP_VERIFY_TOKEN ||
      token !== this.env.WHATSAPP_VERIFY_TOKEN
    ) {
      throw new ForbiddenException('Token de verificación inválido');
    }
    return reto;
  }

  /** Mensajes entrantes: cada uno abre la ventana de 24 h de quien escribió. */
  @Post('whatsapp/webhook')
  @Publico()
  @SkipThrottle()
  @HttpCode(200)
  async recibir(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-hub-signature-256') firma: string | undefined,
    @Body() cuerpo: CuerpoWebhook,
  ): Promise<{ abiertas: number }> {
    if (!this.firmaValida(req.rawBody, firma)) throw new ForbiddenException('Firma inválida');
    const remitentes = (cuerpo.entry ?? [])
      .flatMap((e) => e.changes ?? [])
      .flatMap((c) => c.value?.messages ?? [])
      .flatMap((m) => (typeof m.from === 'string' ? [m.from] : []));
    return { abiertas: await this.registrarMensaje.ejecutar(remitentes) };
  }

  /** X-Hub-Signature-256 = HMAC-SHA256 del cuerpo exacto con el secreto de la app de Meta. */
  private firmaValida(cuerpo: Buffer | undefined, firma: string | undefined): boolean {
    if (!this.env.WHATSAPP_APP_SECRET || !cuerpo || !firma?.startsWith('sha256=')) return false;
    const esperada = Buffer.from(
      `sha256=${createHmac('sha256', this.env.WHATSAPP_APP_SECRET).update(cuerpo).digest('hex')}`,
    );
    const recibida = Buffer.from(firma);
    return esperada.length === recibida.length && timingSafeEqual(esperada, recibida);
  }
}
