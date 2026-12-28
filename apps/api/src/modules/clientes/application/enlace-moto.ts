import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { VistaPublicaMoto } from '@tallerlab/contracts';
import {
  REGISTRO_AUDITORIA,
  RELOJ,
  type RegistroAuditoria,
  type Reloj,
  Result,
  type UsuarioAutenticado,
  vencimientoEnlace,
} from '../../../shared/domain/index.js';
import { tokenEnlaceValido } from '../domain/enlace.js';
import { ENLACES_MOTO, type EnlacesMoto } from '../domain/puertos.js';
import { type ErrorAccesoMoto, ObtenerMoto } from './obtener-moto.js';

const BYTES_TOKEN = 24;

/** El taller comparte un enlace por moto; el dueño lo abre sin cuenta ni correo. */
@Injectable()
export class EnlaceMoto {
  constructor(
    @Inject(ENLACES_MOTO) private readonly enlaces: EnlacesMoto,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
    @Inject(RELOJ) private readonly reloj: Reloj,
    private readonly obtener: ObtenerMoto,
  ) {}

  /**
   * Genera un enlace nuevo y revoca el anterior (moto vendida, enlace filtrado o vencido).
   * El token en claro solo se devuelve aquí: la base guarda su hash y no hay forma de
   * mostrarlo después.
   */
  async generar(
    actor: UsuarioAutenticado,
    motoId: string,
  ): Promise<Result<string, ErrorAccesoMoto>> {
    const moto = await this.obtener.ejecutar(actor, motoId);
    if (!moto.ok) return moto;
    const token = randomBytes(BYTES_TOKEN).toString('base64url');
    await this.enlaces.guardarEnlace(motoId, token, vencimientoEnlace(this.reloj.ahora()));
    await this.auditoria.registrar({
      usuarioId: actor.id,
      accion: 'ENLACE_MOTO_GENERADO',
      entidad: 'moto',
      entidadId: motoId,
    });
    return Result.ok(token);
  }

  /** Vencido, revocado, de otro taller o inventado: la respuesta es la misma. */
  async ver(token: string): Promise<Result<VistaPublicaMoto, 'NO_EXISTE'>> {
    if (!tokenEnlaceValido(token)) return Result.fail('NO_EXISTE');
    const vista = await this.enlaces.vistaPorToken(token);
    return vista ? Result.ok(vista) : Result.fail('NO_EXISTE');
  }
}
