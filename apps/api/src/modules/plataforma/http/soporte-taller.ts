import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { REGISTRO_AUDITORIA, type RegistroAuditoria } from '../../../shared/domain/auditoria.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import { PREFIJO_PLATAFORMA } from '../domain/intervenciones.js';
import {
  TALLERES_PANEL_PLATAFORMA,
  type TalleresPanelPlataforma,
} from '../domain/panel-plataforma.js';

/** Ejecuta un caso de uso del taller desde su ficha y lo deja en el historial de soporte. */
@Injectable()
export class SoporteTaller {
  constructor(
    @Inject(TALLERES_PANEL_PLATAFORMA) private readonly talleres: TalleresPanelPlataforma,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
  ) {}

  async en<T>(tallerId: string, fn: () => Promise<T>): Promise<T> {
    if (!(await this.talleres.existe(tallerId)))
      throw new NotFoundException('El taller no existe.');
    return ContextoTaller.ejecutar(tallerId, fn);
  }

  /** `datos` lleva el motivo y, si aplica, los valores `antes` y `despues`. */
  registrar(
    tallerId: string,
    usuarioId: string,
    accion: string,
    datos: Readonly<Record<string, unknown>>,
  ): Promise<void> {
    return this.auditoria.registrar({
      usuarioId,
      entidad: 'taller',
      entidadId: tallerId,
      accion: `${PREFIJO_PLATAFORMA}${accion}`,
      datos,
    });
  }
}
