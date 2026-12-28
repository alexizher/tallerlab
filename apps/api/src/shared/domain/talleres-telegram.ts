export interface TallerParaReservar {
  readonly slug: string;
  readonly nombre: string;
  readonly direccion: string | null;
  /** Página de reservas en el subdominio del taller: eso fija a qué taller va la cita. */
  readonly urlReservas: string;
}

export interface TallerCercano extends TallerParaReservar {
  readonly km: number;
}

export interface Ubicacion {
  readonly latitud: number;
  readonly longitud: number;
}

/** Taller donde la persona es cliente. Los suspendidos no aparecen. */
export interface TallerDeCuenta {
  readonly tallerId: string;
  readonly nombre: string;
  readonly url: string;
  readonly soloLectura: boolean;
}

export interface CuentaTelegram {
  readonly usuarioId: string;
  /** False en el personal sin ficha de cliente. Un taller suspendido no la quita. */
  readonly esCliente: boolean;
  readonly talleres: readonly TallerDeCuenta[];
}

/** Con qué se busca a un cliente: `valor` ya viene normalizado. */
export interface DatoCliente {
  readonly tipo: 'correo' | 'placa';
  readonly valor: string;
}

export interface ClienteConCorreo {
  readonly usuarioId: string;
  /** Uno de los talleres donde es cliente. */
  readonly tallerId: string;
  readonly correo: string;
}

/** Talleres que el bot puede ofrecer. Suspendidos y en solo lectura no aparecen. */
export interface TalleresTelegram {
  porSlug(slug: string): Promise<TallerParaReservar | null>;
  /** Talleres cuyo nombre trae todas esas palabras, sin mirar tildes ni mayúsculas. */
  porNombre(nombre: string, maximo: number): Promise<readonly TallerParaReservar[]>;
  /** Talleres donde la cuenta vinculada a ese chat es cliente o trabaja. */
  delChat(chatId: string): Promise<readonly TallerParaReservar[]>;
  /** La cuenta vinculada a ese chat, o null si no hay. */
  cuentaDelChat(chatId: string): Promise<CuentaTelegram | null>;
  /** Cuentas activas con ese correo, o dueñas de esa placa en algún taller. Una vez cada una. */
  clientesPor(dato: DatoCliente): Promise<readonly ClienteConCorreo[]>;
  /** Talleres que marcaron su ubicación, del más cercano al más lejano. */
  cercanos(desde: Ubicacion, radioKm: number): Promise<readonly TallerCercano[]>;
  slugDe(tallerId: string): Promise<string>;
}

export const TALLERES_TELEGRAM = Symbol('TalleresTelegram');
