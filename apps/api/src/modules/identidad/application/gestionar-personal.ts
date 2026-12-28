import { Inject, Injectable } from '@nestjs/common';
import type { NuevoPersonal, Personal } from '@tallerlab/contracts';
import {
  puedeActivarUsuario,
  Result,
  type UsuarioAutenticado,
  type ConsultaPlan,
  PLAN_DEL_TALLER,
} from '../../../shared/domain/index.js';
import { Email } from '../domain/email.js';
import {
  ENLACE_CLAVE_REPOSITORIO,
  type EnlaceClaveRepositorio,
  REGISTRO_AUDITORIA,
  type RegistroAuditoria,
  RELOJ,
  type Reloj,
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
} from '../domain/puertos.js';
import { EnviarEnlaceClave } from './enlace-clave.js';

export type ErrorCrearPersonal = 'EMAIL_INVALIDO' | 'EMAIL_EN_USO' | 'LIMITE_DEL_PLAN';
export type ErrorCambiarActivo =
  'NO_EXISTE' | 'ES_USTED' | 'ES_ADMIN' | 'CUENTA_INACTIVA' | 'LIMITE_DEL_PLAN';

/** El admin da de alta, lista y activa o desactiva al personal del taller. */
@Injectable()
export class GestionarPersonal {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
    private readonly enlaces: EnviarEnlaceClave,
    @Inject(ENLACE_CLAVE_REPOSITORIO) private readonly pendientes: EnlaceClaveRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(PLAN_DEL_TALLER) private readonly plan: ConsultaPlan,
  ) {}

  async listar(tallerId: string): Promise<Personal[]> {
    const filas = await this.usuarios.listarPersonal(tallerId);
    return filas.map(({ id, nombre, email, rol, activo, hashPassword }) => ({
      id,
      nombre,
      email,
      rol,
      activo,
      claveDefinida: hashPassword !== null,
    }));
  }

  async crear(
    actor: UsuarioAutenticado,
    datos: NuevoPersonal,
  ): Promise<Result<{ id: string }, ErrorCrearPersonal>> {
    const email = Email.crear(datos.email);
    if (!email.ok) return Result.fail('EMAIL_INVALIDO');
    if (await this.usuarios.buscarPorEmail(email.value.valor)) return Result.fail('EMAIL_EN_USO');
    if (!(await this.hayCupo(actor.tallerId))) return Result.fail('LIMITE_DEL_PLAN');

    const id = await this.usuarios.invitarPersonal({
      tallerId: actor.tallerId,
      email: email.value.valor,
      nombre: datos.nombre.trim(),
      rol: datos.rol,
    });
    await this.auditoria.registrar({
      usuarioId: actor.id,
      accion: 'PERSONAL_CREADO',
      entidad: 'usuario',
      entidadId: id,
      datos: { rol: datos.rol },
    });
    await this.enlaces.ejecutar(id, actor.tallerId);
    return Result.ok({ id });
  }

  async cambiarActivo(
    actor: UsuarioAutenticado,
    usuarioId: string,
    activo: boolean,
  ): Promise<Result<void, ErrorCambiarActivo>> {
    if (actor.id === usuarioId) return Result.fail('ES_USTED');
    const usuario = await this.usuarios.buscarPorId(usuarioId);
    const vinculo = usuario
      ? await this.usuarios.vinculoEnTaller(usuario.id, actor.tallerId)
      : null;
    if (!usuario || !vinculo?.rolMembresia) return Result.fail('NO_EXISTE');
    // Al admin no se le quita el acceso desde aquí: el taller podría quedar sin admin.
    if (vinculo.rolMembresia === 'ADMIN' || vinculo.superadmin) return Result.fail('ES_ADMIN');

    // Solo activar a quien estaba inactivo gasta cupo; bajar de plan no desactiva a nadie.
    if (activo && !usuario.activo) return Result.fail('CUENTA_INACTIVA');
    if (activo && !vinculo.membresiaActiva && !(await this.hayCupo(actor.tallerId))) {
      return Result.fail('LIMITE_DEL_PLAN');
    }
    const cambio = await this.usuarios.cambiarActivo(
      usuario.id,
      actor.tallerId,
      activo,
      this.reloj.ahora(),
    );
    if (!cambio) return Result.fail('NO_EXISTE');
    if (!activo && !(await this.usuarios.esPersonalEnAlgunTaller(usuario.id))) {
      await this.pendientes.anularPendientes(usuario.id);
    }
    await this.auditoria.registrar({
      usuarioId: actor.id,
      accion: activo ? 'PERSONAL_ACTIVADO' : 'PERSONAL_DESACTIVADO',
      entidad: 'usuario',
      entidadId: usuario.id,
    });
    return Result.ok(undefined);
  }

  private async hayCupo(tallerId: string): Promise<boolean> {
    const activos = await this.usuarios.contarPersonalActivo(tallerId);
    return puedeActivarUsuario(await this.plan.actual(), activos);
  }
}
