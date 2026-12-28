import { hashDeTokenEnlace } from '../../domain/enlace.js';
import { ContextoTaller } from './contexto-taller.js';

/**
 * Filtro de la moto a la que da acceso un enlace público: solo el hash del token, sin
 * vencer y del taller del subdominio. Un enlace inválido, vencido, revocado o de otro taller
 * no encuentra moto, y quien llama no puede distinguir cuál de los casos fue.
 */
export function motoDelEnlace(token: string, ahora: Date = new Date()) {
  return {
    enlaceHash: hashDeTokenEnlace(token),
    enlaceVenceEn: { gt: ahora },
    tallerId: ContextoTaller.actual(),
  };
}
