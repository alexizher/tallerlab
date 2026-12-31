import {
  ajustesPlan,
  type AjustesPlan,
  cambiarPlanCatalogo,
  type CambiarPlanCatalogo,
  funcionPlan,
  limitesPlan,
  type LimitesPlan,
} from '@tallerlab/contracts';

/** Número escrito, null si se marcó "sin tope" y undefined si el campo quedó vacío. */
function leerTope(f: FormData, campo: string): number | null | undefined {
  if (f.get(`${campo}SinTope`) === 'on') return null;
  return leerNumero(f, campo);
}

function leerNumero(f: FormData, campo: string): number | undefined {
  const valor = f.get(campo);
  return typeof valor === 'string' && valor !== '' ? Number(valor) : undefined;
}

/** Ajustes de un taller: lo vacío se hereda del plan. Null si algún valor no es válido. */
export function leerAjustes(f: FormData): AjustesPlan | null {
  const [usuarios, bahias] = [leerTope(f, 'usuarios'), leerTope(f, 'bahias')];
  const whatsappMes = leerNumero(f, 'whatsappMes');
  const funciones = Object.fromEntries(
    funcionPlan.options.flatMap((funcion) => {
      const valor = f.get(funcion);
      return valor === 'si' || valor === 'no' ? [[funcion, valor === 'si']] : [];
    }),
  );
  const ajustes = ajustesPlan.safeParse({
    ...(usuarios === undefined ? {} : { usuarios }),
    ...(bahias === undefined ? {} : { bahias }),
    ...(whatsappMes === undefined ? {} : { whatsappMes }),
    ...(Object.keys(funciones).length === 0 ? {} : { funciones }),
  });
  return ajustes.success ? ajustes.data : null;
}

/** Lo que incluye un plan completo: nada se hereda. Null si algún valor no es válido. */
export function leerLimites(f: FormData): LimitesPlan | null {
  const limites = limitesPlan.safeParse({
    usuarios: leerTope(f, 'usuarios'),
    bahias: leerTope(f, 'bahias'),
    whatsappMes: leerNumero(f, 'whatsappMes'),
    funciones: funcionPlan.options.filter((funcion) => f.get(funcion) === 'on'),
  });
  return limites.success ? limites.data : null;
}

export function leerPlan(f: FormData): CambiarPlanCatalogo | null {
  const plan = cambiarPlanCatalogo.safeParse({
    nombre: f.get('nombre'),
    precioMensualCop: leerNumero(f, 'precioMensualCop'),
    ...leerLimites(f),
    motivo: f.get('motivo'),
  });
  return plan.success ? plan.data : null;
}
