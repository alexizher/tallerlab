/** Meta no cobra lo que se envía dentro de las 24 h siguientes al último mensaje del cliente. */
export const VENTANA_WHATSAPP_MS = 24 * 60 * 60 * 1000;

/** Especificación VentanaWhatsAppAbierta. */
export function ventanaWhatsAppAbierta(ultimoMensajeCliente: Date | null, ahora: Date): boolean {
  if (!ultimoMensajeCliente) return false;
  const transcurrido = ahora.getTime() - ultimoMensajeCliente.getTime();
  return transcurrido >= 0 && transcurrido < VENTANA_WHATSAPP_MS;
}
