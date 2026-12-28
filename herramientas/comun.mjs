import { readFileSync } from 'node:fs';
import path from 'node:path';

export const RAIZ = path.resolve(import.meta.dirname, '..');

export function salir(mensaje) {
  process.stderr.write(`${mensaje}\n`);
  process.exit(1);
}

export const decir = (mensaje = '') => process.stdout.write(`${mensaje}\n`);

export const leerDefectos = () =>
  JSON.parse(readFileSync(path.join(RAIZ, 'docs/docente/defectos.json'), 'utf8'));

/** Los defectos pedidos por id (`D01,D05`) o todos si la lista es `todos`. */
export function elegirDefectos(lista) {
  const todos = leerDefectos();
  if (lista === 'todos') return todos;
  return lista.split(',').map((id) => {
    const defecto = todos.find((d) => d.id === id.trim().toUpperCase());
    return defecto ?? salir(`No existe el defecto ${id}. Revisa docs/docente/defectos.json.`);
  });
}

/** Texto del archivo con el defecto puesto. El fragmento original debe aparecer una sola vez. */
export function conDefecto(texto, defecto) {
  if (texto.split(defecto.buscar).length !== 2)
    throw new Error(`${defecto.id}: el código de ${defecto.archivo} cambió; ajusta defectos.json.`);
  return texto.replace(defecto.buscar, () => defecto.reemplazar);
}
