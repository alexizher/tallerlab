import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { LoginPersonal } from '@tallerlab/contracts';
import { REGISTRO_AUDITORIA, type RegistroAuditoria } from '../../../shared/domain/auditoria.js';
import { Result } from '../../../shared/domain/result.js';
import {
  CUENTAS_PLATAFORMA,
  SESIONES_PLATAFORMA,
  VERIFICADOR_CLAVE_PLATAFORMA,
  type CuentasPlataforma,
  type SesionesPlataforma,
  type VerificadorClavePlataforma,
} from '../domain/panel-plataforma.js';

@Injectable()
export class EntrarPanelPlataforma {
  private senuelo?: Promise<string>;

  constructor(
    @Inject(CUENTAS_PLATAFORMA) private readonly cuentas: CuentasPlataforma,
    @Inject(SESIONES_PLATAFORMA) private readonly sesiones: SesionesPlataforma,
    @Inject(VERIFICADOR_CLAVE_PLATAFORMA) private readonly claves: VerificadorClavePlataforma,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
  ) {}

  async ejecutar({ email, password }: LoginPersonal, ip?: string) {
    const cuenta = await this.cuentas.buscar(email.trim().toLowerCase());
    this.senuelo ??= this.claves.hash(randomUUID());
    const correcta = await this.claves.verificar(
      cuenta?.hashPassword ?? (await this.senuelo),
      password,
    );
    const autorizada = Boolean(cuenta?.hashPassword && correcta);
    await this.auditoria.registrar({
      usuarioId: cuenta?.id ?? null,
      accion: autorizada ? 'LOGIN_PLATAFORMA' : 'LOGIN_PLATAFORMA_FALLIDO',
      entidad: 'usuario',
      ...(cuenta ? { entidadId: cuenta.id } : {}),
      ...(ip ? { ip } : {}),
    });
    if (!cuenta || !autorizada) return Result.fail('CREDENCIALES_INVALIDAS' as const);
    return Result.ok({
      accessToken: await this.sesiones.emitir(cuenta.id),
      rol: 'ADMIN_PLATAFORMA' as const,
    });
  }
}
