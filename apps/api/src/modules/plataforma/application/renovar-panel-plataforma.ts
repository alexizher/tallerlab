import { Inject, Injectable } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../shared/domain/reloj.js';
import {
  CUENTAS_PLATAFORMA,
  SESIONES_PLATAFORMA,
  type CuentasPlataforma,
  type SesionesPlataforma,
} from '../domain/panel-plataforma.js';

/** La sesión del panel que guarda la cookie: da accesos nuevos hasta que se cierra o vence. */
@Injectable()
export class RenovarPanelPlataforma {
  constructor(
    @Inject(CUENTAS_PLATAFORMA) private readonly cuentas: CuentasPlataforma,
    @Inject(SESIONES_PLATAFORMA) private readonly sesiones: SesionesPlataforma,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  /** Null si debe volver a entrar. */
  async ejecutar(recuerdo: string) {
    const datos = await this.sesiones.leerRecuerdo(recuerdo);
    if (!datos) return null;
    const { sesionId, usuarioId, huella } = datos;
    const cuenta = await this.cuentas.deSesion(sesionId, usuarioId, this.reloj.ahora());
    if (!cuenta || !this.sesiones.esDeEstaClave(huella, cuenta)) return null;
    return {
      accessToken: await this.sesiones.emitir(cuenta.id),
      rol: 'ADMIN_PLATAFORMA' as const,
    };
  }

  /** Cierra la sesión en el servidor: una copia de la cookie deja de servir. */
  async cerrar(recuerdo: string): Promise<void> {
    const datos = await this.sesiones.leerRecuerdo(recuerdo);
    if (datos) await this.cuentas.cerrarSesion(datos.sesionId);
  }
}
