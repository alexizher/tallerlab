import { type FichaTecnica, fichaTecnica } from '@tallerlab/contracts';
import { z } from 'zod';
import { type CarroFicticio, CARROS_FICTICIOS } from './carros.js';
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

function armarCarro(c: CarroFicticio): unknown {
  const fuente = { archivo: `MANUAL FICTICIO ${c.marca} ${c.modelo}.pdf`, pagina: 1 };
  return {
    tipo: 'CARRO',
    marca: c.marca,
    modelo: c.modelo,
    variantes: c.variantes,
    aplica: c.aplica,
    datos: c.datos.map(([grupo, nombre, valor, nota]) => ({
      grupo,
      nombre,
      valor,
      ...(nota ? { nota } : {}),
      fuente,
    })),
    torques: c.torques.map(([pieza, valor]) => ({ pieza, valor, fuente })),
    mantenimiento: c.revisiones.flatMap(([tarea, km]) =>
      km.map((cadaKm) => ({ cadaKm, tarea, fuente })),
    ),
  };
}

const TAREA_ACEITE = 'Aceite de motor y filtro: cambiar';
/** Con menos tareas no es una revisión: es una pieza suelta, como las bujías a los 40.000 km. */
const TAREAS_DE_UNA_REVISION = 4;

/** Los kilometrajes en que el carro entra a revisión o le toca el aceite por intervalo. */
function visitasConAceite(ficha: FichaTecnica, intervalo: string): number[] {
  const kms = [...new Set(ficha.mantenimiento.map((t) => t.cadaKm))].sort((a, b) => a - b);
  const paso = kms.find(
    (km) => ficha.mantenimiento.filter((t) => t.cadaKm === km).length >= TAREAS_DE_UNA_REVISION,
  );
  const cadaKm = Number(/^([\d.]+) km/.exec(intervalo)?.[1]?.replaceAll('.', ''));
  return kms.filter((km) => km % cadaKm === 0 || (paso !== undefined && km % paso === 0));
}

/**
 * Los manuales de carro dan el aceite fuera de la tabla ("cada 10.000 km"). Sin esto, la revisión
 * le diría al mecánico que ese día no se cambia.
 */
function conCambioDeAceite(ficha: FichaTecnica): FichaTecnica {
  const intervalo = ficha.datos.find(
    (d) => d.grupo === 'Aceite de motor' && d.nombre === 'Cada cuánto',
  );
  const yaEsta = ficha.mantenimiento.some((t) => t.tarea === TAREA_ACEITE);
  if (ficha.tipo !== 'CARRO' || !intervalo || yaEsta) return ficha;
  const cambios = visitasConAceite(ficha, intervalo.valor).map((cadaKm) => ({
    cadaKm,
    tarea: TAREA_ACEITE,
    nota: `Es cada ${intervalo.valor}`,
    fuente: intervalo.fuente,
  }));
  return { ...ficha, mantenimiento: [...cambios, ...ficha.mantenimiento] };
}

/**
 * Fichas técnicas que ve el mecánico. Se validan al cargar: un dato mal escrito tumba el
 * arranque y la prueba, no la pantalla.
 */
export const FICHAS: readonly FichaTecnica[] = z
  .array(fichaTecnica)
  .parse([...MODELOS_FICTICIOS.map(armarFicha), ...CARROS_FICTICIOS.map(armarCarro)])
  .map(conCambioDeAceite);
