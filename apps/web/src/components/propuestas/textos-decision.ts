import { faltaPiezaDelCliente, type PropuestaRepuesto } from '@tallerlab/contracts';
import { formatoPesos } from '@/lib/formato';

/** Lo que confirma el dueño: un valor, o que trae él la pieza. */
export function textoAprobar(p: PropuestaRepuesto): string {
  if (p.procedencia !== 'TRAIDO_POR_CLIENTE')
    return `Aprobar ${formatoPesos(p.cantidad * p.precioUnitario)}`;
  return faltaPiezaDelCliente(p) ? 'Confirmo que lo traigo' : 'Aprobar la instalación';
}

/** Tras confirmar, y mientras la orden siga abierta, recuerda que el taller espera la pieza. */
export function textoAprobada(p: PropuestaRepuesto, cerrada = false): string {
  return !cerrada && faltaPiezaDelCliente(p)
    ? 'Confirmado. Entrega la pieza en el taller.'
    : 'Aprobado';
}
