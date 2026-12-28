import type { IntervencionPanel } from '@tallerlab/contracts';

/** Prefijo de las acciones de plataforma en la auditoría. */
export const PREFIJO_PLATAFORMA = 'PLATAFORMA_';

const LARGO_MAXIMO = 300;
/** Campos donde null quiere decir "sin tope" y no "sin valor". */
const TOPES = new Set(['usuarios', 'bahias']);

type Registro = Readonly<Record<string, unknown>>;

const esRegistro = (valor: unknown): valor is Registro =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor);

function texto(campo: string, valor: unknown): string | null {
  if (valor === undefined) return null;
  if (valor === null) return TOPES.has(campo) ? 'Ilimitado' : null;
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  if (Array.isArray(valor) && valor.every((v) => typeof v === 'string')) {
    return valor.length === 0 ? 'Ninguna' : valor.join(', ');
  }
  const completo = typeof valor === 'object' ? JSON.stringify(valor) : String(valor);
  return completo.length > LARGO_MAXIMO ? `${completo.slice(0, LARGO_MAXIMO)}…` : completo;
}

/** Campos que cambiaron entre dos registros; los anidados se comparan uno por uno. */
export function compararValores(antes: unknown, despues: unknown): IntervencionPanel['cambios'] {
  const previo = esRegistro(antes) ? antes : {};
  const nuevo = esRegistro(despues) ? despues : {};
  return [...new Set([...Object.keys(previo), ...Object.keys(nuevo)])].flatMap((campo) => {
    const [a, d] = [previo[campo], nuevo[campo]];
    if (JSON.stringify(a) === JSON.stringify(d)) return [];
    if (esRegistro(a) || esRegistro(d)) return compararValores(a, d);
    return [{ campo, antes: texto(campo, a), despues: texto(campo, d) }];
  });
}

interface FilaAuditoria {
  readonly id: string;
  readonly accion: string;
  readonly creadoEn: Date;
  readonly datos: unknown;
  readonly usuario: { readonly email: string | null } | null;
}

export function aIntervencion(fila: FilaAuditoria): IntervencionPanel {
  const datos = esRegistro(fila.datos) ? fila.datos : {};
  return {
    id: fila.id,
    accion: fila.accion.slice(PREFIJO_PLATAFORMA.length),
    fecha: fila.creadoEn.toISOString(),
    actor: fila.usuario?.email ?? null,
    motivo: typeof datos['motivo'] === 'string' ? datos['motivo'] : null,
    cambios: compararValores(datos['antes'], datos['despues']),
  };
}
