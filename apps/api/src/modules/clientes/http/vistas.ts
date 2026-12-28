import type { Moto } from '@tallerlab/contracts';
import type { MotoVista } from '../domain/moto.js';

/** Lo que la API muestra de una moto: sin ids internos de propiedad. */
export function aMoto(vista: MotoVista): Moto {
  const { id, placa, marca, modelo, anio, cilindraje, kmActual } = vista;
  return {
    id,
    placa,
    marca,
    modelo,
    anio,
    motor: vista.motor ?? null,
    cilindraje,
    kmActual,
    kmDiario: vista.kmDiario ?? null,
    venceSoat: vista.venceSoat ?? null,
    venceTecnomecanica: vista.venceTecnomecanica ?? null,
  };
}
