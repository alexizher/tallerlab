/** Deja un celular colombiano en 10 dígitos aunque venga con espacios, guiones o +57. */
export function normalizarCelular(texto: string): string {
  const digitos = texto.replace(/\D/g, '');
  return digitos.length === 12 && digitos.startsWith('57') ? digitos.slice(2) : digitos;
}

export function enlaceWhatsapp(celular: string, mensaje: string): string {
  return `https://wa.me/57${normalizarCelular(celular)}?text=${encodeURIComponent(mensaje)}`;
}
