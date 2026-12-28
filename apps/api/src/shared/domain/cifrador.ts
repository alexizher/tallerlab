/** Protección de datos personales en reposo. */
export interface Cifrador {
  cifrar(texto: string): string;
  descifrar(cifrado: string): string;
  /** Huella estable de un celular para buscarlo sin descifrar (últimos 10 dígitos). */
  huellaTelefono(telefono: string): string;
}

export const CIFRADOR = Symbol('Cifrador');
