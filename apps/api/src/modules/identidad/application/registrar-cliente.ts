import { Inject, Injectable } from '@nestjs/common';
import { Result } from '../../../shared/domain/index.js';
import { Email } from '../domain/email.js';
import {
  REGISTRO_AUDITORIA,
  type RegistroAuditoria,
  RELOJ,
  type Reloj,
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
} from '../domain/puertos.js';

export interface RegistrarClienteEntrada {
  readonly email: string;
  readonly nombre: string;
  readonly aceptaTratamientoDatos: boolean;
  readonly tallerId: string;
  readonly ip?: string;
}

export type ErrorRegistro = 'DEBE_ACEPTAR_TRATAMIENTO' | 'EMAIL_INVALIDO' | 'EMAIL_YA_REGISTRADO';

@Injectable()
export class RegistrarCliente {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    entrada: RegistrarClienteEntrada,
  ): Promise<Result<{ usuarioId: string }, ErrorRegistro>> {
    if (!entrada.aceptaTratamientoDatos) return Result.fail('DEBE_ACEPTAR_TRATAMIENTO');
    const email = Email.crear(entrada.email);
    if (!email.ok) return email;
    const datos = {
      tallerId: entrada.tallerId,
      nombre: entrada.nombre.trim(),
      aceptaTratamientoEn: this.reloj.ahora(),
    };
    // Una persona tiene una sola cuenta: si el correo ya la tiene, solo se suma la ficha del taller.
    const cuenta = await this.usuarios.buscarPorEmail(email.value.valor);
    let usuarioId: string;
    if (cuenta) {
      const vinculo = await this.usuarios.vinculoEnTaller(cuenta.id, entrada.tallerId);
      if (cuenta.superadmin || vinculo?.esCliente || vinculo?.rolMembresia) {
        return Result.fail('EMAIL_YA_REGISTRADO');
      }
      await this.usuarios.agregarCliente({ usuarioId: cuenta.id, ...datos });
      usuarioId = cuenta.id;
    } else {
      usuarioId = await this.usuarios.crearCliente({ email: email.value.valor, ...datos });
    }
    await this.auditoria.registrar({
      usuarioId,
      accion: 'REGISTRO_CLIENTE',
      entidad: 'usuario',
      entidadId: usuarioId,
      ...(entrada.ip ? { ip: entrada.ip } : {}),
    });
    return Result.ok({ usuarioId });
  }
}
