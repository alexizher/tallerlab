import type {
  NuevoClientePasarela,
  ResultadoPasarela,
  SolicitudCobro,
  TarjetaEnPasarela,
} from '../../domain/pasarela-pago.js';

type Objeto = Record<string, unknown>;
const esObjeto = (valor: unknown): valor is Objeto =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor);

function texto(valor: unknown): string | null {
  if (typeof valor === 'number' && Number.isFinite(valor)) return String(valor);
  return typeof valor === 'string' ? valor.trim() || null : null;
}

function datos(cuerpo: unknown): Objeto {
  if (!esObjeto(cuerpo)) return {};
  const capa = cuerpo.data;
  if (!esObjeto(capa)) return cuerpo;
  return esObjeto(capa.data) ? capa.data : capa;
}

export function datosCliente(cliente: NuevoClientePasarela, prueba: boolean) {
  return {
    token_card: cliente.tokenTarjeta,
    name: cliente.nombre,
    email: cliente.email,
    ...(cliente.telefono ? { phone: cliente.telefono } : {}),
    default: true,
    test: prueba ? 'TRUE' : 'FALSE',
  };
}

export function datosCobro(cobro: SolicitudCobro, urlConfirmacion: string, prueba: boolean) {
  const valor = String(cobro.valorCop);
  return {
    token_card: cobro.tokenTarjeta,
    customer_id: cobro.clienteId,
    doc_type: cobro.tipoDocumento,
    doc_number: cobro.documento,
    name: cobro.nombre,
    last_name: cobro.apellido,
    email: cobro.email,
    bill: cobro.bill,
    description: cobro.descripcion,
    value: valor,
    tax: '0',
    tax_base: valor,
    currency: 'COP',
    dues: '1',
    ip: cobro.ip,
    url_response: cobro.urlRespuesta,
    url_confirmation: urlConfirmacion,
    method_confirmation: 'POST',
    use_default_card_customer: true,
    extras: { extra1: cobro.tallerId, extra2: cobro.cobroId },
    test: prueba ? 'TRUE' : 'FALSE',
  };
}

export function rechazoExplicito(cuerpo: unknown): boolean {
  return esObjeto(cuerpo) && (cuerpo.success === false || cuerpo.status === false);
}

export function leerToken(cuerpo: unknown): string | null {
  if (!esObjeto(cuerpo)) return null;
  return texto(cuerpo.bearer_token) ?? texto(cuerpo.token);
}

export function leerClienteId(cuerpo: unknown): string | null {
  const d = datos(cuerpo);
  return texto(d.customerId) ?? texto(d.customer_id) ?? texto(d.id_customer) ?? texto(d.id);
}

function buscarTarjeta(
  valor: unknown,
  profundidad = 0,
): { franchise: string | null; mask: string | null } | null {
  if (profundidad > 5 || (!esObjeto(valor) && !Array.isArray(valor))) return null;
  if (esObjeto(valor)) {
    const franchise = texto(valor.franchise) ?? texto(valor.franquicia);
    const mask = texto(valor.mask) ?? texto(valor.number);
    if (franchise || mask) return { franchise, mask };
  }
  for (const hijo of Object.values(valor)) {
    const tarjeta = buscarTarjeta(hijo, profundidad + 1);
    if (tarjeta) return tarjeta;
  }
  return null;
}

export function leerTarjeta(cuerpo: unknown): TarjetaEnPasarela {
  const tarjeta = buscarTarjeta(cuerpo);
  const digitos = tarjeta?.mask?.replace(/\D/g, '') ?? '';
  return {
    marca: tarjeta?.franchise?.slice(0, 30) ?? null,
    ultimosCuatro: digitos.length >= 4 ? digitos.slice(-4) : null,
  };
}

