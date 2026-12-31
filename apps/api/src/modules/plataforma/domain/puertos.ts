import type { CondicionesPrueba, PlanTaller, VehiculosAtendidos } from '@tallerlab/contracts';
import type { Result } from '../../../shared/domain/index.js';
import type { RegistroPendiente } from './registro-pendiente.js';

export interface RegistroPendienteRepositorio {
  guardar(registro: RegistroPendiente): Promise<void>;
  buscarPorHashToken(hashToken: string): Promise<RegistroPendiente | null>;
  /** Borra los registros de más de una hora: ya no cuentan para los límites de envío. */
  purgar(ahora: Date): Promise<void>;
  /** Último envío, envíos de la última hora y registros aún vigentes de ese correo. */
  enviosDelCorreo(
    email: string,
    ahora: Date,
  ): Promise<{ ultimoEnvio: Date | null; enLaVentana: number; vivos: number }>;
  enviosDeLaIp(ip: string, ahora: Date): Promise<number>;
  enviosEnLaVentana(ahora: Date): Promise<number>;
  /**
   * Cuenta un intento sobre el registro, serializado por correo (así el tope no se
   * sobrepasa con intentos a la vez). Devuelve false si el registro ya tuvo 5 fallos o si
   * el correo suma 10 en la última hora entre todos sus registros: un reenvío no reinicia
   * el segundo tope, y el primero evita que un tercero deje sin código al dueño.
   */
  reservarIntento(id: string, email: string, ahora: Date): Promise<boolean>;
}

export interface EntradaAltaTaller {
  readonly registroId: string;
  readonly slug: string;
  readonly nombreTaller: string;
  readonly nit: string | null;
  readonly vehiculos: VehiculosAtendidos;
  readonly nombreAdmin: string;
  readonly whatsapp: string | null;
  readonly email: string;
  readonly hashPassword: string;
  /** Plan con el que hace la prueba. */
  readonly plan: PlanTaller;
  readonly pruebaHasta: Date;
}

export interface AltaCreada {
  readonly tallerId: string;
  readonly usuarioId: string;
  /** La cuenta ya existía: conserva su contraseña, la del formulario no se usa. */
  readonly claveExistente: boolean;
}

export type ErrorAltaTaller = 'SLUG_NO_DISPONIBLE' | 'REGISTRO_USADO' | 'CUENTA_NO_APTA';

export interface AltaTalleres {
  existeSlug(slug: string): Promise<boolean>;
  /**
   * En una sola transacción: gasta el registro pendiente, crea el taller en PRUEBA con su
   * configuración y deja al correo como ADMIN. Una cuenta que ya existe no cambia de
   * contraseña ni de nombre; solo una cuenta nueva recibe los del formulario.
   */
  crear(entrada: EntradaAltaTaller): Promise<Result<AltaCreada, ErrorAltaTaller>>;
}

export interface ConsultaCondicionesPrueba {
  condicionesPrueba(): Promise<CondicionesPrueba>;
}

export interface DireccionesTaller {
  urlDe(slug: string): string;
}

export const REGISTRO_PENDIENTE_REPOSITORIO = Symbol('RegistroPendienteRepositorio');
export const ALTA_TALLERES = Symbol('AltaTalleres');
export const DIRECCIONES_TALLER = Symbol('DireccionesTaller');
export const CONDICIONES_PRUEBA = Symbol('ConsultaCondicionesPrueba');

export interface HasherClave {
  hash(clave: string): Promise<string>;
}

export interface SecretosRegistro {
  nuevoId(): string;
  /** Token opaco de 256 bits que se entrega a quien inicia el registro. */
  nuevoToken(): string;
  hashToken(token: string): string;
  /** Código numérico de 6 dígitos con azar criptográfico. */
  nuevoCodigo(): string;
  /** HMAC del código con la pimienta del servidor, ligado al registro. */
  firmarCodigo(registroId: string, codigo: string): string;
}

export const HASHER_CLAVE = Symbol('HasherClave');
export const SECRETOS_REGISTRO = Symbol('SecretosRegistro');
