import { type FichaTecnica, fichaTecnica } from '@tallerlab/contracts';
import { z } from 'zod';
import { MODELOS_FICTICIOS } from './modelos.js';

type ModeloFicticio = (typeof MODELOS_FICTICIOS)[number];

function armarFicha(m: ModeloFicticio): unknown {
  const fuente = { archivo: `MANUAL FICTICIO ${m.marca} ${m.modelo}.pdf`, pagina: 1 };
  const dato = (grupo: string, nombre: string, valor: string) => ({ grupo, nombre, valor, fuente });
  const torque = (pieza: string, valor: string) => ({ pieza, valor, fuente });
  const tarea = (cadaKm: number, texto: string) => ({ cadaKm, tarea: texto, fuente });
  return {
    marca: m.marca,
    modelo: m.modelo,
    variantes: m.variantes ?? [],
    datos: [
      dato('Motor', 'Cilindrada', `${m.cilindraje} cm3`),
      dato('Motor', 'Refrigeración', `Por ${m.refrigeracion}`),
      dato('Aceite de motor', 'Cantidad', `${m.aceiteMl} ml`),
      dato('Aceite de motor', 'Tipo de aceite', '10W-40'),
      dato('Encendido', 'Bujía', 'BUJIA-DEMO-7'),
      dato('Llantas', 'Presión adelante', '28 psi'),
      dato('Llantas', 'Presión atrás', '32 psi'),
    ],
    torques: [torque('Tapón de drenaje', '20 N·m'), torque('Eje de la rueda trasera', '80 N·m')],
    mantenimiento: [
      tarea(3000, 'Cambiar el aceite del motor'),
      tarea(6000, 'Revisar pastillas de freno'),
      tarea(12000, 'Cambiar la bujía'),
    ],
    ...(m.kit && { kitArrastre: { ...m.kit, fuente } }),
  };
}

/**
 * Fichas técnicas que ve el mecánico. Se validan al cargar: un dato mal escrito tumba el
 * arranque y la prueba, no la pantalla.
 */
export const FICHAS: readonly FichaTecnica[] = z
  .array(fichaTecnica)
  .parse(MODELOS_FICTICIOS.map(armarFicha));
