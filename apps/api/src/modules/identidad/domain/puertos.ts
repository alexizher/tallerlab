import type { RolMembresia } from '@tallerlab/contracts';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';

export {
  ENVIADOR_CORREO,
  type EnviadorCorreo,
  RELOJ,
  type Reloj,
} from '../../../shared/domain/index.js';
import type { CodigoOtp } from './codigo-otp.js';
import type { DatosEnlaceClave } from './enlace-clave.js';
import type { DatosRefreshToken } from './refresh-token.js';

export interface UsuarioIdentidad {
  readonly id: string;
  readonly email: string | null;
  readonly nombre: string | null;
  readonly hashPassword: string | null;
  readonly activo: boolean;
  /** Soporte de la plataforma: no cuenta como personal del taller. */
  readonly superadmin: boolean;
}

/** Lo que une una cuenta con un taller: soporte, membresía o ficha de cliente. */
export interface VinculoTaller {
  readonly superadmin: boolean;
  readonly rolMembresia: RolMembresia | null;
  readonly membresiaActiva: boolean;
  readonly esCliente: boolean;
}

export type PersonalDelTaller = UsuarioIdentidad & { readonly rol: RolMembresia };

export interface UsuarioRepositorio {
  buscarPorEmail(email: string): Promise<UsuarioIdentidad | null>;
  buscarPorId(id: string): Promise<UsuarioIdentidad | null>;
  /** null si la cuenta no existe. */
  vinculoEnTaller(usuarioId: string, tallerId: string): Promise<VinculoTaller | null>;
  /** Tiene una membresía activa en algún taller o es el superadmin. */
  esPersonalEnAlgunTaller(usuarioId: string): Promise<boolean>;
  crearCliente(datos: {
    tallerId: string;
    email: string;
    nombre: string;
    aceptaTratamientoEn: Date;
  }): Promise<string>;
  /** Suma la ficha de cliente del taller a una cuenta que ya existe. */
  agregarCliente(datos: {
    usuarioId: string;
    tallerId: string;
    nombre: string;
    aceptaTratamientoEn: Date;
  }): Promise<void>;
  crearSuperadmin(datos: { email: string; hashPassword: string }): Promise<string>;
  marcarSuperadmin(id: string): Promise<void>;
  /** El superadmin de soporte, si existe. */
  buscarSuperadmin(): Promise<UsuarioIdentidad | null>;
  cambiarRol(usuarioId: string, tallerId: string, rol: RolMembresia): Promise<void>;
  cambiarEmail(id: string, email: string): Promise<void>;
  /** Personal sin contraseña: la pone con el enlace que le llega al correo. */
  invitarPersonal(datos: {
    tallerId: string;
    email: string;
    nombre: string;
    rol: RolMembresia;
  }): Promise<string>;
  /** Quienes tienen membresía en el taller, por nombre. */
  listarPersonal(tallerId: string): Promise<readonly PersonalDelTaller[]>;
  /** Personal activo del taller, sin contar al superadmin: es lo que cuenta el plan. */
  contarPersonalActivo(tallerId: string): Promise<number>;
  cambiarActivo(id: string, tallerId: string, activo: boolean, ahora: Date): Promise<boolean>;
  definirClave(id: string, hashPassword: string): Promise<void>;
}

export interface EnlaceClaveRepositorio {
  /** Crea un enlace nuevo y borra los que el usuario no alcanzó a usar. */
  reemplazar(datos: { usuarioId: string; hash: string; expiraEn: Date }): Promise<void>;
  buscarPorHash(hash: string): Promise<DatosEnlaceClave | null>;
  /** Marca el enlace como usado solo si nadie lo usó antes. Devuelve si lo logró. */
  marcarUsado(id: string, ahora: Date): Promise<boolean>;
  /** Borra los enlaces que el usuario no alcanzó a usar. */
  anularPendientes(usuarioId: string): Promise<void>;
}

export interface CodigoOtpRepositorio {
  /** Código y enlace comparten caducidad, revocación y consumo. */
  reemplazar(datos: {
    usuarioId: string;
    hash: string;
    enlaceHash?: string;
    expiraEn: Date;
  }): Promise<void>;
  ultimoVigente(usuarioId: string): Promise<CodigoOtp | null>;
  porEnlaceHash(hash: string): Promise<CodigoOtp | null>;
  /**
   * Guarda el intento solo si nadie más intentó con el mismo código entretanto
   * (intentos sigue en `intentosAntes`). Devuelve si lo logró.
   */
  guardar(codigo: CodigoOtp, intentosAntes: number): Promise<boolean>;
}

export interface RefreshTokenRepositorio {
  /** Si ya hay un token con ese hash, lo deja como está. */
  crear(datos: {
    usuarioId: string;
    tallerId: string;
    familia: string;
    hash: string;
    expiraEn: Date;
  }): Promise<void>;
  buscarPorHash(hash: string): Promise<DatosRefreshToken | null>;
  /** Marca el token como usado solo si nadie lo usó antes. Devuelve si lo logró. */
  marcarUsado(id: string, ahora: Date): Promise<boolean>;
  revocarFamilia(familia: string, ahora: Date): Promise<void>;
  /** Cierra las sesiones por taller si se indica uno, o todas si cambia la contraseña. */
  revocarDelUsuario(usuarioId: string, ahora: Date, tallerId?: string): Promise<void>;
}

export interface HasherContrasena {
  hash(contrasena: string): Promise<string>;
  verificar(hash: string, contrasena: string): Promise<boolean>;
}

export interface Secretos {
  /** Código numérico de 6 dígitos con azar criptográfico. */
  nuevoCodigoOtp(): string;
  /** HMAC del código con la pimienta del servidor, ligado al usuario. */
  firmarOtp(usuarioId: string, codigo: string): string;
  /** Token opaco aleatorio para la cookie de sesión. */
  nuevoRefreshToken(): string;
  /** El token que reemplaza a otro. Siempre el mismo, y solo el servidor puede calcularlo. */
  sucesorRefreshToken(token: string): string;
  hashRefreshToken(token: string): string;
  nuevoId(): string;
}

export interface EmisorTokenAcceso {
  firmar(usuario: UsuarioAutenticado): Promise<string>;
}

export const USUARIO_REPOSITORIO = Symbol('UsuarioRepositorio');
export interface DireccionesApp {
  /** Página donde el personal pone su contraseña con el token del correo. */
  definirClave(token: string): Promise<string>;
  /** La misma página para el panel de plataforma, en el dominio raíz. */
  definirClavePanel(token: string): string;
  acceso(token: string): Promise<string>;
}

/** Nombre con el que el taller se presenta al cliente en los correos. */
export interface NombreTaller {
  nombreTaller(): Promise<string>;
}

export const NOMBRE_TALLER = Symbol('NombreTaller');
export const DIRECCIONES_APP = Symbol('DireccionesApp');
export const ENLACE_CLAVE_REPOSITORIO = Symbol('EnlaceClaveRepositorio');
export const CODIGO_OTP_REPOSITORIO = Symbol('CodigoOtpRepositorio');
export const REFRESH_TOKEN_REPOSITORIO = Symbol('RefreshTokenRepositorio');
export const HASHER_CONTRASENA = Symbol('HasherContrasena');
export const SECRETOS = Symbol('Secretos');
export const EMISOR_TOKEN_ACCESO = Symbol('EmisorTokenAcceso');

export { REGISTRO_AUDITORIA, type RegistroAuditoria } from '../../../shared/domain/auditoria.js';
