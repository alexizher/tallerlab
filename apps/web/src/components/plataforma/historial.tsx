import type { IntervencionPanel } from '@tallerlab/contracts';
import { ACCIONES } from './acciones';
import { FECHA } from './comun';

const CAMPOS: Readonly<Record<string, string>> = {
  acceso: 'Acceso',
  activa: 'Activa',
  ajustesPlan: 'Ajustes',
  bahias: 'Bahías',
  dias: 'Días de prueba',
  direccion: 'Dirección',
  estado: 'Estado',
  exentoCobro: 'Gratuidad',
  funciones: 'Funciones',
  gratisHasta: 'Gratis hasta',
  horario: 'Horario',
  logo: 'Logo',
  modoAcceso: 'Modo de acceso',
  nombre: 'Nombre',
  plan: 'Plan',
  planSiguiente: 'Plan siguiente',
  precioMensualCop: 'Precio mensual',
  precioMensualEspecialCop: 'Precio especial',
  precioManoObra: 'Mano de obra',
  pruebaHasta: 'Fin de la prueba',
  rol: 'Rol',
  usuarios: 'Usuarios',
  whatsappMes: 'WhatsApp al mes',
};

/** Quién cambió qué, con los valores anteriores y nuevos. */
export function Historial({
  intervenciones,
}: {
  readonly intervenciones: readonly IntervencionPanel[];
}) {
  return (
    <ul className="divide-y text-sm">
      {intervenciones.map(({ id, accion, actor, motivo, fecha, cambios }) => (
        <li className="space-y-1 py-2" key={id}>
          <p className="font-medium">{ACCIONES[accion] ?? accion}</p>
          {motivo && <p>{motivo}</p>}
          {cambios.length > 0 && (
            <ul className="text-muted-foreground">
              {cambios.map(({ campo, antes, despues }) => (
                <li key={campo} className="break-words">
                  {CAMPOS[campo] ?? campo}: {antes ?? 'sin valor'} → {despues ?? 'sin valor'}
                </li>
              ))}
            </ul>
          )}
          <p className="text-muted-foreground">
            {FECHA(fecha)}
            {actor ? ` · ${actor}` : ''}
          </p>
        </li>
      ))}
    </ul>
  );
}
