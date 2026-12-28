import { randomBytes } from 'node:crypto';
import {
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Inject,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { startDeReservas } from '@tallerlab/contracts';
import { RELOJ, type Reloj, type UsuarioAutenticado } from '../../../shared/domain/index.js';
import {
  TALLERES_TELEGRAM,
  type TalleresTelegram,
} from '../../../shared/domain/talleres-telegram.js';
import {
  huellaDeCodigo,
  TELEGRAM_CUENTAS,
  type TelegramCuentas,
  VIGENCIA_CODIGO_MS,
} from '../../../shared/domain/telegram-cuentas.js';
import {
  PermitidoEnSoloLectura,
  Roles,
  TallerActual,
  UsuarioActual,
} from '../../../shared/infrastructure/auth/decoradores.js';
import { enlaceChatTelegram } from '../../../shared/infrastructure/config/emulador.js';
import { ENV } from '../../../shared/infrastructure/config/env.js';
import { type ConfiguracionTelegram, telegramDisponible } from '../domain/telegram.js';

@Controller('notificaciones/telegram')
export class TelegramController {
  constructor(
    @Inject(ENV) private readonly env: ConfiguracionTelegram,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(TELEGRAM_CUENTAS) private readonly cuentas: TelegramCuentas,
    @Inject(TALLERES_TELEGRAM) private readonly talleres: TalleresTelegram,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async estado(@UsuarioActual() actor: UsuarioAutenticado) {
    return {
      disponible: telegramDisponible(this.env),
      vinculado: await this.cuentas.estaVinculada(actor.id),
    };
  }

  /** Enlace que el taller comparte o imprime para que sus clientes reserven por el bot. */
  @Get('reservas')
  @Roles('ADMIN', 'RECEPCION', 'MECANICO')
  @Header('Cache-Control', 'private, no-store')
  async enlaceReservas(@TallerActual() tallerId: string) {
    if (!telegramDisponible(this.env)) return { disponible: false, url: null };
    const start = startDeReservas(await this.talleres.slugDe(tallerId));
    return {
      disponible: true,
      url: start && enlaceChatTelegram(this.env, start),
    };
  }

  @Post('vincular')
  @PermitidoEnSoloLectura()
  @Header('Cache-Control', 'private, no-store')
  async vincular(@UsuarioActual() actor: UsuarioAutenticado) {
    if (!telegramDisponible(this.env))
      throw new NotFoundException('Los avisos por Telegram no están disponibles.');
    const codigo = randomBytes(32).toString('base64url');
    const vence = new Date(this.reloj.ahora().getTime() + VIGENCIA_CODIGO_MS);
    if (!(await this.cuentas.guardarCodigo(actor.id, huellaDeCodigo(codigo), vence))) {
      throw new ForbiddenException(
        'Si acabas de cambiar la contraseña, espera 15 minutos e inténtalo otra vez.',
      );
    }
    return {
      url: enlaceChatTelegram(this.env, codigo),
      venceEn: vence.toISOString(),
    };
  }

  @Delete()
  @PermitidoEnSoloLectura()
  @HttpCode(204)
  async desactivar(@UsuarioActual() actor: UsuarioAutenticado) {
    await this.cuentas.desactivar(actor.id);
  }
}
