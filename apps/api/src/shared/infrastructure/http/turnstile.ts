import {
  type CanActivate,
  Controller,
  type ExecutionContext,
  ForbiddenException,
  Get,
  Header,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ACCIONES_TURNSTILE, CABECERA_TURNSTILE, type RutaTurnstile } from '@tallerlab/contracts';
import type { Request } from 'express';
import { z } from 'zod';
import { Publico } from '../auth/decoradores.js';
import { urlEmulador } from '../config/emulador.js';
import { ENV, type Env } from '../config/env.js';
import { CABECERA_TALLER } from '../taller/resolver-taller.middleware.js';

export const ConTurnstile = Reflector.createDecorator<RutaTurnstile>();

const respuestaTurnstile = z.object({
  success: z.boolean(),
  hostname: z.string().optional(),
  action: z.string().optional(),
  'error-codes': z.array(z.string()).optional(),
});

const ERRORES_DE_SERVICIO = new Set([
  'internal-error',
  'missing-input-secret',
  'invalid-input-secret',
]);
const NO_DISPONIBLE = 'La verificación de seguridad no está disponible. Intenta en un momento.';

@Injectable()
export class TurnstileGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const ruta = this.reflector.get(ConTurnstile, contexto.getHandler());
    const secreto = this.env.TURNSTILE_SECRET_KEY;
    if (!ruta || !secreto) return true;

    const req = contexto.switchToHttp().getRequest<Request>();
    const token = req.get(CABECERA_TURNSTILE)?.trim();
    if (!token || token.length > 2_048)
      throw new ForbiddenException('Completa la verificación de seguridad.');

    const resultado = await this.verificar(secreto, token);
    const base = new URL(this.env.APP_URL).hostname;
    const taller = req.get(CABECERA_TALLER)?.trim().toLowerCase();
    const hostname =
      ruta.startsWith('/plataforma/') || !this.env.APP_URL_POR_TALLER
        ? base
        : taller && `${taller}.${base}`;
    if (
      !resultado.success ||
      !hostname ||
      resultado.hostname !== hostname ||
      resultado.action !== ACCIONES_TURNSTILE[ruta]
    ) {
      throw new ForbiddenException(
        'La verificación de seguridad no se completó. Vuelve a intentarlo.',
      );
    }
    return true;
  }

  private async verificar(secreto: string, token: string) {
    try {
      const respuesta = await fetch(urlEmulador(this.env, 'turnstile/siteverify'), {
        method: 'POST',
        body: new URLSearchParams({ secret: secreto, response: token }),
        signal: AbortSignal.timeout(4_000),
        redirect: 'error',
      });
      if (respuesta.ok) {
        const datos = respuestaTurnstile.safeParse(await respuesta.json());
        if (
          datos.success &&
          !datos.data['error-codes']?.some((codigo) => ERRORES_DE_SERVICIO.has(codigo))
        ) {
          return datos.data;
        }
      }
    } catch {
      throw new ServiceUnavailableException(NO_DISPONIBLE);
    }
    throw new ServiceUnavailableException(NO_DISPONIBLE);
  }
}

@Controller('plataforma/turnstile')
@Publico()
export class ConfiguracionTurnstileController {
  constructor(@Inject(ENV) private readonly env: Env) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  configuracion() {
    return { siteKey: this.env.TURNSTILE_SITE_KEY ?? null };
  }
}
