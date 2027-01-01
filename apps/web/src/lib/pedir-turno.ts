import type { VitrinaTaller } from '@tallerlab/contracts';
import { enlaceWhatsapp } from './celular';

export function mensajeTurno(placa: string, motivo: string): string {
  const vehiculo = placa.trim() ? ` para el vehículo ${placa.trim().toUpperCase()}` : '';
  const falla = motivo.trim().replace(/\.+$/, '');
  return `Hola, quiero un turno${vehiculo}.${falla ? ` ${falla}.` : ''}`;
}

/** Por dónde escribirle al taller: WhatsApp y, si no lo tiene, su correo. */
export function contactoTurno(
  taller: Pick<VitrinaTaller, 'whatsapp' | 'correoContacto'>,
  mensaje: string,
): { readonly medio: 'WhatsApp' | 'correo'; readonly url: string } | null {
  if (taller.whatsapp) return { medio: 'WhatsApp', url: enlaceWhatsapp(taller.whatsapp, mensaje) };
  if (taller.correoContacto)
    return {
      medio: 'correo',
      url: `mailto:${taller.correoContacto}?subject=${encodeURIComponent('Quiero un turno')}&body=${encodeURIComponent(mensaje)}`,
    };
  return null;
}
