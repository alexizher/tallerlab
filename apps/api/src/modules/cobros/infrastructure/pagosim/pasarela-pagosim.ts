import {
  ErrorPasarela,
  type NuevoClientePasarela,
  type PasarelaPago,
  type ResultadoPasarela,
  type SolicitudCobro,
} from '../../domain/pasarela-pago.js';
import {
  datosCliente,
  datosCobro,
  leerClienteId,
  leerRazon,
  leerTarjeta,
  leerToken,
  leerTransaccion,
  rechazoExplicito,
  resultadoSinDatos,
} from './formatos.js';

const RUTA_CONSULTA = '/restpagos/transaction/response.json';
const TIEMPO_MAXIMO_MS = 15_000;
const VIGENCIA_JWT_MS = 10 * 60_000;
/** La conexión no llegó a abrirse: PagoSim no recibió nada y repetir la llamada es seguro. */
const SIN_CONECTAR: ReadonlySet<string> = new Set([
  'EAI_AGAIN',
  'ENOTFOUND',
  'ECONNREFUSED',
  'UND_ERR_CONNECT_TIMEOUT',
]);

/** `fetch` guarda en `cause` el error de red. */
function codigoDeRed(error: unknown): string {
  const { name, cause } = error as { name?: string; cause?: { code?: unknown } };
  return typeof cause?.code === 'string' ? cause.code : (name ?? 'desconocido');
}

interface ConfiguracionPagoSim {
  /** Dirección base de la pasarela emulada, sin barra final. */
  readonly url: string;
  readonly llavePublica: string;
  readonly llavePrivada: string;
  readonly prueba: boolean;
  readonly urlConfirmacion: string;
}

export class PasarelaPagoSim implements PasarelaPago {
  private jwt: { valor: string; venceEn: number } | null = null;

  constructor(
    private readonly config: ConfiguracionPagoSim,
    private readonly hacerFetch: typeof fetch = fetch,
  ) {}

  /** Pide una sesión nueva: la guardada no demuestra que haya conexión. */
  async preparar(): Promise<void> {
    await this.iniciarSesion();
  }

  async crearCliente(cliente: NuevoClientePasarela) {
    const cuerpo = await this.post(
      '/payment/v1/customer/create',
      datosCliente(cliente, this.config.prueba),
    );
    if (rechazoExplicito(cuerpo))
      throw new ErrorPasarela('PagoSim rechazó el cliente', true, leerRazon(cuerpo));
    const clienteId = leerClienteId(cuerpo);
    if (!clienteId)
      throw new ErrorPasarela('PagoSim no devolvió el identificador del cliente', false);
    return { clienteId, ...leerTarjeta(cuerpo) };
  }

  async cobrar(solicitud: SolicitudCobro): Promise<ResultadoPasarela> {
    try {
      const respuesta = await this.post(
        '/payment/v1/charge/create',
        datosCobro(solicitud, this.config.urlConfirmacion, this.config.prueba),
      );
      return leerTransaccion(respuesta);
    } catch (error) {
      if (!(error instanceof ErrorPasarela)) throw error;
      return {
        ...resultadoSinDatos(error.definitivo ? 'FALLIDO' : 'DESCONOCIDO'),
        razon: error.razon,
      };
    }
  }

  async consultar(refPagoSim: string): Promise<ResultadoPasarela> {
    const query = new URLSearchParams({
      ref_pagosim: refPagoSim,
      public_key: this.config.llavePublica,
    });
    try {
      return leerTransaccion(
        await this.peticion(`${this.config.url}${RUTA_CONSULTA}?${query}`, { method: 'GET' }, true),
      );
    } catch (error) {
      if (!(error instanceof ErrorPasarela)) throw error;
      return resultadoSinDatos();
    }
  }

  private post(ruta: string, cuerpo: object): Promise<unknown> {
    return this.peticion(
      `${this.config.url}${ruta}`,
      { method: 'POST', body: JSON.stringify(cuerpo) },
      true,
    );
  }

  private async autenticar(): Promise<string> {
    if (this.jwt && this.jwt.venceEn > Date.now()) return this.jwt.valor;
    return this.iniciarSesion();
  }

  private async iniciarSesion(): Promise<string> {
    const respuesta = await this.peticion(
      `${this.config.url}/v1/auth/login`,
      {
        method: 'POST',
        body: JSON.stringify({
          public_key: this.config.llavePublica,
          private_key: this.config.llavePrivada,
        }),
      },
      false,
    );
    const valor = leerToken(respuesta);
    if (!valor) throw new ErrorPasarela('PagoSim no devolvió una sesión válida', false);
    this.jwt = { valor, venceEn: Date.now() + VIGENCIA_JWT_MS };
    return valor;
  }

  private async peticion(
    url: string,
    opciones: RequestInit,
    autenticada: boolean,
  ): Promise<unknown> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    if (autenticada) headers.Authorization = `Bearer ${await this.autenticar()}`;
    const respuesta = await this.conectar(url, {
      ...opciones,
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
    });
    if (autenticada && respuesta.status === 401) this.jwt = null;
    const cuerpo: unknown = await respuesta.json().catch(() => null);
    if (!respuesta.ok) {
      const definitivo =
        respuesta.status >= 400 &&
        respuesta.status < 500 &&
        ![408, 429].includes(respuesta.status) &&
        rechazoExplicito(cuerpo);
      throw new ErrorPasarela('PagoSim no aceptó la operación', definitivo, leerRazon(cuerpo));
    }
    if (cuerpo === null) throw new ErrorPasarela('PagoSim devolvió una respuesta ilegible', false);
    return cuerpo;
  }

  private async conectar(url: string, opciones: RequestInit, repetir = true): Promise<Response> {
    try {
      return await this.hacerFetch(url, opciones);
    } catch (error) {
      const codigo = codigoDeRed(error);
      if (repetir && SIN_CONECTAR.has(codigo)) return this.conectar(url, opciones, false);
      throw new ErrorPasarela(`PagoSim no respondió (${codigo})`, false);
    }
  }
}
