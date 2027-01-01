// Genera la copia para estudiantes: sin las pruebas que deben escribir ni las guías del docente.
//   node herramientas/version-estudiantes.mjs --destino ../tallerlab-estudiantes
//   Opciones: --entrega 1|2|3|todas (qué pruebas quitar)   --defectos D01,D05|todos
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { conDefecto, decir, elegirDefectos, RAIZ, salir } from './comun.mjs';

/** Pruebas que se quedan como muestra del estilo esperado y para que cada paquete tenga una. */
const EJEMPLOS = new Set([
  'apps/api/src/modules/clientes/domain/moto.spec.ts',
  'apps/api/test/health.int-spec.ts',
  'apps/web/src/lib/formato.spec.ts',
  'apps/e2e/tests/multi-taller.spec.ts',
  'packages/contracts/src/vehiculos.spec.ts',
]);

/** Recorridos de Playwright que revisan el comportamiento de una pantalla, no un flujo completo. */
const PANTALLAS =
  'landing|controles-escritorio|instalar-perfil|sesion-estable|comprobante-previa|sesion-plataforma|ingreso-taller|celular-taller|historial-panel|primer-ingreso';
const PRUEBAS_POR_ENTREGA = {
  1: /^(apps\/api\/(src|test)|packages\/contracts\/src)\/.*spec\.ts$/,
  2: new RegExp(`^(apps/web/src/.*\\.spec\\.tsx?|apps/e2e/tests/(${PANTALLAS})\\.spec\\.ts)$`),
  3: new RegExp(`^apps/e2e/tests/(?!(${PANTALLAS})\\.).*\\.spec\\.ts$`),
};
const SOLO_DOCENTE = /^(docs\/docente|herramientas)\//;

const { values } = parseArgs({
  options: {
    destino: { type: 'string' },
    entrega: { type: 'string', default: 'todas' },
    defectos: { type: 'string' },
  },
});
if (!values.destino) salir('Falta --destino <carpeta nueva>');
const destino = path.resolve(values.destino);
if (existsSync(destino)) salir(`Ya existe ${destino}. Escoge una carpeta que no exista.`);
if (!path.relative(RAIZ, destino).startsWith('..')) salir('El destino debe quedar fuera del repo.');
const entregas = values.entrega === 'todas' ? ['1', '2', '3'] : [values.entrega];
if (entregas.some((e) => !(e in PRUEBAS_POR_ENTREGA))) salir('--entrega debe ser 1, 2, 3 o todas.');

const defectos = values.defectos ? elegirDefectos(values.defectos) : [];
const esFaltante = (archivo) =>
  !EJEMPLOS.has(archivo) && entregas.some((e) => PRUEBAS_POR_ENTREGA[e].test(archivo));

const versionados = execFileSync('git', ['ls-files', '-z'], { cwd: RAIZ, encoding: 'utf8' })
  .split('\0')
  .filter((archivo) => archivo && existsSync(path.join(RAIZ, archivo)));

for (const ejemplo of EJEMPLOS)
  if (!versionados.includes(ejemplo)) salir(`Falta la prueba de muestra ${ejemplo}.`);

const faltantes = versionados.filter(esFaltante);
for (const archivo of versionados) {
  if (SOLO_DOCENTE.test(archivo) || esFaltante(archivo)) continue;
  const salida = path.join(destino, archivo);
  mkdirSync(path.dirname(salida), { recursive: true });
  copyFileSync(path.join(RAIZ, archivo), salida);
}

function cambiar(archivo, transformar) {
  const ruta = path.join(destino, archivo);
  writeFileSync(ruta, transformar(readFileSync(ruta, 'utf8')));
}
for (const defecto of defectos) cambiar(defecto.archivo, (texto) => conDefecto(texto, defecto));

// El mínimo de cobertura lo mide el docente: con las pruebas por escribir siempre fallaría.
if (entregas.includes('1'))
  cambiar('apps/api/vitest.config.ts', (t) => t.replace(/^ *thresholds: .*\n/m, ''));
// Las historias citan las pruebas retiradas y dicen cuáles faltan: esa búsqueda es del estudiante.
const retiradas = new Set(faltantes);
const historiasCopiadas = versionados.filter((a) => /^docs\/historias\/.*\.md$/.test(a));
for (const historia of historiasCopiadas)
  cambiar(historia, (texto) =>
    texto
      .replace(/ Sin prueba[^.\n]*\./g, '')
      .replace(/ Un criterio marcado como "Sin prueba"[\s\S]*?si ya existe\./, '')
      .replace(/^Dónde está:[\s\S]*?(?=\n\n|\n*(?![\s\S]))/gm, (lista) => {
        const partes = lista.replace(/\.$/, '').split(/([;,]\s+)/);
        const quedan = partes.filter((p, i) => {
          const cita = i % 2 === 0 ? p : (partes[i + 1] ?? '');
          return !retiradas.has(/`([^`]+)`/.exec(cita)?.[1] ?? '');
        });
        return `${quedan.join('').trim()}.`;
      }),
  );
// Los estudiantes no deben ver el enlace a la guía del docente ni sus comandos.
cambiar('README.md', (t) => t.replace(/<!-- docente -->[\s\S]*?<!-- \/docente -->\n*/g, ''));
cambiar('Makefile', (t) => t.replace(/^# Docente\n[\s\S]*?^# Fin docente\n*/m, ''));

decir(`Copia creada en ${destino}`);
decir(`Pruebas retiradas: ${faltantes.length} archivos (entrega ${values.entrega}).`);
if (defectos.length)
  decir(`Defectos sembrados: ${defectos.map((d) => d.id).join(', ')}. No los publiques.`);
decir('La copia no tiene historial de Git. Créale uno nuevo antes de compartirla.');
