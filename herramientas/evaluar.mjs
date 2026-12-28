// Pone los defectos uno por uno y corre las pruebas unitarias del paquete.
// Una suite buena falla con cada defecto; si pasa, no cubre esa regla.
//   node herramientas/evaluar.mjs                          esta versión completa
//   node herramientas/evaluar.mjs --repo ../entrega-grupo1 la entrega de un grupo
//   Opciones: --defectos D01,D05   --integracion (incluye las de base de datos, más lento)
// Corre código del repo evaluado: hazlo en un equipo o usuario sin datos personales.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { conDefecto, decir, elegirDefectos, RAIZ, salir } from './comun.mjs';

const { values } = parseArgs({
  options: {
    repo: { type: 'string', default: RAIZ },
    defectos: { type: 'string', default: 'todos' },
    integracion: { type: 'boolean', default: false },
  },
});
const repo = path.resolve(values.repo);
if (!existsSync(path.join(repo, 'node_modules')))
  salir(`Falta instalar dependencias en ${repo}: corre make instalar allí.`);
const defectos = elegirDefectos(values.defectos);

// Con Ctrl+C primero se restaura el archivo que se estaba evaluando.
let interrumpido = false;
process.on('SIGINT', () => (interrumpido = true));

/** Con `archivo` corre solo las pruebas que dependen de él. */
function correr(paquete, archivo) {
  const filtro = values.integracion ? [] : ['--exclude', 'test/**'];
  const modo = archivo ? ['related', archivo] : [];
  const r = spawnSync('pnpm', ['exec', 'vitest', ...modo, '--run', '--reporter=json', ...filtro], {
    cwd: path.join(repo, 'apps', paquete),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const inicio = r.stdout.indexOf('{"numTotal');
  if (inicio < 0) return { corrio: false, fallas: [] };
  const informe = JSON.parse(r.stdout.slice(inicio, r.stdout.lastIndexOf('}') + 1));
  const fallas = informe.testResults
    .flatMap((archivo) => archivo.assertionResults)
    .filter((prueba) => prueba.status === 'failed')
    .map((prueba) => prueba.fullName);
  return { corrio: informe.numTotalTests > 0, fallas };
}

for (const paquete of new Set(defectos.map((d) => d.paquete))) {
  const base = correr(paquete);
  if (!base.corrio || base.fallas.length)
    salir(
      `Las pruebas de ${paquete} deben existir y pasar antes de evaluar.\n${base.fallas.join('\n')}`,
    );
}

/** Deja que Node atienda un Ctrl+C recibido mientras corrían las pruebas. */
const cederTurno = () => new Promise((listo) => setImmediate(() => listo(interrumpido)));

let detectados = 0;
for (const defecto of defectos) {
  const archivo = path.join(repo, defecto.archivo);
  const original = readFileSync(archivo, 'utf8');
  const danado = conDefecto(original, defecto);
  try {
    writeFileSync(archivo, danado);
    const { corrio, fallas } = correr(defecto.paquete, archivo);
    const detectado = corrio && fallas.length > 0;
    if (detectado) detectados++;
    decir(`${defecto.id}  ${detectado ? 'DETECTADO   ' : 'NO DETECTADO'}  ${defecto.sintoma}`);
    if (detectado) decir(`     lo atrapa: ${fallas[0]}`);
  } finally {
    writeFileSync(archivo, original);
  }
  if (await cederTurno()) salir('Evaluación interrumpida; el código quedó como estaba.');
}
decir(`\n${detectados} de ${defectos.length} defectos detectados.`);
