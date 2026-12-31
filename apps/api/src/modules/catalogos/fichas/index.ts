import { type FichaTecnica, fichaTecnica } from '@tallerlab/contracts';
import { z } from 'zod';
import { MODELOS_FICTICIOS, type ModeloFicticio, TORQUES_POR_DEFECTO } from './modelos.js';

function armarFicha(m: ModeloFicticio): unknown {
  const fuente = { archivo: `MANUAL FICTICIO ${m.marca} ${m.modelo}.pdf`, pagina: 1 };
  const conNota = (nota: string | undefined) => (nota ? { nota } : {});
  const dato = (grupo: string, nombre: string, valor: string, nota?: string) => ({
    grupo,
    nombre,
    valor,
    ...conNota(nota),
    fuente,
  });
  const [delantera, ...otrasDelanteras] = m.llantas.delantera;
  return {
    marca: m.marca,
    modelo: m.modelo,
    variantes: m.variantes ?? [],
    datos: [
      dato('Motor', 'Cilindrada', `${m.cilindraje} cc`),
      dato('Motor', 'Refrigeración', `Por ${m.refrigeracion}`),
      dato('Aceite de motor', 'Capacidad en cambio', m.aceite.cantidad),
      ...m.aceite.viscosidades.map((v) => dato('Aceite de motor', 'Viscosidad', `SAE ${v}`)),
      dato('Bujía', 'Referencia', m.bujia),
      dato('Bujía', 'Calibración (distancia entre electrodos)', '0,7 - 0,8 mm'),
      dato('Llantas', 'Medida delantera', delantera ?? 'Sin dato'),
      ...otrasDelanteras.map((medida) =>
        dato('Llantas', 'Medida delantera (otra versión)', medida),
      ),
      dato('Llantas', 'Medida trasera', m.llantas.trasera),
      dato('Llantas', 'Presión delantera', '28 PSI'),
      dato('Llantas', 'Presión trasera', '32 PSI'),
      dato('Frenos', 'Líquido de frenos', m.liquidoFrenos ?? 'DOT 4'),
      ...(m.transmision ?? []).map((t) => dato('Transmisión y cadena', ...t)),
    ],
    torques: TORQUES_POR_DEFECTO.map(([pieza, valor, nota]) => ({
      pieza,
      valor,
      ...conNota(nota),
      fuente,
    })),
    mantenimiento: [
      ...(m.revisiones ?? []).flatMap(([tarea, km, nota]) =>
        km.map((cadaKm) => ({ cadaKm, tarea, ...conNota(nota), fuente })),
      ),
      ...(m.intervalos ?? []).map(([tarea, cadaKm]) => ({ cadaKm, tarea, fuente })),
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
