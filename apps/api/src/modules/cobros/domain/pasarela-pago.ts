export const PASARELA_PAGO = Symbol('PasarelaPago');

export interface DatosPagador {
  readonly nombre: string;
  readonly apellido: string;
  readonly email: string;
  readonly tipoDocumento: string;
  readonly documento: string;
}

export interface TarjetaEnPasarela {
  readonly marca: string | null;
  readonly ultimosCuatro: string | null;
}

export interface NuevoClientePasarela {
  readonly tokenTarjeta: string;
  readonly nombre: string;
  readonly email: string;
  readonly telefono?: string;
}

export interface SolicitudCobro extends DatosPagador {
  readonly tokenTarjeta: string;
  readonly clienteId: string;
  readonly valorCop: number;
  readonly bill: string;
  readonly descripcion: string;
  readonly ip: string;
  readonly tallerId: string;
  readonly cobroId: string;
  readonly urlRespuesta: string;
}

export interface ResultadoPasarela {
  readonly razon?: string | null;
  readonly estado: 'APROBADO' | 'PENDIENTE' | 'RECHAZADO' | 'FALLIDO' | 'DESCONOCIDO';
  readonly refPagoSim: string | null;
  readonly transaccionId: string | null;
  readonly bill: string | null;
  readonly monto: string | null;
  readonly moneda: string | null;
  readonly prueba: boolean | null;
}

export interface PasarelaPago {
  crearCliente(datos: NuevoClientePasarela): Promise<TarjetaEnPasarela & { clienteId: string }>;
  agregarTarjeta(clienteId: string, tokenTarjeta: string): Promise<TarjetaEnPasarela>;
  cobrar(solicitud: SolicitudCobro): Promise<ResultadoPasarela>;
  consultar(refPagoSim: string): Promise<ResultadoPasarela>;
}

/** Un fallo incierto no autoriza un nuevo intento de cobro. */
export class ErrorPasarela extends Error {
  constructor(
    mensaje: string,
    readonly definitivo: boolean,
    readonly razon: string | null = null,
  ) {
    super(mensaje);
  }
}
