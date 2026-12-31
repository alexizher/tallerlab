import type { CambioAnotado, FotosInstalacion, ProcedenciaRepuesto } from '@tallerlab/contracts';
import type { ModeloSugerido } from '@tallerlab/contracts';
import type { ExportacionCliente, OrdenDelCliente, VistaPublicaMoto } from '@tallerlab/contracts';
import type { AvisosVista, ClienteVista } from './cliente.js';
import type { DatosMoto } from './datos-moto.js';
import type { RepuestoConGarantia, TrabajoEntregado } from './garantias.js';
import type { MotoVista } from './moto.js';

export interface MotoRepositorio {
  buscarPorId(id: string): Promise<MotoVista | null>;
  listarPorCliente(clienteId: string): Promise<readonly MotoVista[]>;
  existePlaca(placa: string): Promise<boolean>;
  /** Para el personal: moto por placa con el nombre de su dueño. */
  buscarPorPlaca(placa: string): Promise<(MotoVista & { cliente: string }) | null>;
  /** Lanza PlacaDuplicadaError si otra moto ganó la placa entre la revisión y el guardado. */
  crear(
    datos: DatosMoto & { clienteId: string; placa: string; kmActualEn: Date },
  ): Promise<MotoVista>;
  actualizar(id: string, cambios: Partial<DatosMoto> & { kmActualEn?: Date }): Promise<MotoVista>;
  /** Tiene reservas u órdenes: no se puede borrar sin perder historial. */
  tieneHistorial(id: string): Promise<boolean>;
  eliminar(id: string): Promise<void>;
  /** Pasa la moto, con su historial, a otro cliente y le quita el enlace del dueño anterior. */
  cambiarDueno(id: string, clienteId: string): Promise<MotoVista>;
}

export interface ClienteRepositorio {
  buscarPorUsuario(usuarioId: string): Promise<ClienteVista | null>;
  buscarPorId(id: string): Promise<ClienteVista | null>;
  /** El correo ya está vinculado a este taller, como cliente o como personal. */
  existeEmail(email: string): Promise<boolean>;
  /** Recibe la huella HMAC del celular, nunca el número. */
  existeTelefono(huella: string): Promise<boolean>;
  /** Crea la ficha del taller; reutiliza la cuenta si el correo ya la tiene. */
  crearConUsuario(datos: {
    email: string | null;
    nombre: string;
    telefonoCifrado: string | null;
    telefonoBusqueda: string | null;
    documentoCifrado: string | null;
    aceptaTratamientoEn: Date;
  }): Promise<ClienteVista>;
  actualizar(
    id: string,
    cambios: {
      nombre?: string;
      telefonoCifrado?: string;
      telefonoBusqueda?: string;
      documentoCifrado?: string | null;
      email?: string | null;
    },
  ): Promise<ClienteVista>;
  /** Cliente dueño de ese celular (huella HMAC) o null. */
  idConTelefono(huella: string): Promise<string | null>;
  /** Cliente cuyo usuario tiene ese correo, o null. */
  idConEmail(email: string): Promise<string | null>;
  cambiarAvisos(id: string, avisos: AvisosVista): Promise<ClienteVista>;
  /** Guarda la fecha de la primera solicitud y la deja en auditoría; repetirla no la cambia. */
  solicitarBorrado(id: string, en: Date): Promise<ClienteVista>;
}

export interface RepuestoInstaladoVista extends RepuestoConGarantia {
  readonly procedencia?: ProcedenciaRepuesto;
  readonly marca: string | null;
  readonly kmInstalacion: number;
  readonly proximoCambio?: string | null;
  readonly instalacion?: FotosInstalacion | null;
}

export interface HistorialClienteRepositorio {
  motos(clienteId: string): Promise<ExportacionCliente['motos']>;
  reservas(clienteId: string): Promise<ExportacionCliente['reservas']>;
  ordenes(clienteId: string): Promise<OrdenDelCliente[]>;
  instalados(clienteId: string): Promise<RepuestoInstaladoVista[]>;
  /** Repuestos instalados y órdenes entregadas de una sola moto. */
  /** Piezas puestas que se cambian por kilometraje y nadie ha reemplazado. */
  cambiosDeMoto(motoId: string): Promise<CambioAnotado[]>;
  garantiasDeMoto(motoId: string): Promise<{
    repuestos: (RepuestoConGarantia & { ordenNumero: number })[];
    entregas: TrabajoEntregado[];
  }>;
  notificaciones(usuarioId: string): Promise<ExportacionCliente['notificaciones']>;
}

