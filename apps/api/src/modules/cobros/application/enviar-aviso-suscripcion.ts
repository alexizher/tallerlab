import { correoDeAviso } from '../domain/correos-cobros.js';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ENVIADOR_CORREO, type EnviadorCorreo } from '../../../shared/domain/index.js';
import { Result } from '../../../shared/domain/result.js';
import { tieneGratuidad } from '../../../shared/domain/estado-taller.js';
import {
  AVISOS_SUSCRIPCION_REPOSITORIO,
  type AvisosSuscripcionRepositorio,
  avisoQueToca,
  type TipoAvisoSuscripcion,
  URL_SUSCRIPCION,
  type UrlSuscripcion,
} from '../domain/avisos-suscripcion.js';

export type ErrorAviso = 'TALLER_NO_ENCONTRADO' | 'SIN_DESTINATARIO' | 'CORREO_FALLIDO';

/** Avisos de fin de prueba de un taller: cada tipo se manda una sola vez. */
@Injectable()
export class EnviarAvisoSuscripcion {
  private readonly logger = new Logger(EnviarAvisoSuscripcion.name);

  constructor(
    @Inject(AVISOS_SUSCRIPCION_REPOSITORIO) private readonly repo: AvisosSuscripcionRepositorio,
    @Inject(ENVIADOR_CORREO) private readonly correo: EnviadorCorreo,
    @Inject(URL_SUSCRIPCION) private readonly urlSuscripcion: UrlSuscripcion,
  ) {}

  /** Devuelve el aviso enviado, o null si hoy no tocaba o ya estaba enviado. */
  async ejecutar(
    tallerId: string,
    ahora: Date,
  ): Promise<Result<TipoAvisoSuscripcion | null, ErrorAviso>> {
    const taller = await this.repo.taller(tallerId);
    if (!taller) return Result.fail('TALLER_NO_ENCONTRADO');
    if (taller.estado === 'SUSPENDIDO' || tieneGratuidad(taller, ahora) || !taller.pruebaHasta) {
      return Result.ok(null);
    }
    const tipo = avisoQueToca(taller.pruebaHasta, ahora);
    if (!tipo) return Result.ok(null);

    const cubreDesde = taller.pruebaHasta > ahora ? taller.pruebaHasta : ahora;
    if (await this.repo.hayPeriodoPagadoDespuesDe(tallerId, cubreDesde)) return Result.ok(null);
    const { asunto, texto } = correoDeAviso(tipo, {
      nombre: taller.nombre,
      pruebaHasta: taller.pruebaHasta,
      enlace: this.urlSuscripcion(taller.slug),
    });
    const encolado = await this.encolarTelegram(tallerId, tipo, { asunto, texto });
    if (!taller.correoAdmin) return encolado ? Result.ok(tipo) : Result.fail('SIN_DESTINATARIO');
    if (!(await this.repo.marcar(tallerId, tipo))) return Result.ok(encolado ? tipo : null);
    try {
      await this.correo.enviar({ para: taller.correoAdmin, asunto, texto });
    } catch (error) {
      this.logger.error(
        `No se pudo enviar el aviso ${tipo} del taller ${tallerId}: ${error instanceof Error ? error.message : String(error)}`,
      );
      await this.repo.desmarcar(tallerId, tipo);
      return Result.fail('CORREO_FALLIDO');
    }
    return Result.ok(tipo);
  }

  /** Un fallo aquí no impide el correo. */
  private async encolarTelegram(
    tallerId: string,
    tipo: TipoAvisoSuscripcion,
    aviso: { asunto: string; texto: string },
  ): Promise<boolean> {
    try {
      return await this.repo.encolarTelegram(tallerId, tipo, aviso);
    } catch (error) {
      this.logger.error(
        `No se pudo encolar por Telegram el aviso ${tipo} del taller ${tallerId}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
}
