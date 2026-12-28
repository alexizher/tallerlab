/** Usa la capacidad real del navegador, aunque el taller haya configurado VAPID. */
export function necesitaAyudaAvisos(
  push: 'no-disponible' | 'inactivo' | 'activo' | 'bloqueado',
  whatsapp: string | null,
): boolean {
  return (push === 'no-disponible' || push === 'bloqueado') && !whatsapp;
}
