import { Inject, Injectable } from '@nestjs/common';
import { esSlugReservado, formatoSlugValido, type VehiculosAtendidos } from '@tallerlab/contracts';
import {
  ENVIADOR_CORREO,
  type EnviadorCorreo,
  RELOJ,
  type Reloj,
  Result,
} from '../../../shared/domain/index.js';
import { claveDeIp } from '../domain/clave-ip.js';
import {
  ALTA_TALLERES,
  type AltaTalleres,
  HASHER_CLAVE,
  type HasherClave,
  REGISTRO_PENDIENTE_REPOSITORIO,
  type RegistroPendienteRepositorio,
  SECRETOS_REGISTRO,
  type SecretosRegistro,
} from '../domain/puertos.js';
import {
  ESPERA_REENVIO_MS,
  MAX_ENVIOS_GLOBALES,
  MAX_ENVIOS_POR_CORREO,
  MAX_ENVIOS_POR_IP,
  MAX_REGISTROS_VIVOS_POR_CORREO,
  RegistroPendiente,
  VIGENCIA_REGISTRO_MS,
} from '../domain/registro-pendiente.js';

export interface EntradaRegistro {
  readonly nombreTaller: string;
  readonly slug: string;
  readonly nit?: string | undefined;
  readonly vehiculos: VehiculosAtendidos;
  readonly nombreAdmin: string;
  readonly whatsapp?: string | undefined;
  readonly email: string;
  readonly password: string;
  readonly ip?: string | undefined;
}

export type ErrorIniciarRegistro = 'SLUG_INVALIDO' | 'SLUG_NO_DISPONIBLE' | 'REGISTRO_SATURADO';

/**
 * Guarda el alta como pendiente, manda un código al correo y entrega a quien la inició un
 * token: confirmar exige el token y el código, así que quien solo conoce el correo de otro
 * no puede completar ni pisar su registro. El taller no existe hasta confirmar.
 *
 * Al pasar el límite de envíos de un correo la respuesta es la misma, con un token que no
 * sirve, para no revelar si el correo tiene cuenta ni cuántas veces se usó. El correo lleva
 * solo el código: ningún texto escrito por quien registra.
 */
@Injectable()
export class IniciarRegistro {
  constructor(
    @Inject(ALTA_TALLERES) private readonly talleres: AltaTalleres,
    @Inject(REGISTRO_PENDIENTE_REPOSITORIO)
    private readonly pendientes: RegistroPendienteRepositorio,
    @Inject(HASHER_CLAVE) private readonly hasher: HasherClave,
    @Inject(SECRETOS_REGISTRO) private readonly secretos: SecretosRegistro,
    @Inject(ENVIADOR_CORREO) private readonly correo: EnviadorCorreo,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    entrada: EntradaRegistro,
  ): Promise<Result<{ token: string }, ErrorIniciarRegistro>> {
    if (!formatoSlugValido(entrada.slug) || esSlugReservado(entrada.slug)) {
      return Result.fail('SLUG_INVALIDO');
    }
    if (await this.talleres.existeSlug(entrada.slug)) return Result.fail('SLUG_NO_DISPONIBLE');

    const email = entrada.email.trim().toLowerCase();
    const ahora = this.reloj.ahora();
    const ip = entrada.ip ? claveDeIp(entrada.ip) : null;
    await this.pendientes.purgar(ahora);
    // Primero el tope de la fuente y después el global: una sola IP no agota el de todos.
    if (ip && (await this.pendientes.enviosDeLaIp(ip, ahora)) >= MAX_ENVIOS_POR_IP) {
      return Result.fail('REGISTRO_SATURADO');
    }
    if ((await this.pendientes.enviosEnLaVentana(ahora)) >= MAX_ENVIOS_GLOBALES) {
      return Result.fail('REGISTRO_SATURADO');
    }
    const envios = await this.pendientes.enviosDelCorreo(email, ahora);
    const muyReciente =
      envios.ultimoEnvio !== null &&
      ahora.getTime() - envios.ultimoEnvio.getTime() < ESPERA_REENVIO_MS;
    if (
      muyReciente ||
      envios.enLaVentana >= MAX_ENVIOS_POR_CORREO ||
      envios.vivos >= MAX_REGISTROS_VIVOS_POR_CORREO
    ) {
      return Result.ok({ token: this.secretos.nuevoToken() });
    }

    const id = this.secretos.nuevoId();
    const token = this.secretos.nuevoToken();
    const codigo = this.secretos.nuevoCodigo();
    await this.pendientes.guardar(
      RegistroPendiente.desde({
        id,
        email,
        hashToken: this.secretos.hashToken(token),
        slug: entrada.slug,
        nombreTaller: entrada.nombreTaller.trim(),
        nit: entrada.nit?.trim() || null,
        vehiculos: entrada.vehiculos,
        nombreAdmin: entrada.nombreAdmin.trim(),
        whatsapp: entrada.whatsapp ?? null,
        hashPassword: await this.hasher.hash(entrada.password),
        hashCodigo: this.secretos.firmarCodigo(id, codigo),
        intentos: 0,
        expiraEn: RegistroPendiente.expiracionDesde(ahora),
        creadoEn: ahora,
        ip,
      }),
    );
    await this.correo.enviar({
      para: email,
      asunto: 'Tu código de TallerLab',
      texto:
        `Tu código de TallerLab es ${codigo}. Vence en ${VIGENCIA_REGISTRO_MS / 60_000} minutos.\n\n` +
        'Si no lo pediste, ignora este correo.',
    });
    return Result.ok({ token });
  }
}