export function tarjetaPredeterminada(cuerpo: unknown): { franchise: string; mask: string } | null {
  const tarjeta = buscarTarjeta(cuerpo);
  return tarjeta?.franchise && tarjeta.mask
    ? { franchise: tarjeta.franchise, mask: tarjeta.mask }
    : null;
}

const ESTADOS: Readonly<Record<string, ResultadoPasarela['estado']>> = {
  '1': 'APROBADO',
  '2': 'RECHAZADO',
  '3': 'PENDIENTE',
  '4': 'FALLIDO',
  '7': 'PENDIENTE',
  '9': 'FALLIDO',
  '10': 'FALLIDO',
  '11': 'FALLIDO',
};

const ESTADOS_TEXTO: Readonly<Record<string, ResultadoPasarela['estado']>> = {
  aceptada: 'APROBADO',
  aprobado: 'APROBADO',
  rechazada: 'RECHAZADO',
  rechazado: 'RECHAZADO',
  pendiente: 'PENDIENTE',
  fallida: 'FALLIDO',
  fallido: 'FALLIDO',
};

export const resultadoSinDatos = (
  estado: 'DESCONOCIDO' | 'FALLIDO' = 'DESCONOCIDO',
): ResultadoPasarela => ({
  estado,
  refPagoSim: null,
  transaccionId: null,
  bill: null,
  monto: null,
  moneda: null,
  prueba: null,
});

function modoPrueba(valor: unknown): boolean | null {
  const modo = (typeof valor === 'boolean' ? String(valor) : texto(valor))?.toLowerCase();
  if (modo === 'true' || modo === '1') return true;
  if (modo === 'false' || modo === '0') return false;
  return null;
}

const MAX_RAZON = 500;

/** Texto del proveedor que va a un correo: sin controles, sin tarjetas ni correos. */
export function leerRazon(cuerpo: unknown): string | null {
  const d = datos(cuerpo);
  const bruto =
    texto(d.x_response_reason_text) ?? texto(d.response_reason_text) ?? texto(d.respuesta);
  if (!bruto) return null;
  const limpio = bruto
    .replace(/[\p{Cc}\u2028\u2029]+/gu, ' ')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[correo]')
    .replace(/\d(?:[ -]?\d){12,18}/g, '[número]')
    .trim();
  return Array.from(limpio).slice(0, MAX_RAZON).join('') || null;
}

export function leerTransaccion(cuerpo: unknown): ResultadoPasarela {
  const d = datos(cuerpo);
  const codigo =
    texto(d.x_cod_transaction_state) ??
    texto(d.cod_transaction_state) ??
    texto(d.cod_respuesta) ??
    texto(d.x_cod_response);
  const respuesta = texto(d.x_response) ?? texto(d.x_transaction_state);
  const estadoTexto = respuesta
    ?.normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
  const estado =
    (codigo && Object.hasOwn(ESTADOS, codigo) ? ESTADOS[codigo] : undefined) ??
    (estadoTexto && Object.hasOwn(ESTADOS_TEXTO, estadoTexto)
      ? ESTADOS_TEXTO[estadoTexto]
      : undefined) ??
    'DESCONOCIDO';
  const refPagoSim = texto(d.x_ref_pagosim) ?? texto(d.ref_pagosim);
  const transaccionId =
    texto(d.x_transaction_id) ?? texto(d.transactionID) ?? texto(d.transaction_id);
  return {
    estado: estado === 'APROBADO' && (!refPagoSim || !transaccionId) ? 'DESCONOCIDO' : estado,
    refPagoSim,
    transaccionId,
    bill: texto(d.x_id_invoice) ?? texto(d.factura) ?? texto(d.x_id_factura) ?? texto(d.bill),
    monto: texto(d.x_amount) ?? texto(d.amount) ?? texto(d.value),
    moneda: texto(d.x_currency_code) ?? texto(d.currency),
    razon: leerRazon(cuerpo),
    prueba: modoPrueba(d.x_test_request ?? d.test_request),
  };
}