export const HISTORIAL_CLIENTE = Symbol('HistorialCliente');
export const MOTO_REPOSITORIO = Symbol('MotoRepositorio');
export const CLIENTE_REPOSITORIO = Symbol('ClienteRepositorio');

export class PlacaDuplicadaError extends Error {
  constructor() {
    super('Ya hay un vehículo registrado con esa placa');
    this.name = 'PlacaDuplicadaError';
  }
}

/** Datos del directorio tal como están guardados: contacto cifrado. */
export interface ClienteDirectorio {
  readonly id: string;
  readonly nombre: string;
  readonly email: string | null;
  readonly telefonoCifrado: string | null;
  readonly documentoCifrado: string | null;
  readonly placas: readonly string[];
  readonly ultimaVisita: Date | null;
  readonly totalGastado: number;
  readonly archivadoEn: Date | null;
  readonly esPersonal: boolean;
}

export interface FiltroDirectorio {
  readonly texto: string;
  readonly huellaTelefono: string | null;
  readonly archivados: boolean;
}

export interface DirectorioClientesRepositorio {
  /** Busca por nombre o placa (texto) y por huella del celular; como mucho `limite` filas. */
  buscar(filtro: FiltroDirectorio, limite: number, saltar?: number): Promise<ClienteDirectorio[]>;
  contar(filtro: FiltroDirectorio): Promise<number>;
  porId(id: string): Promise<ClienteDirectorio | null>;
}

export const DIRECTORIO_CLIENTES = Symbol('DirectorioClientes');

export interface ArchivoClientesRepositorio {
  archivar(clienteId: string, archivado: boolean, adminId: string): Promise<boolean>;
  eliminar(
    clienteId: string,
    adminId: string,
  ): Promise<'OK' | 'NO_EXISTE' | 'TIENE_MOTOS' | 'TIENE_COTIZACIONES' | 'ES_PERSONAL'>;
}
export const ARCHIVO_CLIENTES = Symbol('ArchivoClientes');

/** Enlace secreto por moto para que el dueño la vea sin cuenta. Solo se guarda su hash. */
export interface EnlacesMoto {
  /** Reemplaza el enlace de la moto: el anterior deja de servir. */
  guardarEnlace(motoId: string, token: string, venceEn: Date): Promise<void>;
  /** null si el token no existe, venció, fue revocado o es de otro taller. */
  vistaPorToken(token: string): Promise<VistaPublicaMoto | null>;
}
export const ENLACES_MOTO = Symbol('EnlacesMoto');

export interface SolicitudBorradoFila {
  readonly clienteId: string;
  readonly nombre: string;
  readonly email: string | null;
  readonly telefonoCifrado: string | null;
  readonly placas: readonly string[];
  readonly solicitadoEn: Date;
}

/** Solicitudes de borrado de datos que la administración aún no atiende. */
export interface SolicitudesBorradoRepositorio {
  pendientes(): Promise<SolicitudBorradoFila[]>;
  /**
   * Borra los datos personales y cierra el acceso del cliente. Conserva motos, órdenes y
   * pagos (obligación contable y garantías). Devuelve false si no había solicitud pendiente.
   */
  anonimizar(clienteId: string, adminId: string, en: Date): Promise<boolean>;
}
export const SOLICITUDES_BORRADO = Symbol('SolicitudesBorrado');

export interface CatalogoModelos {
  /** Modelos de la tabla de conocidos. */
  conocidos(): Promise<readonly ModeloSugerido[]>;
  /** Marca, modelo y cilindraje distintos de las motos ya registradas. */
  registrados(): Promise<readonly ModeloSugerido[]>;
}

export const CATALOGO_MODELOS = Symbol('CatalogoModelos');
