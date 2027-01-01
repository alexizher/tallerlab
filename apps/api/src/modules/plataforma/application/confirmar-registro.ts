import { Inject, Injectable } from '@nestjs/common';
import {
  REGISTRO_AUDITORIA,
  RELOJ,
  type RegistroAuditoria,
  type Reloj,
  Result,
} from '../../../shared/domain/index.js';
import {
  ALTA_TALLERES,
  type AltaTalleres,
  DIRECCIONES_TALLER,
  CONDICIONES_PRUEBA,
  type ConsultaCondicionesPrueba,
  type DireccionesTaller,
  type ErrorAltaTaller,
  REGISTRO_PENDIENTE_REPOSITORIO,
  type RegistroPendienteRepositorio,
  SECRETOS_REGISTRO,
  type SecretosRegistro,
} from '../domain/puertos.js';
import type { ErrorCodigoRegistro } from '../domain/registro-pendiente.js';

export type ErrorConfirmarRegistro = ErrorCodigoRegistro | ErrorAltaTaller;

const DIA_MS = 24 * 60 * 60 * 1000;

/**
 * Con el token y el código del correo crea el taller en PRUEBA, con el plan y los días
 * que fija la plataforma.
 * Confirmar dos veces el mismo registro crea un solo taller: la segunda encuentra el
 * registro gastado.
 */
@Injectable()
export class ConfirmarRegistro {
  constructor(
    @Inject(REGISTRO_PENDIENTE_REPOSITORIO)
    private readonly pendientes: RegistroPendienteRepositorio,
    @Inject(ALTA_TALLERES) private readonly talleres: AltaTalleres,
    @Inject(DIRECCIONES_TALLER) private readonly direcciones: DireccionesTaller,
    @Inject(SECRETOS_REGISTRO) private readonly secretos: SecretosRegistro,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(CONDICIONES_PRUEBA) private readonly condiciones: ConsultaCondicionesPrueba,
  ) {}

  async ejecutar(entrada: {
    token: string;
    codigo: string;
    ip?: string | undefined;
  }): Promise<Result<{ url: string; claveExistente: boolean }, ErrorConfirmarRegistro>> {
    const pendiente = await this.pendientes.buscarPorHashToken(
      this.secretos.hashToken(entrada.token),
    );
    if (!pendiente) return Result.fail('CODIGO_INVALIDO');

    const datos = pendiente.datos;
    const ahora = this.reloj.ahora();
    if (pendiente.vencido(ahora)) return Result.fail('CODIGO_EXPIRADO');
    // Tope por registro (5) y por correo en la hora (10): los reenvíos no los reinician.
    if (!(await this.pendientes.reservarIntento(datos.id, datos.email, ahora))) {
      return Result.fail('CODIGO_BLOQUEADO');
    }
    const codigo = pendiente.codigoCorrecto(
      this.secretos.firmarCodigo(datos.id, entrada.codigo),
      ahora,
    );
    if (!codigo.ok) return Result.fail(codigo.error);

    const prueba = await this.condiciones.condicionesPrueba();
    const alta = await this.talleres.crear({
      registroId: datos.id,
      slug: datos.slug,
      nombreTaller: datos.nombreTaller,
      nit: datos.nit,
      vehiculos: datos.vehiculos,
      nombreAdmin: datos.nombreAdmin,
      whatsapp: datos.whatsapp,
      email: datos.email,
      hashPassword: datos.hashPassword,
      plan: prueba.plan,
      pruebaHasta: new Date(ahora.getTime() + prueba.dias * DIA_MS),
    });
    if (!alta.ok) return Result.fail(alta.error);

    await this.auditoria.registrar({
      usuarioId: alta.value.usuarioId,
      accion: 'TALLER_REGISTRADO',
      entidad: 'taller',
      entidadId: alta.value.tallerId,
      datos: { slug: datos.slug, cuentaExistente: alta.value.claveExistente },
      ...(entrada.ip ? { ip: entrada.ip } : {}),
    });
    return Result.ok({
      url: this.direcciones.urlDe(datos.slug),
      claveExistente: alta.value.claveExistente,
    });
  }
}
