import {
  type CrearPaquete,
  type Horario,
  type PasoTaller,
  PASOS_TALLER,
  type PrimerosPasos,
  type VehiculosAtendidos,
} from '@tallerlab/contracts';

/** Lo que atiende la mayoría de los talleres: se propone, y el taller lo confirma o lo cambia. */
export const HORARIO_SUGERIDO: Horario = Array.from({ length: 7 }, (_, dia) =>
  dia === 0
    ? { dia, cerrado: true as const }
    : { dia, abre: '08:00', cierra: dia === 6 ? '13:00' : '18:00' },
);

export const NOMBRE_PASO: Readonly<Record<PasoTaller, string>> = {
  MOTO: 'Recibir el primer vehículo',
  ENLACE: 'Enviar el enlace al cliente',
  HORARIO: 'Horario y puestos',
  SERVICIOS: 'Servicios y precios',
  PAGO: 'Cómo te pagan',
  EQUIPO: 'Tu equipo',
};

export const DURACION_PASO: Readonly<Record<PasoTaller, string>> = {
  MOTO: '2 min',
  ENLACE: '1 toque',
  HORARIO: '1 toque',
  SERVICIOS: '2 min',
  PAGO: '1 min',
  EQUIPO: '1 min',
};

export function pasosPendientes({
  hechos,
  omitidos,
}: Pick<PrimerosPasos, 'hechos' | 'omitidos'>): PasoTaller[] {
  return PASOS_TALLER.filter((p) => !hechos.includes(p) && !omitidos.includes(p));
}

/** El escogido; cuando ya se hizo, el pendiente que sigue. Sin escoger, el primero que falta. */
export function pasoActual(
  pendientes: readonly PasoTaller[],
  escogido: PasoTaller | null,
): PasoTaller | null {
  const desde = escogido ? PASOS_TALLER.indexOf(escogido) : 0;
  return pendientes.find((p) => PASOS_TALLER.indexOf(p) >= desde) ?? pendientes[0] ?? null;
}

/** "Ahora no": el pendiente que sigue; después del último vuelve al primero. */
export function siguientePaso(
  pendientes: readonly PasoTaller[],
  actual: PasoTaller,
): PasoTaller | null {
  const i = pendientes.indexOf(actual);
  return pendientes[(i + 1) % pendientes.length] ?? null;
}

type ServicioInicial = Pick<CrearPaquete, 'nombre' | 'descripcion' | 'minutosEstimados'>;

const ACEITE: ServicioInicial = {
  nombre: 'Cambio de aceite',
  descripcion: 'Aceite de motor y revisión del filtro.',
  minutosEstimados: 30,
};
const FRENOS: ServicioInicial = {
  nombre: 'Frenos',
  descripcion: 'Revisión, limpieza y cambio de pastillas o bandas.',
  minutosEstimados: 60,
};
const KIT: ServicioInicial = {
  nombre: 'Kit de arrastre',
  descripcion: 'Cambio de cadena, piñón y corona.',
  minutosEstimados: 90,
};
const REVISION: ServicioInicial = {
  nombre: 'Revisión general',
  descripcion: 'Frenos, luces, llantas, fluidos y ajustes.',
  minutosEstimados: 60,
};

/** Servicios ya escritos: al taller solo le falta el precio de la mano de obra. */
export function serviciosIniciales(vehiculos: VehiculosAtendidos): readonly ServicioInicial[] {
  return vehiculos === 'CARROS'
    ? [ACEITE, FRENOS, REVISION]
    : [
        ACEITE,
        FRENOS,
        // Los carros no llevan kit de arrastre: donde entran los dos, el nombre lo aclara.
        vehiculos === 'AMBOS' ? { ...KIT, nombre: 'Kit de arrastre (motos)' } : KIT,
        REVISION,
      ];
}

/** "20.000" o "$ 20000" en pesos; null si no hay números. */
export function leerPesos(texto: string): number | null {
  const digitos = texto.replace(/\D/g, '');
  return digitos ? Number(digitos) : null;
}
